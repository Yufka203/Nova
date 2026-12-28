import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const catalog = {
  glb: ['3D Model', '#ffffff', 'boxes'],
  scout: ['İzci', '#f0f1fa', 'bot'],
  pine: ['Çam', '#42ad91', 'trees'],
  rock: ['Kaya', '#8387aa', 'mountain'],
  crate: ['Kargo', '#ff974a', 'package'],
  pad: ['Platform', '#75829b', 'disc-3'],
  beacon: ['Fener', '#74f9ff', 'lamp-floor'],
  cube: ['Küp', '#a4adcc', 'box'],
  sphere: ['Küre', '#a38afa', 'circle'],
  cylinder: ['Silindir', '#79bec6', 'cylinder'],
  cone: ['Koni', '#e7a461', 'cone'],
  plane: ['Zemin', '#566479', 'square'],
  island: ['Yüzen Ada', '#68bc8e', 'mountain-snow'],
  forest: ['Çam Korusu', '#469988', 'trees'],
  light: ['Güneş', '#ffe2bd', 'sun'],
  camera: ['Kamera', '#bcb8f3', 'video']
}

function seeded(seed) {
  return () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296)
}

const PI = Math.PI
const templates = new Map()

// Bake each prefab by material, so the forest and the island take only a few draw calls.
function build(type) {
  const batches = new Map(), rand = seeded(241)
  function part(g, c, x, y, z, rx = 0, ry = 0, rz = 0) {
    if (g.index) { const prev = g; g = g.toNonIndexed(); prev.dispose() }
    g.deleteAttribute('uv')
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z)
    if (!batches.has(c)) batches.set(c, [])
    batches.get(c).push(g)
  }
  function box(w,h,d,r,...args) {
    part(r ? new RoundedBoxGeometry(w,h,d,2,r) : new T.BoxGeometry(w,h,d), ...args)
  }
  function ball(w,h,d,...args) {
    part(new T.SphereGeometry(1,28,18).scale(w,h,d),...args)
  }
  function cyl(t,b,h,n,...args) { part(new T.CylinderGeometry(t,b,h,n), ...args) }
  const primary = 'primary', dark = '#273247', ink = '#111c31', orange = '#ff922e'
  const glow = '!#65ffff', ice = '#c2d3df', metal = '#4a536f'
  const stone = (x,y,z,s,c) => part(new T.DodecahedronGeometry(1).scale(s, s*(.52+rand()*.65),s*.75),c,x,y,z,rand(),rand())
  function pine(x,z,s) {
    cyl(.088*s,.16*s,1.3*s,7,'#674447',x,.6*s,z)
    for (let i=0;i<3;i++) {
      const size = (.82-i*.14)*s
      cyl(.012,size,1.65*s,8,[primary,'#319889','#6bc796'][i],x,(1.32+i*.63)*s,z,0,i*.5)
    }
  }
  switch(type) {
    case 'scout':
      // Ceramic shell, recessed glass visor and two floating thruster pods.
      box(1.86,1.42,1.52,.51,primary,0,.25,0)
      box(1.65,1.09,.59,.285,dark,0,.23,.53)
      box(1.54,.98,.54,.26,ink,0,.23,.586)
      box(.38,.065,.18,.025,ice,0,.955,.06)
      box(.28,.12,.08,.025,orange,0,.824,.596,.5)
      cyl(.51,.44,.23,32,metal,0,-.51,0)
      cyl(.44,.4,.08,32,glow,0,-.65,0)
      cyl(.38,.3,.12,32,ink,0,-.746,0)
      cyl(.26,.21,.05,32,glow,0,-.81,0)
      cyl(.029,.045,.51,10,dark,.5,1.095,-.08,0,0,-.2)
      ball(.103,.103,.103,'!#ffae48',.55,1.36,-.08)
      for (const side of [-1,1]) {
        box(.132,.34,.048,.024,glow,side*.325,.245,.866)
        box(.12,.024,.025,.01,'!#179fb9',side*.5,.025,.849)
        cyl(.33,.33,.135,28,dark,.944*side,.265,0,0,0,PI/2)
        cyl(.26,.26,.16,28,orange,1.003*side,.265,0,0,0,PI/2)
        cyl(.142,.142,.17,24,primary,1.015*side,.265,0,0,0,PI/2)
        box(.19,.14,.29,.04,dark,side*.98,-.32,0)
        box(.43,.74,.62,.18,primary,side*1.195,-.44,.005,0,0,side*.21)
        box(.447,.14,.64,.065,orange,side*1.21,-.52,.004,0,0,side*.21)
        cyl(.164,.138,.16,16,metal,side*1.27,-.8,0,0,0,side*.21)
        cyl(.148,.126,.065,16,glow,side*1.286,-.899,0,0,0,side*.21)
        for (let i=0;i<3;i++) box(.04,.135,.06,.015,dark,side*(.5-i*.087),-.03,-.757)
      }
      break
    case 'pad':
      cyl(2.22,2.36,.18,12,dark,0,.09,0)
      cyl(2.16,2.21,.09,12,primary,0,.22,0)
      cyl(1.78,1.78,.03,48,ink,0,.275,0)
      cyl(1.66,1.66,.03,48,metal,0,.29,0)
      for (let i=0;i<12;i++) {
        const a=i*PI/6
        box(.68,.04,.086,.012,i%3===0?'!#ffc57e':glow,Math.sin(a)*1.947,.275,Math.cos(a)*1.947,0,a)
        box(.034,.02,.294,0,dark,Math.sin(a+.262)*1.97,.27,Math.cos(a+.262)*1.97,0,a+.262)
      }
      part(new T.TorusGeometry(1.73,.022,6,64),glow,0,.31,0,PI/2)
      for (let i of [-1,1]) box(.15,.025,1.14,0,ice,i*.4,.31,0)
      box(.15,.025,1.4,0,ice,0,.312,0,0,-.62)
      break
    case 'beacon':
      cyl(.26,.35,.15,8,metal,0,.08,0)
      cyl(.115,.18,.82,8,dark,0,.55,0)
      cyl(.15,.15,.18,8,orange,0,.77,0)
      cyl(.19,.19,.13,8,ink,0,.99,0)
      cyl(.15,.15,.59,8,'!primary',0,1.34,0)
      cyl(.135,.2,.14,8,metal,0,1.68,0)
      break
    case 'crate':
      box(1.32,1.19,1.24,.09,primary,0,.61,0)
      for (const side of [-1,1]) {
        box(.14,1.26,1.29,.045,dark,side*.46,.626,0)
        box(.5,.34,.051,.02,metal,0,.63,side*.623)
        box(.32,.055,.053,.014,glow,0,.64,side*.63)
        for (const d of [-1,1]) box(1.388,.108,.86,.018,dark,0,.6+d*.4,0)
      }
      break
    case 'pine': pine(0,0,1); break
    case 'forest':
      for (const tree of [[-4,-1,1.47],[-3.2,-3.25,.91],[-5,.6,.8],[-4.05,1.2,.62],
        [-1.7,-4.8,1.12],[1.2,-4.9,.8],[3.9,-3.35,1.48],[4.9,-2.15,.97],[5.45,-.85,.66]]) pine(...tree)
      break
    case 'rock': stone(0,.28,0,.95,primary); break
    case 'island': {
      cyl(6.04,5.89,.31,18,primary,0,-.155,0)
      cyl(5.82,3.3,2.66,18,'#484766',0,-1.62,0)
      for (let i=0;i<36;i++) {
        const a=i*2*PI/36, r=5.53+rand()*.24, x=Math.sin(a)*r,z=Math.cos(a)*r
        const height=1+rand()*1.95
        cyl(.74,.46,height,6,['#495471','#535c77','#39455f'][i%3],x,-.22-height/2,z,0,a)
        cyl(.73,.74,.25,6,i%3 ? primary : '#76c98e',x,-.15,z,0,a)
        if(rand()>.5) stone(x*.95,.1,z*.95,.22+rand()*.4,'#79849a')
      }
      for(let i=0;i<19;i++) {
        const a=rand()*2*PI, r=3.5+rand()*1.9
        stone(Math.sin(a)*r,.12,Math.cos(a)*r,.22+rand()*.46,i%2?'#7b849e':'#606b83')
      }
      for(let i=0;i<185;i++) {
        const a=rand()*2*PI, r=2.44+rand()*3.4,x=Math.sin(a)*r,z=Math.cos(a)*r
        const h=.06+rand()*.24
        for(let j=-1;j<2;j++) cyl(0,.045,h,4,i%3?'#439b71':'#afdf80',x+j*.06,h*.41,z,0,a,-j*.4)
        if (i%10===0) cyl(.048,.036,.085,6,i%20?'#ffe6a1':'#fff5d9',x,h,z)
      }
      break
    }
    case 'cube': box(1.4,1.4,1.4,.04,primary,0,0,0); break
    case 'sphere': ball(.84,.84,.84,primary,0,0,0); break
    case 'cylinder': cyl(.7,.7,1.6,40,primary,0,0,0); break
    case 'cone': cyl(0,.85,1.6,32,primary,0,0,0); break
    case 'plane': box(9,.08,9,0,primary,0,-.04,0); break
  }
  const result = new T.Group()
  for(const [key,geos] of batches) {
    const color=key.replace('!','').replace('primary',catalog[type][1])
    const material=key.startsWith('!')?new T.MeshBasicMaterial({color}):
      new T.MeshStandardMaterial({color,roughness:.73,metalness:.045,flatShading:['forest','pine','island','rock'].includes(type)})
    material.userData.tint=key.includes('primary')
    const mesh=new T.Mesh(mergeGeometries(geos),material)
    mesh.castShadow=true
    mesh.receiveShadow=true
    result.add(mesh)
    geos.forEach(g=>g.dispose())
  }
  return result
}

