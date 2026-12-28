const { spawn, execFile } = require('node:child_process')
const { createInterface } = require('node:readline')
const path = require('node:path')
const { promisify } = require('node:util')
const bin = name => path.resolve(__dirname, '../build/Release', name + '.exe')
const decode = hex => Buffer.from(hex || '', 'hex').toString('utf8')

async function fields(source) {
  const child = promisify(execFile)(bin('nova'), ['--fields', '-'], { timeout: 4000, windowsHide: true })
  child.child.stdin.on('error', () => {})
  child.child.stdin.end(source)
  try {
    const { stdout } = await child
    return { fields: stdout.trim().split(/\r?\n/).filter(Boolean).map(row => {
      const [name, min, max, initial] = row.split('\t')
      return { name, min: +min, max: +max, initial: +initial }
    }) }
  } catch (e) { return { error: (e.stderr || e.message).trim() } }
}

class Session {
  constructor() {
    const child = this.child = spawn(bin('nova_editor_host'), [], { windowsHide: true })
    const fail = e => this.close(e.message)
    child.on('error', fail)
    child.stdin.on('error', fail)
    child.stdout.on('error', fail)
    child.on('close', () => this.close('Nova çalışma zamanı kapandı.'))
    createInterface({ input: child.stdout }).on('line', line => {
      const req = this.pending
      if (!req) return
      const [type, id, ...parts] = line.split(' ')
      if (type === 'p') req.commands.push([+id, parts[0], ...parts.slice(1).map(Number)])
      if (type === 'v') req.values.push([+id, ...parts.map(Number)])
      if (type === 'l') req.logs.push([+id, decode(parts[0])])
      if (type === 'ok' || type === 'e') {
        clearTimeout(req.timer)
        this.pending = null
        const error = type === 'e' ? decode(parts[0]) : null
        req.resolve({ commands: req.commands, values: req.values, logs: req.logs, error, id: +id })
        if (error) this.close()
      }
    })
  }
  request(input) {
    if (this.closed || this.pending) return { error: 'Nova oturumu hazır değil.' }
    return new Promise(resolve => {
      const timer = setTimeout(() => this.close('Nova yanıt vermedi.'), 5000)
      this.pending = { resolve, timer, commands: [], values: [], logs: [] }
      this.child.stdin.write(input + '\n')
    })
  }
  states() {
    return this.scripts.flatMap(i => this.physics?.state(i) ?? Array(10).fill(0))
  }
  async start(actors) {
    this.scripts = []
    this.time = 0
    if (actors.some(o => o.rigidbody || o.collider)) {
      const { Physics } = await import('./physics.mjs')
      this.physics = new Physics(actors)
    }
    const lines = actors.map(({ source, fields = {} }, i) => {
      if (source == null) return ''
      this.scripts.push(i)
      if (typeof source !== 'string' || !source.trim()) throw Error('Betik boş.')
      const pairs = Object.entries(fields).map(([key, value]) => {
        if (!/^[A-Za-z_]\w*$/.test(key) || !Number.isFinite(value)) throw Error('Alan hatalı.')
        return key + ' ' + value
      })
      return ['add', i, Buffer.from(source).toString('hex'), ...pairs].join(' ')
    })
    lines.push(['start', ...this.states()].join(' '))
    const packet = await this.request(lines.filter(Boolean).join('\n'))
    if (!packet.error && this.physics) this.physics.apply(packet, false)
    return packet
  }
  async tick(delta, x, z, jump) {
    if (![delta, x, z].every(Number.isFinite)) return { error: 'Kare verisi geçersiz.' }
    const run = (dt, button = jump) => this.request(['tick', dt, x, z, +!!button, ...this.states()].join(' '))
    if (!this.physics) return run(Math.min(delta, 0.1))
    this.time += Math.max(0, Math.min(delta, 0.1))
    this.jump ||= jump
    let result = { values: [], logs: [], error: null }
    const logs = []
    while (this.time + 1e-10 >= 1/60) {
      this.time -= 1/60
      result = await run(1/60, this.jump)
      if (result.error) return result
      this.jump = jump && this.time + 1e-10 >= 1/60
      this.physics.apply(result, true)
      logs.push(...result.logs)
    }
    result.logs = logs
    return result
  }
  close(error = 'Durduruldu') {
    if (this.closed) return
    this.closed = true
    if (this.pending) {
      clearTimeout(this.pending.timer)
      this.pending.resolve({ error })
      this.pending = null
    }
    this.child.kill()
  }
}
module.exports = { fields, Session }
