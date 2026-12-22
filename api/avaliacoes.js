import { neon } from '@neondatabase/serverless';
function compute(a){
  const values=Object.values(a),answered=values.length;
  const current=values.reduce((sum,v)=>sum+v,0);
  const min=current+(5-answered)*2,max=current+(5-answered)*10;
  if(answered<5)return {answered,current,min,max,complete:false};
  const impact=current;
  const column=impact<=20?0:impact<=30?1:impact<=40?2:3;
  const range=['BAIXO (10–20)','MÉDIO (21–30)','ALTO (31–40)','CRÍTICO (41–50)'][column];
  const special=[['SSMA',a.S],['Qualidade',a.Q],['Produção',a.P]];
  const hits=n=>special.filter(([,v])=>v===n).map(([name])=>name).join(', ');
  let risk,reason;
  if(impact>=41||hits(10)){
    risk=1;
    reason=impact>=41?'Impacto de 41 a 50 pontos':hits(10)+' com 10 pontos';
  }else if(impact>=31||hits(8)){
    risk=2;
    reason=impact>=31?'Impacto de 31 a 40 pontos':hits(8)+' com 8 pontos';
  }else{
    risk=impact>=21?3:impact>=16?4:5;
    reason='Impacto de '+({3:'21 a 30',4:'16 a 20',5:'10 a 15'})[risk]+' pontos';
  }
  const matrix=[['B','B','A','A'],['C','B','A',null],['C','C',null,null],['C',null,null,null],['C',null,null,null]];
  const criticality=matrix[risk-1][column];
  if(!criticality)throw Error('Cruzamento de risco e impacto inválido.');
  const priority={A:'Alta',B:'Média',C:'Baixa'}[criticality];
  const explanation=reason+' determina o risco '+risk+'. Com impacto '+impact+', a matriz indica classe '+criticality+'.';
  return {answered,current,min,max,complete:true,impact,range,risk,criticality,priority,explanation};
}

export default async function handler(req,res){
  if(!['POST','PUT'].includes(req.method)) return res.status(405).end();
  if(req.headers['content-type']?.split(';')[0]!=='application/json') return res.status(415).end();
  if(req.headers.origin && req.headers.origin!=='https://'+req.headers.host) return res.status(403).end();
  const b=req.body||{};
  const a={P:b.producao,S:b.ssma,Q:b.qualidade,M:b.complexidade,F:b.confiabilidade};
  const d=b.data_referencia;
  if(![b.tag,b.equipamento,b.area,b.responsavel].every(v=>typeof v==='string'&&v.trim()&&v.length<=500)
    ||typeof b.avaliacao_id!=='string'||!/^[a-zA-Z0-9-]{10,64}$/.test(b.avaliacao_id)
    ||typeof d!=='string'||!/^\d{4}-\d\d-\d\d$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d
    ||!Object.values(a).every(v=>[2,4,6,8,10].includes(v))) return res.status(400).end();
  const r=compute(a);
  try{
    const sql=neon(process.env.DATABASE_URL);
    if(req.method==='PUT'){
      if(typeof b.versao!=='string')return res.status(400).end()
      const rows=await sql`UPDATE avaliacoes AS a SET
       revisoes=a.revisoes || jsonb_build_array(to_jsonb(a)-'revisoes'),
       data_registro=now(),data_referencia=${d},equipamento=${b.equipamento},area=${b.area},responsavel=${b.responsavel},
       producao=${a.P},ssma=${a.S},qualidade=${a.Q},complexidade=${a.M},confiabilidade=${a.F},
       impacto=${r.impact},faixa=${r.range},risco=${r.risk},criticidade=${r.criticality},prioridade=${r.priority}
       WHERE a.avaliacao_id=${b.avaliacao_id} AND a.data_registro::text=${b.versao}
       AND a.avaliacao_id=(SELECT avaliacao_id FROM avaliacoes WHERE upper(trim(tag))=upper(trim(${b.tag}))
       ORDER BY data_registro DESC,avaliacao_id DESC LIMIT 1)
       RETURNING avaliacao_id`
      return res.status(rows.length?200:409).json({ok:!!rows.length})
    }
    const rows=await sql`INSERT INTO avaliacoes
      (avaliacao_id,data_referencia,tag,equipamento,area,responsavel,producao,ssma,qualidade,
       complexidade,confiabilidade,impacto,faixa,risco,criticidade,prioridade,origem)
      SELECT ${b.avaliacao_id},${d},${b.tag},${b.equipamento},${b.area},${b.responsavel},
       ${a.P},${a.S},${a.Q},${a.M},${a.F},${r.impact},${r.range},${r.risk},${r.criticality},${r.priority},${'https://'+req.headers.host}
      WHERE NOT EXISTS (SELECT 1 FROM avaliacoes WHERE upper(trim(tag))=upper(trim(${b.tag})))
      ON CONFLICT DO NOTHING RETURNING avaliacao_id`;
    return res.status(rows.length?201:409).json({ok:!!rows.length});
  }catch{ return res.status(503).json({ok:false}); }
}

