const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('deltaDesktopAuth', Object.freeze({
  signInWithGoogle: () => ipcRenderer.invoke('auth:google')
}));

contextBridge.exposeInMainWorld('deltaDesktopApps', Object.freeze({
  openRugby: () => ipcRenderer.invoke('desktop:open-rugby')
}));

contextBridge.exposeInMainWorld('deltaGemini', Object.freeze({
  keyStatus: () => ipcRenderer.invoke('gemini:key-status'),
  saveKey: key => ipcRenderer.invoke('gemini:save-key', key),
  deleteKey: () => ipcRenderer.invoke('gemini:delete-key'),
  generateProgram: request => ipcRenderer.invoke('gemini:generate-program', request),
  generateNutritionPlan: request => ipcRenderer.invoke('gemini:generate-nutrition-plan', request)
}));
