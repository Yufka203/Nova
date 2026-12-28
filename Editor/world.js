import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { TransformControls } from 'three/addons/controls/TransformControls.js'
import { model, catalog, backdrop } from './models.js'

const $ = id => document.getElementById(id)
const rad = T.MathUtils.degToRad
const deg = T.MathUtils.radToDeg
const round = v => +v.toFixed(4)
export const homePosition = [5.3,5.65,11.8]
const homeTarget = [0,1.57,0]
const initial = new T.PerspectiveCamera()
initial.position.fromArray(homePosition)
initial.rotation.order='YXZ'
initial.lookAt(...homeTarget)
export const homeAngles = initial.rotation.toArray().slice(0,3).map(deg).map(round)
const sunPosition = [-4,9,5]

function lighting(scene) {
  scene.add(new T.HemisphereLight(0xfff4ff,0xb6b4e7,1.6))
  const key=new T.DirectionalLight(0xffe1bb,2.15)
  key.position.fromArray(sunPosition)
  const rim=new T.DirectionalLight(0xa9d3ff,1.45)
  rim.position.set(3,4,-5)
  scene.add(key,rim)
  return key
}

const previews=new Map()
let mini
export function thumbnail(type) {
  if(previews.has(type)) return previews.get(type)
  mini ??=new T.WebGLRenderer({alpha:true,antialias:true})
  mini.setSize(190,160)
  const scene=new T.Scene(),cam=new T.OrthographicCamera(-1.19,1.19,1,-1,.01,100)
  lighting(scene)
  const group=model(type)
  scene.add(group)
  const bounds=new T.Box3().setFromObject(group)
  const size=bounds.getSize(new T.Vector3())
  const scale=1.5/Math.max(size.y,size.x,size.z)
  group.scale.setScalar(scale)
  group.position.copy(bounds.getCenter(new T.Vector3())).multiplyScalar(-scale)
  cam.position.set(3,2,5)
  cam.lookAt(0,0,0)
  mini.render(scene,cam)
  const data=mini.domElement.toDataURL()
  previews.set(type,data)
  group.traverse(m=>{if(m.material?.userData.tint)m.material.dispose()})
  return data
}

