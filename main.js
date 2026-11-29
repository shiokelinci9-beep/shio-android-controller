'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, clipboard, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const { execFile, spawn } = require('child_process');
const core = require('./lib/core');

let win = null;
const mirrors = new Map(); // serial -> { child, stopping, tail }
let lastDevicesJson = '';
let pollTimer = null;
let warnedMissing = false;

const binDir = () => (app.isPackaged ? path.join(process.resourcesPath, 'bin') : path.join(__dirname, 'bin'));
function tool(name) {
  const exe = path.join(binDir(), name + '.exe');
  return fs.existsSync(exe) ? exe : name; // fallback ke PATH
}
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');

function loadSettings() {
  try { return core.normalizeSettings(JSON.parse(fs.readFileSync(settingsFile(), 'utf8'))); }
  catch { return core.normalizeSettings({}); }
}
function saveSettings(s) {
  const n = core.normalizeSettings(Object.assign({}, loadSettings(), s)); // gabung: simpan sebagian pun aman
  fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
  fs.writeFileSync(settingsFile(), JSON.stringify(n, null, 2));
  return n;
}

function send(ch, payload) { if (win && !win.isDestroyed()) win.webContents.send(ch, payload); }
function log(msg) { send('log', `[${new Date().toLocaleTimeString('id-ID')}] ${msg}`); }

function runAdb(args, opts = {}) {
  return new Promise((resolve, reject) => {
    execFile(tool('adb'), args, {
      timeout: opts.timeout || 15000, windowsHide: true, maxBuffer: 64 * 1024 * 1024,
      encoding: opts.binary ? 'buffer' : 'utf8'
    }, (err, stdout, stderr) => {
      if (err) { err.stderr = String(stderr || ''); return reject(err); }
      resolve(stdout);
    });
  });
}

async function listDevices() {
  const out = await runAdb(['devices', '-l'], { timeout: 8000 });
  return core.parseDevices(out);
}

async function poll() {
  try {
    const d = await listDevices();
    const j = JSON.stringify(d);
    if (j !== lastDevicesJson) { lastDevicesJson = j; send('devices', d); }
    warnedMissing = false;
  } catch (e) {
    if (!warnedMissing) { warnedMissing = true; send('devices-error', core.friendlyError(e)); log('ADB: ' + core.friendlyError(e)); }
  }
}

function startMirror(serial) {
  if (!core.isValidSerialOrAddress(serial)) throw new Error('Serial perangkat tidak valid.');
  if (mirrors.has(serial)) throw new Error('Mirroring untuk perangkat ini sudah berjalan.');
  const settings = loadSettings();
  let recordPath = null;
  if (settings.record) {
    const dir = path.join(app.getPath('videos'), 'SHIO');
    fs.mkdirSync(dir, { recursive: true });
    recordPath = path.join(dir, `rekam-${core.safeFileName(serial)}-${new Date().toISOString().replace(/[:.]/g, '-')}.mp4`);
  }
  const args = core.buildScrcpyArgs(serial, settings, recordPath);
  const child = spawn(tool('scrcpy'), args, { env: Object.assign({}, process.env, { ADB: tool('adb') }), windowsHide: false });
  const entry = { child, stopping: false, tail: '' };
  mirrors.set(serial, entry);
  const onData = (d) => { entry.tail = (entry.tail + d.toString()).slice(-2000); };
  child.stdout.on('data', onData);
  child.stderr.on('data', onData);
  child.on('error', (e) => {
    mirrors.delete(serial);
    send('mirror', { serial, running: false, error: core.friendlyError(e) });
    log('scrcpy gagal dijalankan: ' + core.friendlyError(e));
  });
  child.on('exit', (code) => {
    mirrors.delete(serial);
    const clean = entry.stopping || code === 0;
    send('mirror', { serial, running: false, error: clean ? null : core.friendlyError(entry.tail) });
    log(`Mirroring ${serial} berhenti (kode ${code}).`);
    if (recordPath) log('Rekaman tersimpan: ' + recordPath);
  });
  send('mirror', { serial, running: true });
  log(`Mirroring ${serial} dimulai.` + (recordPath ? ' Merekam ke ' + recordPath : ''));
}

function stopMirror(serial) {
  const e = mirrors.get(serial);
  if (!e) return;
  e.stopping = true;
  try { e.child.kill(); } catch { /* sudah mati */ }
}
function stopAll() { for (const s of [...mirrors.keys()]) stopMirror(s); }

const handle = (name, fn) => ipcMain.handle(name, async (_e, ...a) => {
  try { return { ok: true, data: await fn(...a) }; }
  catch (e) { const m = core.friendlyError(e); log(`${name}: ${m}`); return { ok: false, error: m }; }
});

function needSerial(s) { if (!core.isValidSerialOrAddress(s)) throw new Error('Pilih perangkat yang valid dulu.'); return s; }

