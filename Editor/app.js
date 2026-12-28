import { catalog, loadAsset, registerAsset, clearAssets } from './models.js'
import { createWorld, thumbnail } from './world.js'
import { object, special, sceneOf, physicsScene, rigidbody, collider, validate, scriptTemplate } from './scene.js'

const $=id=>document.getElementById(id)
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const icon=(name,color='')=>`<i data-lucide="${name}" style="color:${color}"></i>`
const icons=()=>lucide.createIcons()
const button=(action,image,title)=>`<button data-action="${action}" title="${title}">${icon(image)}</button>`
const native=window.nova
const modal=$('modal')
const samples=await native.sample()
let scene=sceneOf(samples),selected=scene.objects[2].id
let saved=stateText(),past=[],future=[],before,collapsed=false,category='all'
let playing=false,paused=false,session=0,working=false,actors=[],runtime=[],playTime=0
const find=id=>scene.objects.find(o=>o.id===id)
const scriptOf=id=>scene.scripts.find(s=>s.id===id)
const keys=new Set()
const world=createWorld({find,select,begin,commit,transform:updateTransform})
let statusTimeout
function message(text){
  $('status').textContent=text
  clearTimeout(statusTimeout)
  statusTimeout=setTimeout(()=>{$('status').textContent=playing?'Simülasyon çalışıyor':'Hazır'},5000)
}
function log(text,error=false){
  const line=document.createElement('div')
  line.className=error?'error':''
  line.textContent=text
  const list=$('console')
  list.append(line)
  while(list.childElementCount>300)list.firstElementChild.remove()
  list.scrollTop=list.scrollHeight
  $('logCount').textContent=list.childElementCount
  if(error){dock('console');message('Konsolda hata var')}
}
function fail(err){log(err.message||String(err),true)}
window.addEventListener('unhandledrejection',e=>fail(e.reason))
window.addEventListener('error',e=>fail(e.message))
function stateText(){return JSON.stringify({...scene,models:scene.models.map(m=>m.id)})}
function snapshot(){return {text:stateText(),models:[...scene.models],selected}}
function begin(){if(!playing)before=snapshot()}
function commit(){
  if(before && before.text!==stateText()){
    past.push(before)
    if(past.length>60)past.shift()
    future=[]
    updateTitle()
  }
  before=null
}
function edit(fn){
  if(playing)return
  begin();fn();commit();refresh()
}
function travel(from,to){
  if(!from.length||playing)return
  to.push(snapshot())
  const old=from.pop()
  scene=JSON.parse(old.text);scene.models=old.models
  selected=old.selected
  refresh()
}
function updateTitle(){
  const changed=saved!==stateText()
  native.dirty(changed)
  $('title').textContent=scene.name+(changed?' •':'')
  $('undo').disabled=!past.length||playing
  $('redo').disabled=!future.length||playing
}
function select(id){
  if(playing)return
  selected=id
  world.select(id)
  tree();inspect()
}
function tree(){
  $('root').innerHTML=`<button data-action="collapse">${icon(collapsed?'chevron-right':'chevron-down')}${icon('layers-3')}${esc(scene.name)}</button>`
  const search=$('objectSearch').value.trim().toLowerCase()
  $('tree').innerHTML=(collapsed?[]:scene.objects).filter(o=>o.name.toLowerCase().includes(search)).map(o=>
    `<div class="row ${selected===o.id?'selected':''} ${o.visible?'':'off'}" data-id="${o.id}">
      ${icon(catalog[o.type][2],o.type==='light'?'#ffd386':o.type==='camera'?'#88caff':o.script?'#bda5ff':'#a6adc3')}
      <span>${esc(o.name)}</span>${o.script?icon('file-code-2','#b39af8'):''}
      ${o.type!=='camera'?button('visibility',o.visible?'eye':'eye-off','Görünürlük'):''}</div>`).join('')
  $('count').textContent=scene.objects.length+' nesne   ·   '+scene.objects.filter(o=>o.script).length+' betik bağlı'
  icons()
}
function refresh(){
  world.rebuild(scene.objects,selected)
  updateTitle();tree();inspect();library()
}
$('objectSearch').oninput=tree
$('tree').onclick=e=>{
  const row=e.target.closest('.row')
  if(row && !e.target.closest('button'))select(row.dataset.id)
}
$('tree').ondblclick=e=>{if(!playing&&e.target.closest('.row')){world.game(false);world.focus()}}
$('tree').oncontextmenu=e=>{
  const row=e.target.closest('.row')
  if(row&&!playing){select(row.dataset.id);menu('object',e.clientX,e.clientY)}
}
const axes=['X','Y','Z'],colors=['#ff8291','#7adeb0','#80aaff']
const transformLabels={p:'Konum',r:'Dönüş °',s:'Ölçek'}
const section=(title,img,body,extra='')=>`<details open class="component"><summary>${icon(img)}${title}<span class="spacer"></span>${extra}</summary>${body}</details>`
const line=(label,body)=>`<div class="line"><span title="${esc(label)}">${esc(label)}</span>${body}</div>`
function quantity(label,key,value,min,max){
  return line(label,`<input type="number" step="any" data-field="${key}" min="${min}" max="${max}" value="${value}">`)
}
function slider(label,key,value,min,max){
  const attr=`data-field="${esc(key)}" min="${min}" max="${max}" value="${value}"`
  return line(label,`<input type="range" step="${(max-min)/200||.01}" ${attr}><input type="number" step="any" ${attr}>`)
}
function physicsPanel(o){
  const rb=o.rigidbody,c=o.collider
  const toggle=(label,key,value)=>`<label class="line"><input type="checkbox" data-toggle="${key}" ${value?'checked':''}>${label}</label>`
  const vector=(label,key)=>line(label,'<div class="xyz">'+c[key].map((v,i)=>
    `<label><strong style="color:${colors[i]}">${axes[i]}</strong><input type="number" step=".1" data-shape="${key}" data-index="${i}" value="${v}"></label>`).join('')+'</div>')
  const body=rb?section('Rigidbody','weight',
    quantity('Kütle kg','rigidbody.mass',rb.mass,.01,10000)+
    slider('Sönüm','rigidbody.damping',rb.damping,0,1)+
    toggle('Yerçekimi','rigidbody.gravity',rb.gravity)+toggle('Kinematik','rigidbody.kinematic',rb.kinematic)+
    toggle('Dönüşü kilitle','rigidbody.freezeRotation',rb.freezeRotation),
    button('removeBody','x','Rigidbody kaldır')):''
  const shape=c?section(c.shape==='sphere'?'Sphere Collider':'Box Collider','scan',
    vector('Merkez','center')+(c.shape==='sphere'?quantity('Yarıçap','collider.radius',c.radius,.0005,100000):vector('Boyut','size'))+
    toggle('Tetikleyici (Trigger)','collider.trigger',c.trigger)+slider('Sürtünme','collider.friction',c.friction,0,1)+
    slider('Sekme','collider.bounce',c.bounce,0,1),button('removeCollider','x','Collider kaldır')):''
  return body+shape
}
async function inspect(){
  const o=find(selected), panel=$('details')
  if(!o){panel.innerHTML='<div class="empty">Özellikleri düzenlemek için sahnede bir nesne seç.</div>';return}
  const script=scriptOf(o.script)
  const block=Object.entries(transformLabels).map(([key,name])=>line(name,
    '<div class="xyz">'+o[key].map((n,i)=>`<label><strong style="color:${colors[i]}">${axes[i]}</strong><input type="number" data-vector="${key}${i}" step="${key==='r'?5:.1}" value="${n}" aria-label="${name} ${axes[i]}"></label>`).join('')+'</div>')).join('')
  const attach=`<div class="scriptref">${icon('file-code-2')}<span>${esc(script?.name||'Betik seç')}</span>${button('script','square-pen','Kodu düzenle')}${button('removeScript','x','Betiği ayır')}</div>
    <div id="params"></div><button class="full" data-action="script">${icon('code-xml')} Kodu düzenle</button>`
  const material=line('Renk',`<input type="color" value="${o.color}" id="tint"><span class="dim">${o.color.toUpperCase()}</span>`)
  panel.innerHTML=`<fieldset ${playing?'disabled':''} style="border:none;padding:0;margin:0;min-width:0">
    <div class="toprow"><span class="object-icon">${icon(catalog[o.type][2])}</span>
    <input id="name" type="text" value="${esc(o.name)}" maxlength="80" aria-label="Nesne adı">
    ${o.type!=='camera'?`<input title="Etkin" type="checkbox" id="enabled" ${o.visible?'checked':''}>`:''}</div>
    ${section('Dönüşüm','move-3d',block,button('reset','rotate-ccw','Dönüşümü sıfırla'))}
    ${o.type==='camera'?section('Kamera','video',slider('Görüş °','fov',o.fov,10,120)+'<button class="full" data-action="align">Görünüme hizala</button>'):
      o.type==='light'?section('Yönlü ışık','sun',material+slider('Şiddet','power',o.power,0,15)):
      section('Görünüm','palette',line('Model',`<span>${esc(catalog[o.type][0])}</span>`)+(o.model?'':material))}
    ${physicsPanel(o)}
    ${script?section('Nova Betiği','braces',attach):''}
    <div class="addComponent">${!special(o)&&(!o.rigidbody||!o.collider)?'<button class="full" data-menu="physics">'+icon('plus')+'Fizik bileşeni ekle</button>':''}<button class="full" data-menu="scripts">${icon(script?'replace':'plus')}${script?'Betik değiştir':'Nova betiği ekle'}</button></div>
    </fieldset>`
  icons()
  if(script){
    const slot=$('params')
    const info=await native.fields(script.code)
    if(!slot.isConnected)return
    slot.innerHTML=info.error?`<p class="error">${esc(info.error)}</p>`:info.fields.map(f=>slider(f.name,'@'+f.name,o.fields[f.name]??f.initial,f.min,f.max)).join('')
  }
}
function updateTransform(o) {
  if(o.id!==selected)return
  for(const input of $('details').querySelectorAll('[data-vector]')){
    const [k,i]=input.dataset.vector
    input.value=+o[k][i].toFixed(3)
  }
}
function editInput(el,final){
  const o=find(selected)
  if(!o||playing)return
  let v=+el.value
  if(el.type==='number' && (!el.value||!Number.isFinite(v))){
    if(final)inspect()
    return
  }
  if(el.dataset.toggle){
    const [group,key]=el.dataset.toggle.split('.')
    o[group][key]=el.checked
  }else if(el.dataset.shape){
    const key=el.dataset.shape,i=el.dataset.index
    o.collider[key][i]=Math.max(key==='size'?.001:-100000,Math.min(v,100000))
    if(final)el.value=o.collider[key][i]
  }else if(el.dataset.vector){
    const [key,i]=el.dataset.vector
    o[key][i]=Math.max(key==='s'?.01:-100000,Math.min(v,100000))
    if(final)el.value=o[key][i]
  }else if(el.dataset.field){
    const key=el.dataset.field
    v=Math.max(+el.min,Math.min(+el.max,v))
    if(key.startsWith('@'))o.fields[key.slice(1)]=v
    else if(key.includes('.')){
      const [group,prop]=key.split('.')
      o[group][prop]=v
    }else o[key]=v
    for(const input of el.parentElement.querySelectorAll('input'))if(input!==el||final)input.value=v
  }else if(el.id==='name'){
    if(el.value.trim())o.name=el.value.trim()
    if(final)el.value=o.name
    tree()
  }else if(el.id==='tint'){
    o.color=el.value
    el.nextElementSibling.textContent=o.color.toUpperCase()
  }else if(el.id==='enabled'){o.visible=el.checked;tree();world.select(selected)}
  world.apply(o)
  updateTitle()
}
const details=$('details')
details.oninput=e=>{if(!before)begin();editInput(e.target,false)}
details.onchange=e=>{editInput(e.target,true);commit();world.select(selected)}
details.addEventListener('keydown',e=>{if(e.key==='Enter')e.target.blur()})
const categories=[['all','Tüm varlıklar','layers-3'],['models','Modeller','box'],['basic','Temel şekiller','shapes'],['scripts','Nova betikleri','file-code-2']]
const prefabs=['scout','pine','rock','crate','pad','beacon']
const basic=['cube','sphere','cylinder','cone','plane']
function library(){
  $('categories').innerHTML=categories.map(([id,label,img])=>`<button class="${category===id?'active':''}" data-category="${id}">${icon(img)}${label}</button>`).join('')
  $('crumb').innerHTML='Proje '+icon('chevron-right')+' <b>'+categories.find(c=>c[0]===category)[1]+'</b>'
  let assets=[]
  if(['all','models'].includes(category))assets.push(...scene.models,...prefabs)
  if(['all','scripts'].includes(category))assets.push(...scene.scripts)
  if(['all','basic'].includes(category))assets.push(...basic)
  const query=$('assetSearch').value.trim().toLowerCase()
  $('assets').innerHTML=assets.map(item=>{
    const model=typeof item==='string'||!!item.data
    const name=typeof item==='string'?catalog[item][0]:item.name
    if(!name.toLowerCase().includes(query))return ''
    return `<div draggable="true" class="asset" title="${esc(name)} · ${model?'Çift tıkla veya sahneye sürükle':'Düzenle veya nesneye sürükle'}" data-asset="${typeof item==='string'?item:item.id}"><div class="thumb">
      ${model?`<img draggable="false" src="${thumbnail(item.id||item)}">`:icon('file-code-2')+'<small>.nova</small>'}</div>${esc(name)}</div>`
  }).join('')+(category==='scripts'?'<button data-action="newScript">'+icon('plus')+'Yeni betik</button>':'')
  icons()
}
function dock(name){
  const logs=name==='console'
  $('library').hidden=logs
  $('console').hidden=!logs
  $('assetSearch').parentNode.hidden=logs
  $('import').hidden=logs
  $('clear').hidden=!logs
  for(const b of document.querySelectorAll('[data-dock]'))b.classList.toggle('active',b.dataset.dock===name)
  if(logs)$('console').scrollTop=$('console').scrollHeight
}
$('assetSearch').oninput=library
$('assets').ondragstart=e=>{
  const el=e.target.closest('[data-asset]')
  if(el)e.dataTransfer.setData('text/plain',el.dataset.asset)
}
for(const el of [$('tree'),$('stage')]){
  el.ondragover=e=>e.preventDefault()
  el.ondrop=e=>{
    e.preventDefault()
    if(playing)return
    const key=e.dataTransfer.getData('text/plain')
    if([...prefabs,...basic].includes(key)||scene.models.some(m=>m.id===key)){
      add(key,el.id==='stage'?world.dropPoint(e.clientX,e.clientY):undefined)
    }else if(scriptOf(key)){
      const target=e.target.closest('[data-id]')?.dataset.id||selected
      if(target)attach(target,key)
    }
  }
}
$('assets').ondblclick=e=>{
  const key=e.target.closest('[data-asset]')?.dataset.asset
  if(!key||playing)return
  if(scriptOf(key))openCode(key)
  else add(key)
}
function add(type,point=[2.5,0,2]){
  if(scene.objects.length>=500)return message('Nesne sınırı 500')
  const asset=scene.models.find(m=>m.id===type)
  if(asset)type='glb'
  const pos=[...point]
  if(['cube','sphere','cone','cylinder'].includes(type))pos[1]+=.8
  if(type==='scout')pos[1]+=1.5
  if(type==='plane')pos[1]-=.15
  edit(()=>{
    const n=scene.objects.filter(o=>o.type===type).length
    const o=object(type,catalog[type][0]+(n?' '+(n+1):''),pos)
    if(asset){o.model=asset.id;o.name=asset.name}
    scene.objects.push(o);selected=o.id
    collapsed=false
    $('objectSearch').value=''
    world.game(false)
  })
  $('tree').lastElementChild?.scrollIntoView({block:'nearest'})
}
function attach(id,scriptId){
  edit(()=>{selected=id;const o=find(id);o.script=scriptId;o.fields={}})
}
function ask(title,content,ok='Tamam',setup){
  if(modal.open)modal.close()
  modal.className=''
  modal.innerHTML=`<h2>${esc(title)}</h2>${content}<div class="actions"><button id="cancel">İptal</button><button class="primary" id="accept">${esc(ok)}</button></div>`
  return new Promise(resolve=>{
    modal.onclose=()=>resolve(null)
    $('cancel').onclick=()=>modal.close()
    $('accept').onclick=()=>{
      const value=setup?setup():true
      if(value===null)return
      modal.onclose=null
      modal.close()
      resolve(value)
    }
    modal.showModal()
    icons()
  })
}
async function openCode(id,link=false){
  if(playing)return
  const script=scriptOf(id)
  if(!script&&scene.scripts.length>=100)return message('Betik sınırı 100')
  const {makeEditor}=await import('./dist/code.js')
  let editor
  const result=ask('Nova · Betik editörü',`
    <input id="scriptName" maxlength="100" value="${esc(script?.name||'YeniBetik.nova')}">
    <p class="hint">Vector3 position ve rotation sahne değerine eklenir. scale göreli çarpandır.</p>
    <div id="code"></div>
    <div class="line"><button id="export">${icon('download')}Dışa aktar</button><span class="spacer"></span><span id="diagnostic">Denetleniyor…</span></div>`,
    link&&selected?'Kaydet ve bağla':'Uygula',()=>{
      const name=$('scriptName').value.trim()
      if(!name||!editor.get().trim()||editor.get().length>262144){
        $('diagnostic').textContent='Ad ve kod girin. En fazla 262144 karakter.'
        return null
      }
      return {name:name.endsWith('.nova')?name:name+'.nova',code:editor.get()}
    })
  modal.className='code'
  editor=makeEditor($('code'),script?.code??scriptTemplate,$('diagnostic'))
  $('export').onclick=()=>native.exportScript(editor.get(),$('scriptName').value)
  const data=await result
  editor.destroy()
  if(!data)return
  const info=await native.fields(data.code)
  edit(()=>{
    const target=script||{id:crypto.randomUUID()}
    Object.assign(target,data)
    if(!script)scene.scripts.push(target)
    if(link&&selected){find(selected).script=target.id;find(selected).fields={}}
    if(info.fields)for(const o of scene.objects.filter(o=>o.script===target.id)){
      o.fields=Object.fromEntries(info.fields.filter(f=>Number.isFinite(o.fields[f.name]))
        .map(f=>[f.name,Math.min(f.max,Math.max(f.min,o.fields[f.name]))]))
    }
  })
  if(info.error)log(data.name+' '+info.error,true)
  else message('Betik güncellendi · '+data.name)
}
async function importScript(){
  const data=await native.importScript()
  if(!data)return
  if(data.data){
    if(scene.models.length>=64||data.name.length>128)throw Error('Model sınırı aşıldı.')
    if(new Blob([JSON.stringify(scene)]).size+data.data.length>23*1024*1024)throw Error('Sahne boyutu 24 MiB sınırını aşacak.')
    const asset={id:crypto.randomUUID(),...data}
    const g=await loadAsset(asset)
    registerAsset(asset,g)
    category='models';dock('library')
    edit(()=>scene.models.push(asset))
    add(asset.id,[0,0,0])
    world.focus()
    return
  }
  if(scene.scripts.length>=100)return message('Betik sınırı 100')
  if(data.text.length>262144||data.name.length>128)throw Error('Betik veya dosya adı çok uzun.')
  const script={id:crypto.randomUUID(),name:data.name,code:data.text}
  const bind=selected && await ask('Nova betiğini içe aktar',`<p>${esc(data.name)} dosyası ${esc(find(selected).name)} nesnesine bağlansın mı?</p>`,'Bağla')
  if(selected&&!bind)return
  category='scripts';dock('library')
  edit(()=>{
    scene.scripts.push(script)
    if(bind){find(selected).script=script.id;find(selected).fields={}}
  })
}
async function save(as=false){
  validate(scene)
  const data=stateText()
  const file=await native.save(JSON.stringify(scene,null,2),scene.name+'.novascene',as)
  if(!file)return false
  saved=data;updateTitle();message(file+' kaydedildi')
  return true
}
async function changeScene(action){
  if(saved!==stateText() && !await ask('Sahneyi değiştir','<p>Kaydedilmeyen değişiklikler silinecek.</p>','Devam et'))return
  let next
  if(action==='open'){
    const data=await native.open()
    if(!data)return
    next=validate(JSON.parse(data.text))

  }else{
    next=action==='physicsScene'?physicsScene():sceneOf(samples,action==='new')
    await native.window('new')
  }
  const imported=await Promise.all(next.models.map(loadAsset))
  clearAssets()
  next.models.forEach((m,i)=>registerAsset(m,imported[i]))
  if(action==='open')await native.window('acceptFile')
  scene=next
  saved=stateText();past=[];future=[]
  selected=next.objects.find(o=>o.script)?.id||next.objects.find(o=>!special(o))?.id
  $('objectSearch').value=$('assetSearch').value=''
  category='all';collapsed=false
  world.home();world.game(false);dock('library');refresh()
}
const menus={
  file:[['new','file-plus','Yeni sahne','Ctrl+N'],['sample','mountain','Örnek sahne'],['physicsScene','orbit','Fizik örneği'],['open','folder-open','Sahne aç','Ctrl+O'],['save','save','Kaydet','Ctrl+S'],['saveAs','save-all','Farklı kaydet'],['import','import','Betik içe aktar']],
  edit:[['undo','undo-2','Geri al','Ctrl+Z'],['redo','redo-2','Yinele','Ctrl+Y'],['duplicate','copy','Çoğalt','Ctrl+D'],['delete','trash-2','Sil','Del'],['rename','pencil','Sahneyi adlandır']],
  add:[...basic,...prefabs].map(t=>['add:'+t,catalog[t][2],catalog[t][0]]),
  object:[['focus','scan','Odaklan','F'],['duplicate','copy','Çoğalt','Ctrl+D'],['reset','rotate-ccw','Sıfırla'],['delete','trash-2','Sil','Del']],
  view:[['home','house','İlk açı'],['grid','grid-3x3','Izgara','G'],['snap','magnet','Adımlı dönüşüm','X'],['wire','waypoints','Tel kafes'],['layout','maximize','Geniş görünüm','Tab'],['console','terminal','Konsol']]
}
function menu(name,x,y){
  if(name==='physics'){
    const o=find(selected)
    menus.physics=[
      ...(!o.rigidbody?[['body','weight','Rigidbody']]:[]),
      ...(!o.collider?[['boxCollider','box','Box Collider'],['sphereCollider','circle','Sphere Collider']]:[])
    ]
  }
  const items=name==='scripts'?[['newScript','plus','Yeni betik'],['import','import','İçe aktar'],...scene.scripts.map(s=>['attach:'+s.id,'file-code-2',s.name])]:menus[name]
  const pop=$('popup')
  pop.innerHTML=items.map(([id,img,label,key])=>`<button data-action="${id}">${icon(img)}${esc(label)}<small>${key||''}</small></button>`).join('')
  pop.hidden=false
  pop.style.left=Math.min(x,innerWidth-pop.offsetWidth-6)+'px'
  pop.style.top=Math.max(4,Math.min(y,innerHeight-pop.offsetHeight-6))+'px'
  icons()
}
function transport(){
  $('play').innerHTML=icon(playing?'square':'play')+(playing?' Durdur':' Oynat')
  $('pause').disabled=!playing
  $('step').disabled=!playing||!paused
  $('pause').classList.toggle('active',paused)
  document.body.classList.toggle('running',playing)
  $('playing').textContent=playing?(paused?'Duraklatıldı':'WASD · Hareket     Boşluk · Yüksel     Esc · Durdur'):''
  updateTitle();icons()
}
function stop(){
  session++;playing=false;paused=false;keys.clear();working=false
  native.stop();world.game(false);transport();refresh()
  message('Simülasyon durdu')
}
function consume(packet){
  if(!packet)return
  for(const [id,text] of packet.logs||[])log(actors[id].name+'   '+text)
  if(packet.error)throw Error((actors[packet.id]?.name||'Nova')+' · '+packet.error)
  for(const [i,channel,x,y,z] of packet.values){
    const item=runtime[i],original=actors[i], key=['p','r','s'][channel]
    item[key]=[x,y,z].map((n,j)=>channel===2?original.s[j]*n:original[key][j]+n)
    world.apply(item)
    if(item.id===selected)updateTransform(item)
  }
}
let lastTime
async function play(){
  if(playing){stop();return}
  const id=++session
  playing=true;paused=false;working=true;keys.clear()
  actors=scene.objects.filter(o=>o.visible&&(o.script||o.rigidbody||o.collider))
  runtime=structuredClone(actors)
  transport();world.game(true);inspect();dock('console')
  log('▶  '+scene.name+'   ·   '+actors.filter(o=>o.script).length+' etkin betik')
  try{
    const packet=await native.start(actors.map(({script,fields,p,r,s,rigidbody,collider})=>({source:scriptOf(script)?.code,fields,p,r,s,rigidbody,collider})))
    if(session!==id)return
    consume(packet)
    lastTime=performance.now()
    playTime=0;working=false
    $('view').focus()
    message('Simülasyon çalışıyor')
  }catch(e){if(session===id){stop();fail(e)}}
}
async function tick(delta){
  if(working||!playing)return
  const id=session
  working=true
  try{
    const packet=await native.tick(delta,+keys.has('d')-keys.has('a'),+keys.has('w')-keys.has('s'),keys.has(' '))
    if(session!==id)return
    consume(packet)
    playTime+=delta
    working=false
  }catch(e){if(session===id){stop();fail(e)}}
}
let counter=0,statTime=performance.now()
function animate(now){
  if(playing&&!paused&&!working){
    const elapsed=Math.min(.1,(now-lastTime)/1000)
    if(elapsed>0){lastTime=now;tick(elapsed)}
  }
  world.render()
  counter++
  if(now-statTime>750){
    $('fps').textContent=playing?playTime.toFixed(1)+' s   ·   '+Math.round(counter*1000/(now-statTime))+' FPS':'Düzenleme'
    statTime=now;counter=0
  }
  requestAnimationFrame(animate)
}
async function action(id,el){
  const o=find(selected)
  if(['min','max','close'].includes(id))return native.window(id)
  if(id==='play')return play()
  if(id==='pause'&&playing){paused=!paused;lastTime=performance.now();transport();return}
  if(id==='step'&&paused)return tick(1/60)
  if(id==='layout')return document.querySelector('main').classList.toggle('wide')
  if(id==='clear'){$('console').replaceChildren();$('logCount').textContent='';return}
  if(id==='console')return dock('console')
  if(id==='help')return ask('Nova Engine · Kısayollar','<p>Q Seç · W Taşı · E Döndür · R Ölçekle<br>F Odaklan · G Izgara · X Adımlı dönüşüm<br>Fareyle sürükle: döndür · Shift: kaydır · Tekerlek: yaklaş<br>Ctrl+D Çoğalt · Del Sil · Ctrl+Z Geri al<br>Varlığı sahneye, betiği nesne satırına sürükle.<br>F5 Oynat · Esc Durdur · Tab Geniş görünüm</p>')
  if(playing)return message('Düzenlemek için önce simülasyonu durdur')
  if(id.startsWith('add:'))return add(id.slice(4))
  if(id.startsWith('attach:')&&o)return attach(o.id,id.slice(7))
  switch(id){
    case 'scene': return world.game(false)
    case 'game': return world.game(true)
    case 'focus': world.game(false);return world.focus()
    case 'home':world.game(false);return world.home()
    case 'projection':return world.toggleProjection()
    case 'grid':case 'wire':case 'snap':return world.toggle(id)
    case 'collapse':collapsed=!collapsed;return tree()
    case 'undo':return travel(past,future)
    case 'redo':return travel(future,past)
    case 'save':case 'saveAs':return save(id==='saveAs')
    case 'body': return edit(()=>{o.rigidbody=rigidbody()})
    case 'removeBody': return edit(()=>{delete o.rigidbody})
    case 'removeCollider': return edit(()=>{delete o.collider})
    case 'boxCollider':case 'sphereCollider': return edit(()=>{
      const {size,center}=world.bounds(o.id)
      o.collider=collider(id==='boxCollider'?'box':'sphere',[...size],[...center])
    })
    case 'physicsScene':case 'open':case 'new':case 'sample':return changeScene(id)
    case 'visibility':return edit(()=>{const item=find(el.closest('.row').dataset.id);item.visible=!item.visible})
    case 'removeScript':return attach(selected,null)
    case 'script':return openCode(o?.script,!o?.script)
    case 'newScript':return openCode(null,!!o)
    case 'import':return importScript()
    case 'rename':{
      const name=await ask('Sahne adı','<input id="newName" maxlength="64" value="'+esc(scene.name)+'">','Uygula',()=>$('newName').value.trim()||null)
      if(name)edit(()=>{scene.name=name})
      return
    }
    case 'align':if(o?.type==='camera')edit(()=>Object.assign(o,world.cameraPose()));return
    case 'reset':if(o)edit(()=>{
      const origin=sceneOf(samples).objects.find(item=>item.type===o.type)
      o.p=special(o)?origin.p:[0,0,0];o.r=special(o)?origin.r:[0,0,0];o.s=[1,1,1]
    });return
    case 'duplicate':
      if(o&&!special(o)&&scene.objects.length<500)edit(()=>{
        const copy=structuredClone(o)
        copy.id=crypto.randomUUID()
        copy.name=o.name.slice(0,75)+' (2)'
        copy.p[0]+=1.5;scene.objects.push(copy);selected=copy.id
      })
      return
    case 'delete':
      if(o&&!special(o))edit(()=>{scene.objects=scene.objects.filter(item=>item!==o);selected=null})
      else if(o)message('Sahne kamerası ve güneş korunur')
  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button'), pop=$('popup')
  pop.hidden=true
  if(!b||b.disabled)return
  if(b.dataset.menu){
    const r=b.getBoundingClientRect()
    menu(b.dataset.menu,r.left,r.bottom+3)
  }
  if(b.dataset.dock)dock(b.dataset.dock)
  if(b.dataset.category){category=b.dataset.category;$('assetSearch').value='';library()}
  if(b.dataset.tool&&!playing)world.tool(b.dataset.tool)
  if(b.dataset.action){e.preventDefault();action(b.dataset.action,b).catch(fail)}
})
window.addEventListener('blur',()=>keys.clear())
window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()))
window.addEventListener('keydown',e=>{
  if(modal.open)return
  const key=e.key.toLowerCase()
  if(key==='escape'){$('popup').hidden=true;if(playing)stop();else e.target.blur();return}
  if(e.target.matches('input,select,textarea')){
    if(e.ctrlKey&&key==='s')e.target.blur();else return
  }
  if(playing&&['w','a','s','d',' '].includes(key)){keys.add(key);e.preventDefault();return}
  if(e.repeat)return
  const cmd=e.ctrlKey?({s:e.shiftKey?'saveAs':'save',o:'open',n:'new',z:e.shiftKey?'redo':'undo',y:'redo',d:'duplicate'})[key]:
    ({f5:'play',tab:'layout',delete:'delete',g:'grid',x:'snap',f:'focus'})[key]
  if(cmd){e.preventDefault();action(cmd).catch(fail);return}
  const tool=({q:'pick',w:'translate',e:'rotate',r:'scale'})[key]
  if(tool&&!playing&&!e.ctrlKey)world.tool(tool)
})
refresh()
transport()
requestAnimationFrame(animate)
if(location.search.includes('test=1')) smoke()

