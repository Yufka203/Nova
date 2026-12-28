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
      if (type === 'v') req.values.push([+id, ...parts.map(Number)])
      if (type === 'l') req.logs.push([+id, decode(parts[0])])
      if (type === 'ok' || type === 'e') {
        clearTimeout(req.timer)
        this.pending = null
        const error = type === 'e' ? decode(parts[0]) : null
        req.resolve({ values: req.values, logs: req.logs, error, id: +id })
        if (error) this.close()
      }
    })
  }
  request(input) {
    if (this.closed || this.pending) return { error: 'Nova oturumu hazır değil.' }
    return new Promise(resolve => {
      const timer = setTimeout(() => this.close('Nova yanıt vermedi.'), 5000)
      this.pending = { resolve, timer, values: [], logs: [] }
      this.child.stdin.write(input + '\n')
    })
  }
  start(actors) {
    const lines = actors.map(({ source, fields }, i) => {
      if (typeof source !== 'string' || !source.trim()) throw Error('Betik boş.')
      const pairs = Object.entries(fields).map(([key, value]) => {
        if (!/^[A-Za-z_]\w*$/.test(key) || !Number.isFinite(value)) throw Error('Alan hatalı.')
        return key + ' ' + value
      })
      return ['add', i, Buffer.from(source).toString('hex'), ...pairs].join(' ')
    })
    lines.push('start')
    return this.request(lines.join('\n'))
  }
  tick(delta, x, z, jump) {
    if (![delta, x, z].every(Number.isFinite)) return { error: 'Kare verisi geçersiz.' }
    return this.request(['tick', Math.min(delta, 0.1), x, z, +!!jump].join(' '))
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
