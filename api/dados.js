import {neon} from '@neondatabase/serverless'
import {timingSafeEqual,createHash} from 'node:crypto'
const hash=s=>createHash('sha256').update(s).digest()
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store')
 const sql=neon(process.env.DATABASE_URL)
 try{
  if(req.method==='GET'){
   const offset=Number(req.query.offset||0)
   if(!Number.isSafeInteger(offset)||offset<0)return res.status(400).end()
   if(req.query.tipo==='historico')return res.json(await sql`select tag,equipamento,area,responsavel,
     to_char(data_referencia,'YYYY-MM-DD') referencia,
     to_char(data_registro at time zone 'America/Sao_Paulo','YYYY-MM-DD HH24:MI:SS') registro,
     producao,ssma,qualidade,complexidade,confiabilidade,impacto,faixa,risco,criticidade,prioridade,avaliacao_id
     from avaliacoes order by data_registro,avaliacao_id limit 500 offset ${offset}`)
   if(req.query.tipo==='ativos')return res.json(await sql`select tag,descricao,local_instalacao,codigo_abc,linha,descricao_local,centro_custo,status_sistema,nova_criticidade,
     to_char(ultima_avaliacao at time zone 'America/Sao_Paulo','YYYY-MM-DD HH24:MI:SS') ultima from equipamentos order by tag limit 500 offset ${offset}`)
   const [counts]=await sql`select (select count(*)::int from equipamentos) ativos,count(*)::int historico from avaliacoes`
   return res.json(counts)
  }
  if(req.method!=='DELETE')return res.status(405).end()
  const b=req.body||{}
  if(req.headers.origin!=='https://'+req.headers.host||req.headers['content-type']!=='application/json'||b.frase!=='APAGAR TUDO'||!process.env.CLEAR_PASSWORD||typeof b.senha!=='string'||!timingSafeEqual(hash(b.senha),hash(process.env.CLEAR_PASSWORD)))return res.status(403).end()
  if(!Number.isInteger(b.ativos)||!Number.isInteger(b.historico))return res.status(400).end()
  const [result]=await sql`with conferir as materialized (
   select 1 where (select count(*) from equipamentos)=${b.ativos} and (select count(*) from avaliacoes)=${b.historico}
  ), h as (delete from avaliacoes where exists(select from conferir) returning 1),
  e as (delete from equipamentos where exists(select from conferir) returning 1)
  select exists(select from conferir) as ok,(select count(*) from h) as historico,(select count(*) from e) as ativos`
  return res.status(result.ok?200:409).json(result)
 }catch{return res.status(500).json({ok:false})}
}
