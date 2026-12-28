import {catalog} from './models.js'
import {homePosition,homeAngles} from './world.js'

export function object(type,name,p=[0,0,0],r=[0,0,0],size=1) {
  return { id:crypto.randomUUID(), type, name:name||catalog[type][0],
    p:[...p],r:[...r],s:[size,size,size],color:catalog[type][1],visible:true,
    script:null,fields:{},power:2.15,fov:44 }
}

export const scriptTemplate=`expose(0, 180) float speed = 45;
Vector3 rotation = Vector3.Zero;

on frame(float dt) {
    rotation.y += speed * dt;
}
`

export function sceneOf(code,empty=false) {
  const script={id:crypto.randomUUID(),name:'Scout.nova',code}
  const scout=object('scout','İzci',[0,1.81,0],[0,12,0],1.13)
  scout.script=script.id
  const objects=[
    object('camera','Ana Kamera',homePosition,homeAngles),
    object('light','Güneş Işığı',[-4,9,5])
  ]
  if(empty) objects.push(object('plane'),object('cube','Küp',[0,.7,0]))
  else objects.push(scout,
    object('pad','İniş Platformu'),
    object('island','Yüzen Ada'),
    object('forest','Çam Korusu'),
    object('crate','Kargo 01',[-3.32,0,1.8],[0,-18,0],1.1),
    object('crate','Kargo 02',[-2.48,0,2.93],[0,12,0],.72),
    object('beacon','Fener 01',[-2.85,0,-1.9]),
    object('beacon','Fener 02',[3.15,0,.05]),
    object('rock','Kaya',[3.68,0,1.31],[0,35,0],1.13))
  return { version:1,name:empty?'Yeni Sahne':'Gökyüzü Adası',objects,models:[],scripts:empty?[]:[script] }
}

export const special=o=>['camera','light'].includes(o.type)
export function validate(data){
  function check(valid){if(!valid)throw Error('Bu dosya geçerli bir Nova sahnesi değil.')}
  const label=s=>typeof s==='string' && s.trim().length>0 && s.length<=128
  const vec=v=>Array.isArray(v) && v.length===3 && v.every(x=>Number.isFinite(x)&&Math.abs(x)<=100000)
  check(data?.version===1 && label(data.name) && Array.isArray(data.objects) && data.objects.length<=500
    && Array.isArray(data.scripts) && data.scripts.length<=100)
  data.models??=[]
  check(Array.isArray(data.models)&&data.models.length<=64)
  for(const asset of data.models)check(!Object.hasOwn(catalog,asset.id) && typeof asset.data==='string' && /^[a-zA-Z0-9+/]+=*$/.test(asset.data))
  const ids=new Set()
  for(const item of [...data.scripts,...data.objects,...data.models]){
    check(label(item.name)&&typeof item.id==='string'&&/^[a-zA-Z0-9-]{1,64}$/.test(item.id)&&!ids.has(item.id))
    ids.add(item.id)
  }
  for(const script of data.scripts)check(typeof script.code==='string' && script.code.length<=262144)
  for(const type of ['light','camera'])check(data.objects.filter(o=>o.type===type).length===1)
  for(const o of data.objects){
    check(o.type==='glb'?data.models.some(m=>m.id===o.model):o.model===undefined)
    check(typeof o.type==='string' && typeof o.color==='string' && Object.hasOwn(catalog,o.type) && vec(o.p) && vec(o.r) && vec(o.s) && o.s.every(n=>n>0)
      && typeof o.visible==='boolean' && /^#[0-9a-f]{6}$/i.test(o.color)
      && Number.isFinite(o.power) && o.power>=0 && o.power<=15 && Number.isFinite(o.fov) && o.fov>=10 && o.fov<=120)
    check(o.script===null||data.scripts.some(s=>s.id===o.script))
    check(o.fields && !Array.isArray(o.fields)&&typeof o.fields==='object')
    for(const [k,v] of Object.entries(o.fields))check(/^\w+$/.test(k)&&Number.isFinite(v))
  }
  return data
}
