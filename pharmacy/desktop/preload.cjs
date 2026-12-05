const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("pharmacyDesktop", {
  isDesktop: true,
  getAppVersion: () => ipcRenderer.invoke("desktop:get-app-version"),
  getSyncStatus: (localToken) =>
    ipcRenderer.invoke("desktop:sync-status", localToken),
  syncNow: (localToken) =>
    ipcRenderer.invoke("desktop:sync-now", localToken),
  syncImmediately: () => ipcRenderer.invoke("desktop:sync-immediately"),
  connectCloud: (credentials) =>
    ipcRenderer.invoke("desktop:connect-cloud", credentials),
  authenticateOnline: (credentials) =>
    ipcRenderer.invoke("desktop:authenticate-online", credentials),
  disconnectCloud: (localToken) =>
    ipcRenderer.invoke("desktop:disconnect-cloud", localToken),
});
