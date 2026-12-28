const { app, BrowserWindow, ipcMain, dialog } = require('electron')
const path = require('node:path')
const fs = require('node:fs/promises')
const { randomUUID } = require('node:crypto')
const { fields, Session } = require('./runtime.cjs')
const smoke = process.argv.includes('--smoke')
const at = name => path.join(__dirname, name)
let win, session, dirty = false, currentFile, pendingFile
const listen = (key, fn) => ipcMain.handle(key, (event, ...args) => {
  if (event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame) throw Error('Geçersiz pencere')
  return fn(...args)
})
const filter = script => [{ name: script ? 'Nova betiği' : 'Nova sahnesi', extensions: [script ? 'nova' : 'novascene'] }]
async function read(script) {
  const { canceled, filePaths } = smoke && !script ? { filePaths: [at('../build/editor-test.novascene')] } : await dialog.showOpenDialog(win, {
    properties: ['openFile'], filters: script ? [{ name:'Nova ve 3D modeller', extensions:['nova','glb'] }] : filter(false),
    defaultPath: script ? at('../Examples') : app.getPath('documents')
  })
  if (canceled) return null
  const file = filePaths[0]
  if ((await fs.stat(file)).size > 24 * 1024 * 1024) throw Error('Dosya 24 MiB sınırını aşıyor.')
  if (script && path.extname(file).toLowerCase() === '.glb') {
    return { name:path.basename(file), data:await fs.readFile(file,'base64') }
  }
  const text = await fs.readFile(file, 'utf8')
  if (!script) pendingFile = file
  return { name: path.basename(file), text }
}
async function save(text, name, script, as) {
  if (Buffer.byteLength(text) > 24 * 1024 * 1024) throw Error('Dosya 24 MiB sınırını aşıyor.')
  let file = currentFile
  if (as || !file || script) {
    const result = smoke ? {filePath:at('../build/editor-test.novascene')} : await dialog.showSaveDialog(win, {
      defaultPath: path.join(app.getPath('documents'), path.basename(name)),
      filters: filter(script)
    })
    if (result.canceled) return null
    file = result.filePath
    const extension = script ? '.nova' : '.novascene'
    if (!file.toLowerCase().endsWith(extension)) file += extension
  }
  const temp = path.join(path.dirname(file), '.nova-' + randomUUID() + '.tmp')
  try {
    await fs.writeFile(temp, text, { encoding: 'utf8', flag: 'wx', flush: true })
    await fs.rename(temp, file)
  } finally {
    await fs.rm(temp, { force: true })
  }
  if (!script) currentFile = file
  return path.basename(file)
}

app.whenReady().then(() => {
  win = new BrowserWindow({
    width: 1536, height: 960, minWidth: 1080, minHeight: 700, frame: false,
    backgroundColor: '#14151a', title: 'Nova Engine', show: false,
    webPreferences: { backgroundThrottling: !smoke, preload: at('preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false }
  })
  win.removeMenu()
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', e => e.preventDefault())
  win.on('close', event => {
    if (!smoke && dirty && dialog.showMessageBoxSync(win, {
      type: 'question', message: 'Kaydedilmemiş değişiklikler silinsin mi?',
      buttons: ['Düzenlemeye dön', 'Kaydetmeden kapat'], cancelId: 0
    }) === 0) event.preventDefault()
  })
  win.on('closed', () => session?.close())
  win.webContents.on('render-process-gone', () => session?.close())
  listen('dirty', value => { dirty = !!value })
  listen('window', action => {
    if (action === 'min') win.minimize()
    if (action === 'max') win.isMaximized() ? win.unmaximize() : win.maximize()
    if (action === 'close') win.close()
    if (action === 'acceptFile') currentFile = pendingFile
    if (action === 'new') currentFile = undefined
  })
  listen('sample', () => fs.readFile(at('Scout.nova'), 'utf8'))
  listen('open', () => read(false))
  listen('save', (text, name, as) => save(text, name, false, as))
  listen('importScript', () => read(true))
  listen('exportScript', (text, name) => save(text, name, true, true))
  listen('fields', fields)
  listen('stop', () => { session?.close(); session = null })
  listen('start', actors => {
    session?.close()
    session = new Session()
    return session.start(actors)
  })
  listen('tick', (...args) => session?.tick(...args) || { error: 'Oturum kapalı.' })
  listen('test', async (action, data) => {
    if (!smoke) return false
    if (action === 'capture') {
      await win.webContents.capturePage()
      await new Promise(resolve=>setTimeout(resolve,250))
      const image = await win.webContents.capturePage()
      const preview=image.resize({width:1480})
      await fs.writeFile(at('../build/editor-' + (['play','physics'].includes(data) ? data : 'scene') + '.png'), preview.toPNG())
    }
    if (action === 'done') {
      console.log(data || 'NOVA_EDITOR_OK')
      session?.close()
      app.exit(data ? 1 : 0)
    }
    return true
  })
  if (smoke) {
    win.webContents.on('console-message', event => console.log(event.message))
    setTimeout(() => { console.error('Test timed out'); app.exit(2) }, 45000).unref()
  } else {
    win.once('ready-to-show', () => { win.maximize(); win.show() })
  }
  win.loadFile(at('index.html'), { query: smoke ? { test: '1' } : {} })
})
app.on('window-all-closed', () => app.quit())