handle('devices:list', () => listDevices());
handle('mirror:start', (s) => startMirror(needSerial(s)));
handle('mirror:stop', (s) => stopMirror(needSerial(s)));
handle('device:key', async (s, name) => {
  const code = core.KEYCODES[name];
  if (!code) throw new Error('Tombol tidak dikenal.');
  await runAdb(['-s', needSerial(s), 'shell', 'input', 'keyevent', String(code)]);
});
handle('device:text', async (s, text) => {
  if (!text) return;
  await runAdb(['-s', needSerial(s), 'shell', 'input', 'text', core.escapeInputText(text)]);
});
handle('device:screenshot', async (s) => {
  const buf = await runAdb(['-s', needSerial(s), 'exec-out', 'screencap', '-p'], { binary: true, timeout: 20000 });
  const act = loadSettings().screenshotAction;
  const res = { file: null, clipboard: false };
  if (act === 'file' || act === 'both') {
    const dir = path.join(app.getPath('pictures'), 'SHIO');
    fs.mkdirSync(dir, { recursive: true });
    const f = path.join(dir, `screenshot-${new Date().toISOString().replace(/[:.]/g, '-')}.png`);
    fs.writeFileSync(f, buf);
    res.file = f;
    log('Screenshot disimpan: ' + f);
  }
  if (act === 'clipboard' || act === 'both') {
    clipboard.writeImage(nativeImage.createFromBuffer(buf));
    res.clipboard = true;
    log('Screenshot disalin ke clipboard.');
  }
  return res;
});
handle('device:install', async (s) => {
  const r = await dialog.showOpenDialog(win, { title: 'Pilih file APK', filters: [{ name: 'APK', extensions: ['apk'] }], properties: ['openFile'] });
  if (r.canceled || !r.filePaths[0]) return null;
  log('Memasang APK ' + path.basename(r.filePaths[0]) + ' ...');
  const out = await runAdb(['-s', needSerial(s), 'install', '-r', r.filePaths[0]], { timeout: 180000 });
  if (!/Success/i.test(out)) throw new Error(out);
  log('APK berhasil dipasang.');
  return path.basename(r.filePaths[0]);
});
handle('wifi:connect', async (addr) => {
  needSerial(addr);
  const out = String(await runAdb(['connect', addr], { timeout: 15000 }));
  if (!/connected to/i.test(out) || /cannot|failed/i.test(out)) throw new Error(out);
  return out.trim();
});
handle('wifi:disconnect', (addr) => runAdb(['disconnect', needSerial(addr)]));
handle('wifi:go', async (s) => {
  needSerial(s);
  const ipOut = String(await runAdb(['-s', s, 'shell', 'ip', '-f', 'inet', 'addr', 'show', 'wlan0']));
  const ip = core.parseWlanIp(ipOut);
  if (!ip) throw new Error('HP belum terhubung ke Wi-Fi (alamat IP tidak ditemukan). Sambungkan HP ke Wi-Fi yang sama dengan PC.');
  const addr = ip + ':5555';
  await runAdb(['-s', s, 'tcpip', '5555']);
  await new Promise((r) => setTimeout(r, 2000));
  const out = String(await runAdb(['connect', addr], { timeout: 15000 }));
  if (!/connected to/i.test(out) || /cannot|failed/i.test(out)) throw new Error(out);
  log('Nirkabel aktif: ' + addr + '. Kabel USB boleh dicabut.');
  return addr;
});
handle('settings:get', () => loadSettings());
handle('settings:defaults', () => core.normalizeSettings({}));
handle('settings:save', (s) => saveSettings(s));
handle('app:info', async () => {
  let adbV = 'tidak tersedia';
  try { adbV = String(await runAdb(['version'])).split(/\r?\n/)[0]; } catch { /* biarkan */ }
  let scrcpyV = 'tidak tersedia';
  try {
    scrcpyV = await new Promise((res, rej) => execFile(tool('scrcpy'), ['--version'], { timeout: 8000, windowsHide: true }, (e, o) => e ? rej(e) : res(String(o).split(/\r?\n/)[0])));
  } catch { /* biarkan */ }
  return { adb: adbV, scrcpy: scrcpyV, version: app.getVersion(), binDir: binDir() };
});
// Mode Cast: buka pengaturan "Memproyeksikan ke PC ini" Windows (Miracast, tanpa USB debugging, tanpa kontrol).
handle('app:openCast', () => shell.openExternal('ms-settings:project'));
handle('app:openScreenshots', () => shell.openPath(path.join(app.getPath('pictures'), 'SHIO')));
handle('app:openRecordings', () => { const d = path.join(app.getPath('videos'), 'SHIO'); fs.mkdirSync(d, { recursive: true }); return shell.openPath(d); });

function createWindow() {
  win = new BrowserWindow({
    width: 1000, height: 700, minWidth: 820, minHeight: 560, backgroundColor: '#0f1420',
    title: 'SHIO Android Controller', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.once('did-finish-load', () => { poll(); pollTimer = setInterval(poll, 3000); });
  win.on('closed', () => { win = null; clearInterval(pollTimer); });
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(async () => {
    // Nyalakan server ADB dulu agar polling pertama tidak gagal ("daemon not running").
    try { await runAdb(['start-server'], { timeout: 20000 }); } catch { /* ditangani poll() */ }
    createWindow();
  });
  app.on('before-quit', stopAll);
  app.on('window-all-closed', () => app.quit());
}
