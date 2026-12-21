const tagInput=el('tag'),box=el('opcoes'),file=el('arquivo'),note=el('aviso')
async function request(path,options){
 const resp=await fetch('/api/equipamentos'+path,options)
 if(!resp.ok)throw Error('Falha ao acessar o cadastro. Tente novamente.')
 return resp.json()
}
el('importar').onclick=()=>file.click()
file.onchange=async()=>{
 const f=file.files[0]; if(!f)return
 file.value=''
 el('importar').disabled=true
 note.textContent='Conferindo planilha…'
 try{
  if(f.size>15e6||!f.name.toLowerCase().endsWith('.xlsx'))throw Error('Selecione um arquivo .xlsx de até 15 MB.')
  const [head,...data]=await readXlsxFile(f,{trim:true})
  const model=['Equipamento','Descrição','Loc.instalação','Código ABC','Linha','Descrição','Centro custo','Status sistema']
  const clean=x=>String(x??'').trim()
  if(!head||head.length!==8||model.some((v,i)=>clean(head[i]).toLowerCase()!==v.toLowerCase()))throw Error('Confira a ordem das colunas: '+model.join(' • '))
  const rows=[],seen=new Set()
  data.forEach((row,i)=>{
   const r=model.map((_,k)=>clean(row[k]))
   if(!r.some(Boolean))return
   r[0]=r[0].toUpperCase()
   if(!r[0]||!r[1]||r.some(v=>v.length>500))throw Error('Confira a TAG, a descrição e o tamanho dos campos na linha '+(i+2)+'.')
   if(seen.has(r[0]))throw Error('TAG repetida na planilha: '+r[0])
   seen.add(r[0]);rows.push(r)
  })
  const body=JSON.stringify(rows)
  if(!rows.length)throw Error('Planilha sem equipamentos.')
  if(rows.length>25000||new Blob([body]).size>4200000)throw Error('Divida a planilha mantendo o cabeçalho em cada arquivo.')
  if(!confirm('Importar ou atualizar '+rows.length+' equipamentos? As avaliações serão preservadas.')){note.textContent='';return}
  note.textContent='Importando…'
  const result=await request('',{method:'POST',headers:{'Content-Type':'application/json'},body})
  note.textContent=result.total+' equipamentos processados.'
 }catch(err){note.textContent=err.message}finally{el('importar').disabled=false}
}
let timer,seq=0,auto='',pos=-1
document.addEventListener('nova-avaliacao',()=>{
 clearTimeout(timer);seq++;auto='';box.hidden=true;box.replaceChildren();note.textContent=''
})
function choose(r,close=true){
 if(salvando)return
 if(close){seq++;box.hidden=true}
 consultando=false
 if(auto===r.tag){update();return}
 if(r.avaliacao_id){
  versao=r.versao;currentEvaluationId=r.avaliacao_id
  el('responsavel').value=r.responsavel;el('data').value=r.referencia
  const valores={P:r.producao,S:r.ssma,Q:r.qualidade,M:r.complexidade,F:r.confiabilidade}
  criteria.forEach(c=>el('sel_'+c.code).value=valores[c.code])
 }

 tagInput.value=auto=r.tag
 el('equipamento').value=r.descricao;el('area').value=r.linha
 update()
}
function search(event){
 if(event.type==='focus'&&(!tagInput.value||auto))return
 if(event.type==='input')note.textContent=''

 const id=++seq,q=tagInput.value.trim()
 clearTimeout(timer);box.hidden=true;pos=-1
 if(auto&&auto!==q){
  auto='';el('equipamento').value=el('area').value=''
  criteria.forEach(c=>el('sel_'+c.code).value='')
  if(versao){el('responsavel').value='';el('data').value=new Date().toLocaleDateString('sv-SE',{timeZone:'America/Sao_Paulo'})}
  versao=null;currentEvaluationId=newId()
 }
 consultando=!!q;update()
 timer=setTimeout(async()=>{
  try{
   const results=await request('?q='+encodeURIComponent(q))
   if(id!==seq||tagInput.value.trim()!==q)return
   consultando=false;update();box.replaceChildren()
   for(const r of results){
    const btn=document.createElement('button')
    btn.textContent=r.tag+' · '+r.descricao+' — '+r.linha
    btn.onmousedown=e=>e.preventDefault()
    btn.onclick=()=>choose(r);box.append(btn)
   }
   if(results[0]?.tag===q.toUpperCase())choose(results[0],false)
   box.hidden=!!auto||!results.length||document.activeElement!==tagInput
  }catch{if(id===seq)note.textContent='Não foi possível consultar as TAGs. Digite novamente.'}
 },160)
}
tagInput.onfocus=tagInput.oninput=search
tagInput.onclick=()=>{if(!tagInput.value)search({type:'click'})}
tagInput.onblur=()=>setTimeout(()=>box.hidden=true,180)
tagInput.onkeydown=e=>{
 if(box.hidden)return
 if(e.key==='Escape')box.hidden=true
 if(e.key==='Enter'&&pos>=0)box.children[pos].click()
 if(['ArrowDown','ArrowUp'].includes(e.key)){
  e.preventDefault();pos=(pos+(e.key==='ArrowDown'?1:-1)+box.children.length)%box.children.length
  for(const item of box.children)item.classList.toggle('ativo',item===box.children[pos])
  box.children[pos].scrollIntoView({block:'nearest'})
 }
}
let stats=[]
const line=el('linha'),fmt=n=>n.toLocaleString('pt-BR')
function draw(){
 const values={A:0,B:0,C:0};let total=0
 for(const r of stats)if(!line.value||r.linha===line.value){total+=r.n;if(r.classe)values[r.classe]+=r.n}
 const count=values.A+values.B+values.C
 el('total').firstElementChild.textContent=fmt(total)
 el('resumo').textContent=fmt(count)+' avaliados  •  '+fmt(total-count)+' pendentes  •  Percentuais sobre equipamentos com nova criticidade'
 el('piramide').innerHTML=['A','B','C'].map((c,i)=>{
  const pct=count?100*values[c]/count:0,ok=[pct<=20,pct>=30&&pct<=40,pct>=40&&pct<=50][i]
  return `<div class="nivel ${c}"><div class="forma"></div><span class="letra">${c}</span>
  <div class="quant"><span>Quantidade de<br>equipamentos</span> ${fmt(values[c])}</div>
  <div class="pct ${!count?'vazio':ok?'ok':''}">${count?Math.round(pct)+'%':'—'}</div>
  <div class="alvo">${['Máximo 20%','Entre 30% e 40%','Entre 40% e 50%'][i]}</div></div>`
 }).join('')
}
line.onchange=draw
async function refresh(){
 const prev=line.value
 el('resumo').textContent='Carregando…'
 try{
  stats=await request('?painel=1')
  line.replaceChildren(new Option('Todos',''))
  for(const l of new Set(stats.map(r=>r.linha)))line.add(new Option(l,l))
  line.value=stats.some(r=>r.linha===prev)?prev:''
  draw()
 }catch(e){el('resumo').textContent=e.message}
}
el('abrir').onclick=()=>{document.querySelector('.page').hidden=true;el('painel').hidden=false;refresh()}
el('voltar').onclick=()=>{el('painel').hidden=true;document.querySelector('.page').hidden=false}
el('atualizar').onclick=refresh
