import {neon} from '@neondatabase/serverless'
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store')
 const sql=neon(process.env.DATABASE_URL)
 try{
  if(req.method==='GET'){
   if(req.query.painel==='1') return res.json(await sql`select linha, nova_criticidade as classe,count(*)::int as n from equipamentos group by 1,2 order by 1,2`)
   const q=String(req.query.q||'').trim().toUpperCase().slice(0,500)
   return res.json(await sql`select e.tag,e.descricao,e.linha,a.*
    from equipamentos e
    left join lateral (
      select avaliacao_id,data_registro::text as versao, data_referencia::text as referencia,
       responsavel,producao,ssma,qualidade,complexidade,confiabilidade
      from avaliacoes where upper(trim(tag))=e.tag
      order by data_registro desc,avaliacao_id desc limit 1
    ) a on true
    where starts_with(tag,${q}) or strpos(upper(descricao),${q})>0
    order by (tag=${q}) desc,starts_with(tag,${q}) desc,tag limit 50`)
  }
  if(req.method!=='POST')return res.status(405).end()
  if(req.headers['content-type']!=='application/json'||req.headers.origin!=='https://'+req.headers.host)return res.status(403).end()
  const rows=req.body
  if(!Array.isArray(rows)||!rows.length||rows.length>25000||rows.some(r=>!Array.isArray(r)||r.length!==8||r.some(v=>typeof v!=='string'||v.length>500||v.includes('\0'))||!r[0].trim()||!r[1].trim()))return res.status(400).end()
  await sql`insert into equipamentos(tag,descricao,local_instalacao,codigo_abc,linha,descricao_local,centro_custo,status_sistema)
    select upper(trim(r->>0)),r->>1,r->>2,r->>3,coalesce(nullif(trim(r->>4),''),'Sem linha'),r->>5,r->>6,r->>7
    from jsonb_array_elements(${JSON.stringify(rows)}::jsonb) as t(r)
    on conflict(tag) do update set descricao=excluded.descricao,local_instalacao=excluded.local_instalacao,
    codigo_abc=excluded.codigo_abc,linha=excluded.linha,descricao_local=excluded.descricao_local,
    centro_custo=excluded.centro_custo,status_sistema=excluded.status_sistema`
  return res.json({total:rows.length})
 }catch{return res.status(500).json({ok:false})}
}