export function createWorld(events) {
  const canvas=$('view'), stage=$('stage')
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false})
  renderer.setPixelRatio(Math.min(1.6,devicePixelRatio))
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  const scene=new T.Scene()
  const sky=backdrop(scene)
  const sun=lighting(scene)
  sun.castShadow=true
  sun.shadow.mapSize.set(1024,1024)
  Object.assign(sun.shadow.camera,{left:-12,right:12,top:12,bottom:-12,near:.1,far:65})
  sun.shadow.normalBias=.025
  sun.shadow.bias=-.0004
  const grid=new T.GridHelper(32,32,0xe5edff,0xffffff)
  grid.position.y=.019
  Object.assign(grid.material,{transparent:true,opacity:.15,depthWrite:false})
  scene.add(grid)
  const perspective=new T.PerspectiveCamera(44,1,.05,360)
  const ortho=new T.OrthographicCamera(-1,1,1,-1,.05,360)
  const gameCam=new T.PerspectiveCamera(44,1,.05,360)
  gameCam.rotation.order='YXZ'
  gameCam.position.fromArray(homePosition)
  gameCam.rotation.set(...homeAngles.map(rad),'YXZ')
  let camera=perspective
  camera.position.fromArray(homePosition)
  const orbit=new OrbitControls(camera,canvas)
  orbit.minDistance=.5
  orbit.maxDistance=90
  orbit.maxPolarAngle=PI*.93
  orbit.minZoom=.07
  orbit.maxZoom=20
  orbit.target.fromArray(homeTarget)
  orbit.screenSpacePanning=true
  orbit.update()
  const transform=new TransformControls(camera,canvas)
  transform.setSize(.82)
  scene.add(transform.getHelper())
  const roots=new Map()
  let selected, mode='pick', game=false, drag=false, snapping=false, wire=false
  let gridOn=false, pointer, dirty=true
  const invalidate=()=>{dirty=true}
  const ray=new T.Raycaster()
  function syncTools(){
    const root=roots.get(selected)
    transform.detach()
    if(root && root.visible && !game && mode!=='pick') {
      transform.setMode(mode)
      transform.attach(root)
    }
    orbit.enabled=!game
    grid.visible=gridOn&&!game
    stage.classList.toggle('game',game)
    $('sceneTab').classList.toggle('active',!game)
    $('gameTab').classList.toggle('active',game)
    for(const b of document.querySelectorAll('[data-tool]')) b.classList.toggle('active',b.dataset.tool===mode)
    invalidate()
  }
  transform.addEventListener('change',invalidate)
  transform.addEventListener('mouseDown',()=>{
    drag=true
    orbit.enabled=false
    events.begin()
  })
  transform.addEventListener('mouseUp',()=>{
    drag=false
    orbit.enabled=!game
    events.commit()
  })
  transform.addEventListener('objectChange',()=>{
    const root=transform.object
    for(const k of ['x','y','z']) root.scale[k]=Math.max(.01,root.scale[k])
    const o=events.find(selected)
    o.p=root.position.toArray().map(round)
    o.r=root.rotation.toArray().slice(0,3).map(deg).map(round)
    o.s=root.scale.toArray().map(round)
    special(o,root)
    events.transform(o)
  })
  canvas.addEventListener('pointerdown',e=>{
    pointer=e.button===0 && !game && !drag && !transform.axis?[e.clientX,e.clientY]:null
  })
  canvas.addEventListener('pointerup',e=>{
    if(!pointer||game||drag||Math.hypot(e.clientX-pointer[0],e.clientY-pointer[1])>4)return
    pointer=null
    const b=canvas.getBoundingClientRect()
    ray.setFromCamera({x:(e.clientX-b.x)*2/b.width-1,y:1-(e.clientY-b.y)*2/b.height},camera)
    const hits=ray.intersectObjects([...roots.values()].filter(g=>g.visible),true)
    let root=hits[0]?.object
    while(root && root.parent!==scene)root=root.parent
    events.select(root?.userData.id)
  })
  canvas.addEventListener('dblclick',()=>{if(!game)focus()})
  function dropPoint(x,y){
    const b=canvas.getBoundingClientRect()
    ray.setFromCamera({x:(x-b.x)*2/b.width-1,y:1-(y-b.y)*2/b.height},camera)
    const hit=ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),0),new T.Vector3())
    return hit && hit.length()<50?hit.toArray().map(round):[0,0,0]
  }
  function special(o,root){
    if(o.type==='light') {
      sun.visible=o.visible
      sun.position.copy(root.position)
      sun.color.set(o.color)
      sun.intensity=o.power
    }
    if(o.type==='camera'){
      gameCam.position.copy(root.position)
      gameCam.quaternion.copy(root.quaternion)
      gameCam.fov=o.fov
      gameCam.updateProjectionMatrix()
    }
  }
  function apply(o) {
    const root=roots.get(o.id)
    if(!root)return
    root.position.fromArray(o.p)
    root.rotation.set(...o.r.map(rad),'YXZ')
    root.scale.fromArray(o.s)
    root.visible=o.visible
    for(const m of root.children){
      if(m.material?.userData.tint)m.material.color.set(o.color)
    }
    special(o,root)
    invalidate()
  }
  function rebuild(objects,id){
    transform.detach()
    for(const group of roots.values()){
      scene.remove(group)
      for(const m of group.children) if(m.material?.userData.tint)m.material.dispose()
    }
    roots.clear()
    for(const o of objects){
      const g=model(o.model||o.type,o.color)
      g.userData.id=o.id
      roots.set(o.id,g)
      scene.add(g)
      apply(o)
    }
    selected=id
    syncTools()
  }
  function focus(){
    const group=roots.get(selected)
    if(!group)return
    const box=new T.Box3().setFromObject(group)
    const center=box.isEmpty()?group.position.clone():box.getCenter(new T.Vector3())
    const radius=Math.max(1,box.getSize(new T.Vector3()).length()/2)
    const dir=camera.position.clone().sub(orbit.target).normalize()
    orbit.target.copy(center)
    camera.position.copy(center).addScaledVector(dir,radius*2.9)
    if(camera===ortho)camera.zoom=4/radius
    camera.updateProjectionMatrix()
    orbit.update()
    invalidate()
  }
  function resize(){
    const w=stage.clientWidth,h=stage.clientHeight
    if(!w||!h)return
    renderer.setSize(w,h,false)
    perspective.aspect=gameCam.aspect=w/h
    ortho.left=-5*w/h
    ortho.right=5*w/h
    ortho.top=5
    ortho.bottom=-5
    for(const c of [perspective,ortho,gameCam])c.updateProjectionMatrix()
    invalidate()
  }
  new ResizeObserver(resize).observe(stage)
  resize()
  function toggleProjection(){
    const prev=camera
    camera=camera===perspective?ortho:perspective
    camera.position.copy(prev.position)
    camera.quaternion.copy(prev.quaternion)
    if(camera===ortho)ortho.zoom=5/(camera.position.distanceTo(orbit.target)*Math.tan(rad(perspective.fov/2)))
    orbit.object=camera
    transform.camera=camera
    camera.updateProjectionMatrix()
    orbit.update()
    $('perspective').textContent=camera===ortho?'Ortografik':'Perspektif'
    invalidate()
  }
  function home(){
    if(camera===ortho)toggleProjection()
    camera.position.fromArray(homePosition)
    orbit.target.fromArray(homeTarget)
    orbit.update()
    invalidate()
  }
  function updateAxis(){
    const q=camera.quaternion.clone().invert()
    const labels=['X','Y','Z']
    const colors=['#ff728c','#78e9ad','#89b7ff']
    let items=[]
    for (let i=0;i<3;i++) for(const sign of [-1,1]){
      const v=new T.Vector3().setComponent(i,sign).applyQuaternion(q)
      const x=42+v.x*29,y=42-v.y*29
      items.push({z:v.z,svg:`<g data-axis="${i}" data-sign="${sign}"><path d="M42 42L${x} ${y}" stroke="${colors[i]}" stroke-width="2"/><circle cx="${x}" cy="${y}" r="${sign>0?10:5}" fill="${colors[i]}"/>${sign>0?`<text x="${x}" y="${y+4}" fill="#212438" text-anchor="middle" font-size="11" font-weight="700">${labels[i]}</text>`:''}</g>`})
    }
    $('axis').firstElementChild.innerHTML=items.sort((a,b)=>a.z-b.z).map(o=>o.svg).join('')
  }
  $('axis').onclick=e=>{
    const a=e.target.closest('g')
    if(!a)return
    const distance=camera.position.distanceTo(orbit.target)
    const dir=new T.Vector3().setComponent(+a.dataset.axis,+a.dataset.sign)
    camera.position.copy(orbit.target).addScaledVector(dir,distance)
    orbit.maxPolarAngle=PI-.0001
    orbit.update()
    invalidate()
  }
  orbit.addEventListener('change',invalidate)
  const wireMat=new T.MeshBasicMaterial({color:0xcaafff,wireframe:true})
  function selectionBounds(){
    const root=roots.get(selected), box=$('selection')
    box.hidden=true
    if(game||mode!=='pick'||!root?.visible)return
    const bounds=new T.Box3().setFromObject(root)
    if(bounds.isEmpty())return
    const projected=new T.Box3()
    for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])
      for(const z of [bounds.min.z,bounds.max.z])projected.expandByPoint(new T.Vector3(x,y,z).project(camera))
    const w=stage.clientWidth/2,h=stage.clientHeight/2
    if(projected.max.z>=1||projected.min.z< -1)return
    const left=(projected.min.x+1)*w-2,top=(1-projected.max.y)*h-2
    const width=(projected.max.x-projected.min.x)*w+4,height=(projected.max.y-projected.min.y)*h+4
    if(width>w*1.85||height>h*1.85)return
    Object.assign(box.style,{left:left+'px',top:top+'px',width:width+'px',height:height+'px'})
    box.hidden=false
  }
  const outline=new T.LineBasicMaterial({depthTest:false,transparent:true,opacity:.82})
  const boxGuide=new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry()),outline)
  const sphereGuide=new T.LineSegments(new T.WireframeGeometry(new T.SphereGeometry(1,16,10)),outline)
  scene.add(boxGuide,sphereGuide)
  function showCollider(){
    boxGuide.visible=sphereGuide.visible=false
    const root=roots.get(selected), c=events.find(selected)?.collider
    if(game||!c||!root?.visible)return
    const guide=c.shape==='box'?boxGuide:sphereGuide
    guide.visible=true
    guide.renderOrder=100
    outline.color.set(c.trigger?0xffb454:0x52ffbd)
    guide.quaternion.copy(root.quaternion)
    guide.position.fromArray(c.center).multiply(root.scale).applyQuaternion(root.quaternion).add(root.position)
    if(guide===boxGuide)guide.scale.fromArray(c.size).multiply(root.scale)
    else guide.scale.setScalar(c.radius*Math.max(...root.scale.toArray()))
  }
  function render(){
    if(!dirty)return
    const cam=game?gameCam:camera
    sky.position.copy(cam.position)
    if(!game)updateAxis()
    if(wire&&!game){
      for(const group of roots.values()) group.traverse(m=>{if(m.isMesh){m.userData.old=m.material;m.material=wireMat}})
    }
    showCollider()
    renderer.render(scene,cam)
    selectionBounds()
    if(wire&&!game)for(const group of roots.values()) group.traverse(m=>{if(m.isMesh){m.material=m.userData.old;delete m.userData.old}})
    dirty=false
  }
  function toggle(name){
    if(name==='grid'){gridOn=!gridOn;$('grid').classList.toggle('active',gridOn)}
    if(name==='snap'){
      snapping=!snapping
      transform.setTranslationSnap(snapping?.5:null)
      transform.setRotationSnap(snapping?PI/12:null)
      transform.setScaleSnap(snapping?.1:null)
      $('snap').classList.toggle('active',snapping)
    }
    if(name==='wire'){wire=!wire;$('wire').classList.toggle('active',wire)}
    syncTools()
  }
  function bounds(id){
    const root=roots.get(id)
    const pose=[root.position.clone(),root.quaternion.clone(),root.scale.clone()]
    root.position.setScalar(0)
    root.quaternion.identity()
    root.scale.setScalar(1)
    const box=new T.Box3().setFromObject(root,true)
    root.position.copy(pose[0])
    root.quaternion.copy(pose[1])
    root.scale.copy(pose[2])
    root.updateMatrixWorld(true)
    return {size:box.getSize(new T.Vector3()).toArray().map(n=>Math.min(100000,Math.max(.001,round(n)))),
      center:box.getCenter(new T.Vector3()).toArray().map(round)}
  }
  return {bounds,rebuild,apply,render,home,focus,toggle,dropPoint,toggleProjection,
    isGame:()=>game,
    select(id){ selected=id;syncTools() },
    tool(t){mode=t;game=false;syncTools()},
    game(flag){game=flag;syncTools()},
    cameraPose(){return {p:camera.position.toArray().map(round),r:new T.Euler().setFromQuaternion(camera.quaternion,'YXZ').toArray().slice(0,3).map(deg).map(round)}}
  }
}
const PI=Math.PI