async function smoke(){
  const wait=n=>new Promise(resolve=>setTimeout(resolve,n))
  const check=(ok,name)=>{if(!ok)throw Error(name)}
  try{
    await wait(1200)
    world.render()
    check(!$('selection').hidden,'Selection bounds')
    await native.test('capture','scene')
    const startScene=JSON.stringify(scene)
    check(validate(JSON.parse(startScene)).objects.length===11,'Scene')
    add('cube')
    await action('duplicate')
    check(scene.objects.length===13,'Duplicate')
    await action('undo');await action('undo')
    check(startScene===JSON.stringify(scene),'Undo')
    const opening=openCode(scene.scripts[0].id)
    for(let i=0;i<80&&!$('diagnostic')?.textContent.includes('Hata bulunamadı');i++)await wait(100)
    check($('diagnostic')?.textContent.includes('Hata bulunamadı'),'Live diagnostics')
    check(document.querySelector('.cm-content')?.textContent.includes('speed'),'Embedded editor')
    $('cancel').click()
    await opening
    const input=document.querySelector('[data-vector="p1"]')
    input.value='4'
    input.dispatchEvent(new Event('input',{bubbles:true}))
    input.dispatchEvent(new Event('change',{bubbles:true}))
    check(find(selected).p[1]===4,'Inspector transform')
    await action('undo')
    for(const mode of ['translate','rotate','scale','pick']){world.tool(mode);world.render()}
    world.toggleProjection();world.render();world.toggleProjection()
    world.toggle('wire');world.render();world.toggle('wire')
    world.toggle('grid');world.render();world.toggle('grid')
    check(startScene===JSON.stringify(scene),'Tools modified data')

    await play()
    check(playing,'Enter play')
    keys.add('d')
    for(let i=0;i<50&&runtime[0].p[0]<=0;i++)await wait(100)
    check(runtime[0].p[0]>0,'Nova position: '+JSON.stringify({playTime,playing,working,keys:[...keys],log:$('console').textContent}))
    await action('pause')
    for(let i=0;i<50&&working;i++)await wait(40)
    const x=runtime[0].p[0]
    await action('step')
    check(runtime[0].p[0]>x,'Step')
    await native.test('capture','play')
    stop()
    check(startScene===JSON.stringify(scene),'Restore')
    const {GLTFExporter}=await import('three/addons/exporters/GLTFExporter.js')
    const T=await import('three')
    const exported=await new GLTFExporter().parseAsync(new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial()),{binary:true})
    const asset={name:'Fixture.glb',id:crypto.randomUUID(),data:btoa(String.fromCharCode(...new Uint8Array(exported)))}
    registerAsset(asset,await loadAsset(asset))
    scene.models.push(asset)
    add(asset.id)
    world.render()
    await action('body')
    await action('boxCollider')
    check(find(selected).collider.size[0]>0 && find(selected).rigidbody.gravity,'Add components')
    await action('removeCollider')
    check(!find(selected).collider,'Remove component')
    await action('undo')
    check(find(selected).collider.shape==='box','Restore collider')
    const state=JSON.stringify(scene)
    check(await save(true),'Save')
    await changeScene('new')
    check(!scene.models.length,'Empty scene')
    await changeScene('open')
    world.render()
    check(JSON.stringify(scene)===state,'GLB and scene round trip')
    await changeScene('physicsScene')
    validate(scene)
    world.render()
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    await wait(450)
    await native.test('capture','physics')
    await play()
    check(playing,$('console').textContent)
    paused=true
    for(let i=0;i<16;i++)await tick(.1)
    const ball=runtime.find(o=>o.script)
    check(Math.abs(ball.p[1]-.84)<.02,'Landing '+ball.p[1]+' '+$('console').textContent)
    keys.add(' ')
    await tick(.1)
    check(ball.p[1]>1.2,'Jump '+ball.p[1])
    stop()
    check(find(selected).p[1]===3,'Physics restore')
    scene.scripts[0].code='print(missing);'
    await play()
    check(!playing&&$('console').textContent.includes('N301'),'Diagnostics')
    await native.test('done','')
  }catch(e){await native.test('done',e.stack)}
}
