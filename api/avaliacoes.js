import { neon } from '@neondatabase/serverless';
function compute(a){
  const answered=Object.keys(a).length;
  const current=Object.values(a).reduce((s,v)=>s+v,0);
  const missing=5-answered;
  const min=current+missing*2;
  const max=current+missing*10;

  if(answered<5){
    return {answered,current,min,max,complete:false};
  }

  const impact=current;
  let range,risk,criticality,priority,explanation;

  if(impact>=41){
    range='CRÍTICO (41–50)';
    if(Math.max(a.P,a.S,a.Q)===10){
      risk=1;
      explanation='Impacto crítico e pelo menos um dos critérios Produção, SSMA ou Qualidade recebeu 10 pontos.';
    }else{
      risk=2;
      explanation='Impacto crítico, sem pontuação 10 em Produção, SSMA ou Qualidade.';
    }
    criticality='A';
    priority='Alta';
  }else if(impact>=31){
    range='ALTO (31–40)';
    if(Math.max(a.P,a.S,a.Q)>=8){
      risk=2;
      criticality='A';
      priority='Alta';
      explanation='Impacto alto com pelo menos um dos critérios Produção, SSMA ou Qualidade igual ou superior a 8 pontos.';
    }else{
      risk=3;
      criticality='B';
      priority='Média';
      explanation='Impacto alto com Produção, SSMA e Qualidade limitados a 6 pontos.';
    }
  }else if(impact>=21){
    range='MÉDIO (21–30)';
    risk=3;
    criticality='C';
    priority='Baixa';
    explanation='Impacto médio: regra definida como Risco 3 e Criticidade C.';
  }else if(impact>=16){
    range='BAIXO (16–20)';
    risk=4;
    criticality='C';
    priority='Baixa';
    explanation='Impacto baixo: regra definida como Risco 4 e Criticidade C.';
  }else{
    range='BAIXO (10–15)';
    risk=5;
    criticality='C';
    priority='Baixa';
    explanation='Faixa mínima de impacto: regra definida como Risco 5 e Criticidade C.';
  }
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
