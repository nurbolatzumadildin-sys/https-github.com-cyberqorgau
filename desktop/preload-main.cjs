"use strict";
// Главное окно получает единственную функцию — открыть окно настроек ключей.
// Никакого доступа к Node.js, файлам или ключам у страницы нет.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("cqDesktop", {
  openSettings: () => ipcRenderer.send("cq:open-settings"),
  platform: process.platform,
});
