const test = require('node:test')
const assert = require('node:assert/strict')
const { Session, fields } = require('./runtime.cjs')
const body = {mass:1, gravity:true, damping:0, kinematic:false, freezeRotation:true}
const box = {shape:'box', size:[1,1,1], center:[0,0,0], friction:.5, bounce:0, trigger:false}
const actor = (y, options) => ({p:[0,y,0],r:[0,0,0],s:[1,1,1],...options})
async function play(t, actors) {
  const session = new Session()
  t.after(()=>session.close())
  const start = await session.start(actors)
  assert.equal(start.error,null)
  return async (dt=.1,jump=false)=>{
    const packet = await session.tick(dt,0,0,jump)
    assert.equal(packet.error,null)
    return packet
  }
}

test('Trigger pass-through, solid contact, grounding, and jump exit', async t=>{
  const source = `on fixed(float dt) {
    if(triggerEnter()){ print("in"); }
    if(triggerExit()){ print("out"); }
    if(collisionEnter()){ print("hit"); }
    if(collisionExit()){ print("left"); }
    if(isGrounded() && collisionStay() && pressed("jump")){ addImpulse(Vector3(0,5,0)); }
  }`
  const step = await play(t,[
    actor(-.5,{collider:box,s:[10,1,10]}),
    actor(2,{collider:{...box,trigger:true}}),
    actor(4,{rigidbody:body,collider:{...box,shape:'sphere',radius:.5},source})
  ])
  const logs=[]
  for(let i=0;i<20;i++)logs.push(...(await step()).logs)
  assert.deepEqual(logs,[[2,'in'],[2,'out'],[2,'hit']])
  const result = await step(.1,true)
  assert.ok(result.values[0][3]+4>.85)
  assert.deepEqual(result.logs,[[2,'left']])
})

test('Start impulse, force per step, mass, no gravity and kinematic motion', async t=>{
  const source = `on start(){ addImpulse(Vector3(2,0,0)); }
    on fixed(float dt){ addForce(Vector3(0,0,60)); }`
  const step = await play(t,[
    actor(1,{rigidbody:{...body,gravity:false,mass:2},source}),
    actor(1,{rigidbody:{...body,kinematic:true},source:
      'Vector3 position=Vector3.Zero; on fixed(float dt){ position.x+=dt; }'})
  ])
  assert.deepEqual((await step(1/120)).values,[])
  const result = await step(1/120)
  const [, , x,y,z] = result.values.find(([i])=>i===0)
  assert.ok(Math.abs(x-1/60)<1e-7 && y===0 && Math.abs(z-1/120)<1e-7)
  assert.ok(Math.abs(result.values.find(([i])=>i===1)[2]-1/60)<1e-7)
})

test('Scaled, offset box lands on static collider without any script', async t=>{
  const step = await play(t,[
    actor(-.5,{collider:box}),
    actor(3,{rigidbody:body,collider:{...box,center:[0,.25,0]},s:[1,2,1]})
  ])
  for(let i=0;i<15;i++)await step()
  assert.ok(Math.abs((await step()).values[0][3]+3-.5)<.01)
})

test('Nova compiler checks physics argument types', async ()=>{
  assert.ok((await fields('on start(){addForce(1);}')).error)
  assert.ok((await fields('on start(){bool hit=bodyVelocity();}')).error)
})
