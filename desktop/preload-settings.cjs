"use strict";
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("cqSettings", {
  get: () => ipcRenderer.invoke("cq:get-settings"),
  save: (payload) => ipcRenderer.invoke("cq:save-settings", payload),
  close: () => ipcRenderer.send("cq:close-settings"),
});
