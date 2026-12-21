import {next} from '@vercel/functions'
export const config={matcher:'/:path*'}
export default function middleware(request){
 const password=process.env.TEAM_PASSWORD
 if(password && request.headers.get('authorization')==='Basic '+btoa('equipe:'+password)){
   return next({headers:{'Cache-Control':'private, no-store'}})
 }
 return new Response('Acesso restrito à equipe de manutenção.',{status:401,headers:{
  'WWW-Authenticate':'Basic realm="Analise de criticidade", charset="UTF-8"',
  'Cache-Control':'private, no-store'
 }})
}
