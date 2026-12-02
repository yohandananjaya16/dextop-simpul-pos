const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('posWindow', {
  minimize: () => ipcRenderer.invoke('pos:minimize'),
  close: () => ipcRenderer.invoke('pos:close'),
  chooseBackupFolder: () => ipcRenderer.invoke('pos:folder'),
  print: () => ipcRenderer.invoke('pos:print'),
  signIn: (username,password) => ipcRenderer.invoke('pos:login',username,password),
  saveCustomerDocument: id => ipcRenderer.invoke('pos:document',id),
  exportSql: kind => ipcRenderer.invoke('pos:export',kind),
  restoreBackup: () => ipcRenderer.invoke('pos:restore'),
  github: (action,repo) => ipcRenderer.invoke('pos:github',action,repo),
  sync: (action,values) => ipcRenderer.invoke('pos:sync',action,values),
  report: request => ipcRenderer.invoke('pos:report',request),
  erp: (action, payload) => ipcRenderer.invoke('pos:erp', action, payload)
});
