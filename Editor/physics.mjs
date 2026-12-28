import * as C from 'cannon-es'
import { Euler, Quaternion } from 'three'
const rad = Math.PI / 180
const rotation = r => new C.Quaternion().setFromEuler(...r.map(x => x * rad), 'YXZ')
const angles = q => new Euler().setFromQuaternion(new Quaternion(q.x,q.y,q.z,q.w),'YXZ')
  .toArray().slice(0,3).map(x => x / rad)

export class Physics {
  constructor(actors) {
    this.world = new C.World({ gravity: new C.Vec3(0,-9.81,0) })
    this.world.solver.iterations = 16
    this.world.defaultContactMaterial.contactEquationRelaxation = 8
    this.world.broadphase = new C.SAPBroadphase(this.world)
    this.items = actors.map((o, i) => {
      const rb = o.rigidbody, c = o.collider
      if (!rb && !c) return null
      const dynamic = rb && !rb.kinematic
      const body = new C.Body({
        type: dynamic ? C.Body.DYNAMIC : rb ? C.Body.KINEMATIC : C.Body.STATIC,
        mass: dynamic ? rb.mass : 0, position: new C.Vec3(...o.p),
        quaternion: rotation(o.r), fixedRotation: rb?.freezeRotation,
        linearDamping: rb?.damping, isTrigger: c?.trigger
      })
      body.actor = i
      if (c) {
        body.material = new C.Material({ friction: Math.sqrt(c.friction), restitution: c.bounce })
        const shape = c.shape === 'sphere'
          ? new C.Sphere(c.radius * Math.max(...o.s))
          : new C.Box(new C.Vec3(...c.size.map((n,j) => n * o.s[j] / 2)))
        body.addShape(shape, new C.Vec3(...c.center.map((n,j) => n * o.s[j])))
      }
      this.world.addBody(body)
      return { o, body, dynamic, grounded:false, contacts:[new Set(), new Set()], edges:[0,0,0,0] }
    })
    for (const [name, edge] of [['beginContact',0], ['endContact',1]]) {
      this.world.addEventListener(name, ({bodyA:a,bodyB:b}) => {
        const kind = +(a.isTrigger || b.isTrigger)
        for (const [self, other] of [[a,b],[b,a]]) {
          const item = this.items[self.actor]
          item.contacts[kind][edge ? 'delete' : 'add'](other.actor)
          item.edges[kind*2+edge] = 1
        }
      })
    }
  }

  state(i) {
    const item = this.items[i]
    if (!item) return
    const {body,grounded,contacts,edges} = item
    return [...body.velocity.toArray(), +grounded, edges[0], +!!contacts[0].size, edges[1],
      edges[2], +!!contacts[1].size, edges[3]]
  }

  apply(packet, advance) {
    // Dynamic poses belong to the solver. Collider dimensions are fixed at Play.
    packet.values = packet.values.filter(([i, channel, ...v]) => {
      const item = this.items[i]
      if (!item) return true
      if (item.dynamic || channel === 2) return false
      const {body,o} = item
      if (!channel) body.position.set(...v.map((n,j) => n + o.p[j]))
      else body.quaternion.copy(rotation(v.map((n,j) => n + o.r[j])))
      body.aabbNeedsUpdate = true
      this.world.broadphase.dirty = true
      return true
    })
    for (const [i, cmd, ...v] of packet.commands) {
      const item = this.items[i]
      if (!item?.dynamic) continue
      const vec = new C.Vec3(...v)
      if (cmd === 'setVelocity') item.body.velocity.copy(vec)
      if (cmd === 'addForce') item.body.applyForce(vec)
      if (cmd === 'addImpulse') item.body.applyImpulse(vec)
    }
    if (!advance) return
    for (const item of this.items) {
      if (!item) continue
      item.edges.fill(0)
      item.grounded = false
      if (item.dynamic && !item.o.rigidbody.gravity) item.body.force.y += 9.81 * item.body.mass
    }
    this.world.step(1/60)
    for (const {bi,bj,ni} of this.world.contacts) {
      if (bi.isTrigger || bj.isTrigger) continue
      if (ni.y < -.55) this.items[bi.actor].grounded = true
      if (ni.y > .55) this.items[bj.actor].grounded = true
    }
    for (const item of this.items) {
      if (!item?.dynamic) continue
      const {body,o} = item
      const p = body.position.toArray(), r = angles(body.quaternion)
      if (![...p,...r].every(Number.isFinite)) throw Error('Fizik simülasyonu sınırları aşıldı.')
      packet.values.push([body.actor,0,...p.map((n,j) => n-o.p[j])],
        [body.actor,1,...r.map((n,j) => n-o.r[j])])
    }
  }
}
