const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('pet', {
  getConfig: () => ipcRenderer.invoke('get-config'),
  onState: (cb) => ipcRenderer.on('state', (_e, s) => cb(s)),
  onAsk: (cb) => ipcRenderer.on('ask', () => cb()),
  onHideAsk: (cb) => ipcRenderer.on('hide-ask', () => cb()),
  answer: (yes) => ipcRenderer.send('answer', yes),
  setInteractive: (v) => ipcRenderer.send('interactive', v),
  contextMenu: () => ipcRenderer.send('context-menu'),
});
