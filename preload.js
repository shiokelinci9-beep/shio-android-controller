'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const inv = (c, ...a) => ipcRenderer.invoke(c, ...a);
const on = (c, cb) => ipcRenderer.on(c, (_e, p) => cb(p));
contextBridge.exposeInMainWorld('shio', {
  listDevices: () => inv('devices:list'),
  startMirror: (s) => inv('mirror:start', s),
  stopMirror: (s) => inv('mirror:stop', s),
  key: (s, k) => inv('device:key', s, k),
  text: (s, t) => inv('device:text', s, t),
  screenshot: (s) => inv('device:screenshot', s),
  installApk: (s) => inv('device:install', s),
  wifiConnect: (a) => inv('wifi:connect', a),
  goWireless: (s) => inv('wifi:go', s),
  openRecordings: () => inv('app:openRecordings'),
  wifiDisconnect: (a) => inv('wifi:disconnect', a),
  getDefaults: () => inv('settings:defaults'),
  getSettings: () => inv('settings:get'),
  saveSettings: (s) => inv('settings:save', s),
  info: () => inv('app:info'),
  openCast: () => inv('app:openCast'),
  openScreenshots: () => inv('app:openScreenshots'),
  onDevices: (cb) => on('devices', cb),
  onDevicesError: (cb) => on('devices-error', cb),
  onMirror: (cb) => on('mirror', cb),
  onLog: (cb) => on('log', cb)
});
