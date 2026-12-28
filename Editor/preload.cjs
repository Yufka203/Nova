const { contextBridge, ipcRenderer } = require('electron')
const api = {}
for (const method of ['save','open','importScript','exportScript','fields','start','tick','stop','window','dirty','sample','test'])
  api[method] = (...args) => ipcRenderer.invoke(method, ...args)
contextBridge.exposeInMainWorld('nova', api)
