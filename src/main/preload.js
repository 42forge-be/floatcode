const { contextBridge, ipcRenderer, webUtils } = require('electron');

const on = (channel) => (fn) => {
  const handler = (_e, data) => fn(data);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
};

contextBridge.exposeInMainWorld('fc', {
  loadSession: () => ipcRenderer.invoke('session:load'),
  saveSession: (data) => ipcRenderer.send('session:save', data),
  saveSessionSync: (data) => ipcRenderer.sendSync('session:saveSync', data),

  close: () => ipcRenderer.send('win:close'),
  shade: (v) => ipcRenderer.send('win:shade', v),
  pin: (v) => ipcRenderer.send('win:pin', v),
  floatFullscreen: (v) => ipcRenderer.send('win:floatFullscreen', v),
  idleOpacity: (v) => ipcRenderer.send('win:idleOpacity', v),
  hover: (v) => ipcRenderer.send('win:hover', v),

  openDialog: () => ipcRenderer.invoke('file:open'),
  readFile: (p) => ipcRenderer.invoke('file:read', p),
  saveFile: (p, content) => ipcRenderer.invoke('file:save', { path: p, content }),
  saveAs: (content, defaultName) => ipcRenderer.invoke('file:saveAs', { content, defaultName }),
  pathForFile: (file) => webUtils.getPathForFile(file),

  run: (req) => ipcRenderer.invoke('run:start', req),
  stop: (tabId) => ipcRenderer.send('run:stop', tabId),
  stdin: (tabId, text) => ipcRenderer.send('run:stdin', { tabId, text }),
  openRunners: () => ipcRenderer.invoke('runners:open'),
  openExternal: (url) => ipcRenderer.send('open:external', url),
  about: () => ipcRenderer.send('app:about'),
  langStatus: (opts) => ipcRenderer.invoke('langs:status', opts || {}),
  openTerminal: () => ipcRenderer.send('tools:terminal'),
  installCLT: () => ipcRenderer.send('tools:installCLT'),
  copy: (text) => ipcRenderer.send('clipboard:write', String(text)),

  onRunOut: on('run:out'),
  onRunExit: on('run:exit'),
  onWinState: on('win:state'),
  onMenuCmd: on('menu:cmd'),
  onOpenFiles: on('files:open'),
});
