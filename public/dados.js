(()=>{
 const $=id=>document.getElementById(id), msg=$('aviso'),modal=$('exclusao')
 let counts
 async function read(path=''){
  const r=await fetch('/api/dados'+path,{cache:'no-store'})
  if(!r.ok)throw Error()
  return r.json()
 }
 const stamp=s=>new Date(s.replace(' ','T')+(s.length===10?'T00:00:00Z':'Z'))
 async function sheet(book,name,type,fields,titles,count){
  const ws=book.addWorksheet(name,{views:[{state:'frozen',ySplit:1,xSplit:1}]})
  const keys=fields.split(' ')
  ws.columns=titles.split('|').map((header,i)=>({header,width:Math.max(header.length+5,16,({descricao:48,equipamento:48,descricao_local:44,local_instalacao:34,linha:26,area:26,responsavel:30,registro:24,ultima:24,faixa:22,avaliacao_id:42})[keys[i]]||0)}))
  ws.autoFilter={from:{row:1,column:1},to:{row:1,column:keys.length}}
  ws.getRow(1).height=26
  ws.getRow(1).eachCell(c=>{
   c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF672F25'}}
   c.font={bold:true,color:{argb:'FFFFFFFF'}}
   c.alignment={vertical:'middle',horizontal:'center'}
  })
  for(let offset=0;offset<count;offset+=500){
   msg.textContent=name+' • '+Math.min(offset+500,count)+' de '+count
   const data=await read('?tipo='+type+'&offset='+offset)
   if(data.length!==Math.min(500,count-offset))throw Error()
   for(const record of data){
    const row=ws.addRow(keys.map(k=>record[k]&&['referencia','registro','ultima'].includes(k)?stamp(record[k]):record[k]))
    row.eachCell((c,i)=>{
     if(c.value instanceof Date)c.numFmt=keys[i-1]==='referencia'?'dd/mm/yyyy':'dd/mm/yyyy hh:mm:ss'
     if(['criticidade','nova_criticidade'].includes(keys[i-1])){
      c.fill={type:'pattern',pattern:'solid',fgColor:{argb:({A:'FFFAD3D0',B:'FFFFDDC1',C:'FFFFE69B'})[c.value]||'FFFFFFFF'}}
      c.font={bold:true};c.alignment={horizontal:'center'}
     }
    })
   }
  }
 }
 $('exportar').onclick=async()=>{
  $('exportar').disabled=true;msg.textContent='Preparando arquivo Excel…'
  try{
   if(!window.ExcelJS)await new Promise((resolve,reject)=>{
    const lib=document.createElement('script');lib.src='/exceljs.js';lib.onload=resolve;lib.onerror=reject;document.head.append(lib)
   })
   const n=await read(),book=new ExcelJS.Workbook()
   await sheet(book,'Lançamentos','historico','tag equipamento area responsavel referencia registro producao ssma qualidade complexidade confiabilidade impacto faixa risco criticidade prioridade avaliacao_id','TAG|Equipamento|Setor / Área|Responsável|Data de referência|Registro (Brasília)|Produção|SSMA|Qualidade|Complexidade|Confiabilidade|Impacto|Faixa|Risco|Nova criticidade|Prioridade|ID da avaliação',n.historico)
   await sheet(book,'Equipamentos','ativos','tag descricao local_instalacao codigo_abc linha descricao_local centro_custo status_sistema nova_criticidade ultima','Equipamento|Descrição|Loc.instalação|Código ABC|Linha|Descrição do local|Centro custo|Status sistema|Nova criticidade|Última avaliação (Brasília)',n.ativos)
   const end=await read()
   if(n.historico!==end.historico||n.ativos!==end.ativos)throw Error()
   const url=URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}))
   const a=document.createElement('a');a.href=url;a.download='Criticidade_'+new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'})+'.xlsx'
   a.click();setTimeout(()=>URL.revokeObjectURL(url),60000)
   msg.textContent='Excel gerado • Lançamentos: '+n.historico+' • Equipamentos: '+n.ativos
  }catch{msg.textContent='Não foi possível gerar o Excel. Confira a conexão e tente novamente.'}
  finally{$('exportar').disabled=false}
 }
 $('limparBase').onclick=async()=>{
  try{
   counts=await read()
   if(!counts.ativos&&!counts.historico){msg.textContent='O banco já está vazio.';return}
   $('contagem').textContent='Equipamentos: '+counts.ativos+' • Avaliações: '+counts.historico
   $('erroLimpeza').textContent='';modal.showModal()
  }catch{msg.textContent='Falha ao consultar o banco.'}
 }
 $('cancelar').onclick=()=>modal.close()
 modal.onclose=()=>$('apagar').reset()
 modal.oncancel=e=>{if($('confirmar').disabled)e.preventDefault()}
 $('apagar').onsubmit=async e=>{
  e.preventDefault()
  if($('confirmar').disabled)return
  $('confirmar').disabled=$('cancelar').disabled=true
  try{
   const r=await fetch('/api/dados',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({...counts,senha:$('chave').value,frase:$('frase').value})})
   if(r.status===403){$('erroLimpeza').textContent='Senha ou confirmação inválida.';return}
   if(r.status===409){modal.close();msg.textContent='Os totais mudaram. Confira os registros e tente novamente.';return}
   if(!r.ok||!(await r.json()).ok)throw Error()
   modal.close();sessionStorage.setItem('limpeza','ok');location.reload()
  }catch{$('erroLimpeza').textContent='Limpeza não confirmada. Atualize a página e confira os totais.'}
  finally{$('chave').value='';$('confirmar').disabled=$('cancelar').disabled=false}
 }
 if(sessionStorage.getItem('limpeza')){sessionStorage.removeItem('limpeza');msg.textContent='Equipamentos e avaliações excluídos.'}
})()
