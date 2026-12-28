const test = require('node:test')
const assert = require('node:assert/strict')
const { Session, fields } = require('./runtime.cjs')

test('Independent instances, overrides, UTF-8 output, events and three transform channels', async t => {
  const s = new Session()
  t.after(() => s.close())
  const source = `
    expose(0,10) float speed = 3;
    Vector3 position = Vector3.Zero;
    Vector3 rotation = Vector3.Zero;
    Vector3 scale = Vector3.One;
    on start() { print("İzci"); }
    on frame(float dt) {
        position.x += axis("horizontal") * speed * dt;
        rotation.y += 90 * dt;
        if (pressed("jump")) { scale *= 2; emit("jump", true); }
    }`
  assert.deepEqual((await fields(source)).fields, [{name:'speed',min:0,max:10,initial:3}])
  const ready = await s.start([{source, fields:{}}, {source, fields:{speed:6}}])
  assert.deepEqual(ready.logs, [[0,'İzci'],[1,'İzci']])
  const result = await s.tick(.1,1,0,true)
  assert.ok(Math.abs(result.values[0][2]-.3)<1e-5)
  assert.ok(Math.abs(result.values[3][2]-.6)<1e-5)
  assert.deepEqual(result.values[1],[0,1,0,9,0])
  assert.deepEqual(result.values[2],[0,2,2,2,2])
  assert.deepEqual(result.logs, [[0,'jump → true'],[1,'jump → true']])
  assert.deepEqual((await s.tick(.1,0,0,true)).logs,[])
})

test('A failing script identifies its actor and the next session runs cleanly', async t => {
  const s = new Session()
  t.after(() => s.close())
  const result = await s.start([{source:'int x=1;',fields:{}},{source:'print(unknown);',fields:{}}])
  assert.equal(result.id,1)
  assert.match(result.error,/N301/)
  const next = new Session()
  t.after(() => next.close())
  assert.equal((await next.start([])).error,null)
  assert.deepEqual((await next.tick(.016,0,0,false)).values,[])
})

test('Type, range and execution errors are reported without hanging the editor', async t => {
  for (const [source,fields,pattern] of [
    ['int position=0;',{},/Vector3/],
    ['expose(0,1) float speed=0;', {speed:3},/aralık/],
    ['while(true){}',{},/N403/],
    ['print(1\/0);',{},/N401/]
  ]) {
    const s = new Session()
    t.after(() => s.close())
    assert.match((await s.start([{source,fields}])).error,pattern)
  }
})
