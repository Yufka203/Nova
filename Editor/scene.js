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

export const rigidbody=()=>({mass:1,gravity:true,kinematic:false,freezeRotation:false,damping:.02})
export const collider=(shape,size,center=[0,0,0])=>({
  shape,size,center,radius:Math.max(...size)/2,trigger:false,friction:.45,bounce:0
})

export function physicsScene(){
  const scene=sceneOf('',true)
  scene.name='Fizik Atölyesi'
  const player=object('sphere','Oyuncu',[0,3,1])
  const script={id:crypto.randomUUID(),name:'Ball.nova',code:`expose(1, 12) float jump = 6;

on start() { print("WASD ile hareket et, boşlukla zıpla."); }
on fixed(float dt) {
    Vector3 v = bodyVelocity();
    setVelocity(Vector3(axis("horizontal") * 4, v.y, -axis("vertical") * 4));
    if (isGrounded() && pressed("jump")) {
        addImpulse(Vector3(0, jump, 0));
    }
    if (collisionEnter()) { print("Temas başladı"); }
    if (triggerEnter()) { print("Hedefe ulaştın!"); }
}
`}
  scene.scripts.push(script)
  player.script=script.id
  player.rigidbody=rigidbody()
  player.rigidbody.freezeRotation=true
  player.collider=collider('sphere',[1.68,1.68,1.68])
  scene.objects.pop()
  scene.objects[2].collider=collider('box',[9,.08,9],[0,-.04,0])
  scene.objects.push(player)
  for(let i=0;i<3;i++){
    const box=object('cube','Kutu '+(i+1),[-2,.72+1.45*i,-1])
    box.color=['#467dad','#50c5b0','#f6b975'][i]
    box.rigidbody=rigidbody()
    box.collider=collider('box',[1.4,1.4,1.4])
    scene.objects.push(box)
  }
  const goal=object('pad','Hedef',[2.6,0,-2],undefined,.6)
  goal.collider=collider('box',[4,.6,4],[0,.3,0])
  goal.collider.trigger=true
  scene.objects.push(goal)
  return scene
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
    const unit=n=>Number.isFinite(n)&&n>=0&&n<=1
    const rb=o.rigidbody,c=o.collider
    if(rb!==undefined)check(rb && !special(o) && Number.isFinite(rb.mass)&&rb.mass>=.01&&rb.mass<=10000&&unit(rb.damping)
      && [rb.gravity,rb.kinematic,rb.freezeRotation].every(v=>typeof v==='boolean'))
    if(c!==undefined)check(c && !special(o) && ['box','sphere'].includes(c.shape)&&vec(c.center)&&vec(c.size)
      && c.size.every(n=>n>=.001)&&Number.isFinite(c.radius)&&c.radius>=.0005&&c.radius<=100000
      && typeof c.trigger==='boolean'&&unit(c.friction)&&unit(c.bounce))
    check(o.script===null||data.scripts.some(s=>s.id===o.script))
    check(o.fields && !Array.isArray(o.fields)&&typeof o.fields==='object')
    for(const [k,v] of Object.entries(o.fields))check(/^\w+$/.test(k)&&Number.isFinite(v))
  }
  return data
}
