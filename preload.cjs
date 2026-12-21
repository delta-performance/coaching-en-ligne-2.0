const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('deltaDesktopAuth', Object.freeze({
  signInWithGoogle: () => ipcRenderer.invoke('auth:google')
}));

contextBridge.exposeInMainWorld('deltaDesktopApps', Object.freeze({
  openRugby: () => ipcRenderer.invoke('desktop:open-rugby')
}));

contextBridge.exposeInMainWorld('deltaDesktopNotifications', Object.freeze({
  setBadgeCount: count => ipcRenderer.send('notifications:set-badge-count', count),
  showMessage: message => ipcRenderer.send('notifications:show-message', message)
}));

contextBridge.exposeInMainWorld('deltaGemini', Object.freeze({
  keyStatus: () => ipcRenderer.invoke('gemini:key-status'),
  saveKey: key => ipcRenderer.invoke('gemini:save-key', key),
  deleteKey: () => ipcRenderer.invoke('gemini:delete-key'),
  generateProgram: request => ipcRenderer.invoke('gemini:generate-program', request),
  analyzeClientProgress: request => ipcRenderer.invoke('gemini:analyze-client-progress', request),
  generateNutritionPlan: request => ipcRenderer.invoke('gemini:generate-nutrition-plan', request),
  analyzeNutritionReport: request => ipcRenderer.invoke('gemini:analyze-nutrition-report', request)
}));