export function model(type,color) {
  if(!templates.has(type)) templates.set(type,build(type))
  const group=templates.get(type).clone()
  for(const mesh of group.children) {
    if(mesh.material?.userData.tint){
      mesh.material=mesh.material.clone()
      mesh.material.color.set(color || catalog[type][1])
    }
  }
  return group
}

export function backdrop(scene) {
  const sky=new T.Mesh(new T.SphereGeometry(180,48,32),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 v;
      void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 v;
    void main(){
      vec3 d=normalize(v);
      vec3 col=mix(vec3(.99,.58,.49),vec3(.25,.36,.77),smoothstep(-.13,.32,d.y));
      col=mix(col,vec3(.055,.1,.31),smoothstep(.32,1.,d.y));
      col=mix(col,vec3(.31,.36,.65),smoothstep(.1,.8,-d.y));
      float sun=distance(d,normalize(vec3(-.19,.037,-1.)));
      col+=vec3(1.,.63,.33)*(.39*exp(-sun*5.)+.86*(1.-smoothstep(.059,.062,sun)));
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`
  }))
  sky.renderOrder=-10
  scene.add(sky)
  const rand=seeded(517)
  for(let layer=0;layer<3;layer++){
    const r=57+layer*17, vertices=[],colors=[]
    const points=[]
    for(let i=0;i<100;i++){
      const a=i*PI/50
      points.push([Math.cos(a)*r, -8+layer*4+rand()*6+Math.sin(a*7+layer)*2,Math.sin(a)*r])
    }
    for(let i=0;i<100;i++) {
      const a=points[i],b=points[(i+1)%100],c=[a[0],-100,a[2]],d=[b[0],-100,b[2]]
      vertices.push(...a,...b,...c,...b,...c,...d)
      const upper=new T.Color(['#767db8','#ac9ecf','#e3b5cf'][layer])
      const lower=new T.Color(['#282b56','#5b659e','#a583c4'][layer])
      for(const point of [a,b,c,b,c,d]){
        const color=point[1]===-100?lower:upper
        colors.push(color.r,color.g,color.b)
      }
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    const ridge=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
    scene.add(ridge)
  }
  return sky
}

export async function loadAsset(asset) {
  const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js')
  const buffer=Uint8Array.from(atob(asset.data),c=>c.charCodeAt(0)).buffer
  const header=new DataView(buffer)
  if(header.byteLength<20 || header.getUint32(0,true)!==0x46546c67 ||
     header.getUint32(4,true)!==2 || header.getUint32(8,true)!==header.byteLength)
    throw Error('GLB 2.0 dosyası bekleniyor.')
  const manager=new T.LoadingManager()
  manager.setURLModifier(url=>{
    if(!url.startsWith('blob:')&&!url.startsWith('data:'))throw Error('GLB kaynaklarını dosyaya gömün.')
    return url
  })
  const gltf=await new GLTFLoader(manager).parseAsync(buffer,'')
  const container=new T.Group()
  let count=0
  gltf.scene.traverse(node=>{
    if(node.isSkinnedMesh)throw Error('İskeletli modeller henüz desteklenmiyor.')
    if(node.isMesh){node.castShadow=true;node.receiveShadow=true;count++}
    if(node.isLight||node.isCamera)node.visible=false
  })
  if(!count)throw Error('GLB içinde çizilebilir geometri yok.')
  container.add(gltf.scene)
  return container
}

export function registerAsset(asset,group){
  templates.set(asset.id,group)
}

export function clearAssets(){
  for(const [id,group] of templates){
    if(Object.hasOwn(catalog,id))continue
    group.traverse(node=>{
      node.geometry?.dispose()
      for(const mat of [node.material].flat().filter(Boolean)){
        for(const v of Object.values(mat))if(v?.isTexture)v.dispose()
        mat.dispose()
      }
    })
    templates.delete(id)
  }
}
