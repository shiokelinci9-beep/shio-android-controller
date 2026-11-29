'use strict';
const $ = (id) => document.getElementById(id);
let devices = [];
let selected = null;
let settings = {};
let adbError = false;
const running = new Set();
let toastTimer = null;

function logLine(t) { const b = $('logBox'); b.textContent += t + '\n'; b.scrollTop = b.scrollHeight; }
function banner(msg) { const b = $('banner'); if (msg) { b.textContent = msg; b.classList.remove('hidden'); } else b.classList.add('hidden'); }
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('hidden'), 2500);
}
async function call(p) { const r = await p; if (!r.ok) banner(r.error); else banner(null); return r; }

function showTab(name) {
  document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x.dataset.tab === name));
  document.querySelectorAll('.panel').forEach((p) => p.classList.toggle('active', p.id === 'tab-' + name));
}
document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => showTab(t.dataset.tab)));

const aliasOf = (d) => (settings.aliases && settings.aliases[d.serial]) || d.model;
function selectedDevice() { return devices.find((d) => d.serial === selected && d.state === 'device'); }

function updateStatus() {
  const ready = devices.filter((d) => d.state === 'device').length;
  $('led').className = 'led' + (adbError ? ' err' : ready ? ' on' : '');
  $('statusText').textContent = adbError ? 'ADB bermasalah' : ready ? `${ready} perangkat siap` : devices.length ? 'Menunggu izin di HP' : 'Belum ada perangkat';
}

function renderQuick() {
  $('qRec').classList.toggle('on', !!settings.record);
  $('qAudio').classList.toggle('on', settings.audio !== false);
}

function render() {
  const list = $('deviceList');
  list.textContent = '';
  $('emptyHint').classList.toggle('hidden', devices.length > 0);
  if (selected && !devices.some((d) => d.serial === selected)) selected = null;
  if (!selected) { const f = devices.find((d) => d.state === 'device'); if (f) selected = f.serial; }
  for (const d of devices) {
    const el = document.createElement('div');
    el.className = 'dev' + (d.serial === selected ? ' sel' : '');
    el.addEventListener('click', () => { selected = d.serial; render(); });
    const top = document.createElement('div'); top.className = 'top';
    const name = document.createElement('span'); name.className = 'name';
    const label = aliasOf(d);
    name.textContent = label + (d.transport === 'wifi' ? ' (Wi-Fi)' : ' (USB)');
    const ren = document.createElement('button'); ren.className = 'ghost mini'; ren.textContent = '✎'; ren.title = 'Ubah nama';
    ren.addEventListener('click', (e) => {
      e.stopPropagation();
      const inp = document.createElement('input'); inp.value = label; inp.maxLength = 40;
      name.textContent = ''; name.append(inp); inp.focus(); inp.select();
      let done = false;
      const save = async () => {
        if (done) return; done = true;
        const a = Object.assign({}, settings.aliases || {}); const v = inp.value.trim();
        if (v) a[d.serial] = v; else delete a[d.serial];
        const r = await call(window.shio.saveSettings({ aliases: a })); if (r.ok) settings = r.data; render();
      };
      inp.addEventListener('keydown', (k) => { if (k.key === 'Enter') save(); if (k.key === 'Escape') { done = true; render(); } });
      inp.addEventListener('blur', save);
      inp.addEventListener('click', (k) => k.stopPropagation());
    });
    name.append(ren);
    const badge = document.createElement('span'); badge.className = 'badge ' + d.state;
    badge.textContent = d.state === 'device' ? 'Siap' : d.state === 'unauthorized' ? 'Belum diizinkan' : d.state;
    top.append(name, badge);
    const ser = document.createElement('div'); ser.className = 'ser'; ser.textContent = d.serial;
    if (!settings.showSerial) ser.classList.add('hidden');
    const act = document.createElement('div'); act.className = 'act';
    const isRun = running.has(d.serial);
    const b = document.createElement('button');
    b.className = isRun ? 'danger' : 'primary';
    b.textContent = isRun ? '■ Disconnect' : '▶ Mulai Mirroring';
    b.disabled = d.state !== 'device';
    b.addEventListener('click', async (e) => {
      e.stopPropagation();
      await call(isRun ? window.shio.stopMirror(d.serial) : window.shio.startMirror(d.serial));
    });
    act.append(b);
    if (d.transport === 'usb' && d.state === 'device') {
      const g = document.createElement('button'); g.className = 'ghost'; g.textContent = '📶 Go Wireless';
      g.addEventListener('click', async (e) => {
        e.stopPropagation(); g.disabled = true; g.textContent = 'Menghubungkan…';
        const r = await call(window.shio.goWireless(d.serial)); if (r.ok) { logLine('Nirkabel: ' + r.data); toast('Nirkabel aktif: ' + r.data); }
        g.disabled = false; g.textContent = '📶 Go Wireless';
      });
      act.append(g);
    }
    if (d.transport === 'wifi') {
      const w = document.createElement('button'); w.className = 'ghost'; w.textContent = 'Putuskan Wi-Fi';
      w.addEventListener('click', async (e) => { e.stopPropagation(); await call(window.shio.wifiDisconnect(d.serial)); });
      act.append(w);
    }
    el.append(top, ser, act);
    list.append(el);
  }
  const sd = selectedDevice();
  $('selLabel').textContent = sd ? '— ' + aliasOf(sd) : '— pilih perangkat';
  document.querySelectorAll('[data-key],#sendText,#qShot,#btnApk').forEach((x) => { x.disabled = !sd; });
  updateStatus(); renderQuick();
}

document.querySelectorAll('[data-key]').forEach((b) => b.addEventListener('click', () => {
  const sd = selectedDevice(); if (sd) call(window.shio.key(sd.serial, b.dataset.key));
}));
$('sendText').addEventListener('click', async () => {
  const sd = selectedDevice(); const v = $('textInput').value; if (!sd || !v) return;
  const r = await call(window.shio.text(sd.serial, v)); if (r.ok) $('textInput').value = '';
});
$('textInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('sendText').click(); });
$('qShot').addEventListener('click', async () => {
  const sd = selectedDevice(); if (!sd) return;
  const r = await call(window.shio.screenshot(sd.serial));
  if (r.ok) toast(r.data.clipboard && r.data.file ? 'Screenshot disimpan & disalin' : r.data.clipboard ? 'Screenshot disalin ke clipboard' : 'Screenshot disimpan');
});
$('btnApk').addEventListener('click', () => { const sd = selectedDevice(); if (sd) call(window.shio.installApk(sd.serial)); });
$('btnShots').addEventListener('click', () => window.shio.openScreenshots());
$('btnRecs').addEventListener('click', () => window.shio.openRecordings());
$('wifiConnect').addEventListener('click', async () => {
  const a = $('wifiAddr').value.trim(); if (!a) return;
  const r = await call(window.shio.wifiConnect(a)); if (r.ok) logLine(r.data);
});
$('btnCast').addEventListener('click', async () => { const r = await call(window.shio.openCast()); if (r.ok) toast('Aktifkan "Memproyeksikan ke PC ini", lalu Cast dari HP'); });
$('qSet').addEventListener('click', () => showTab('settings'));
async function quickToggle(key, label) {
  const on = key === 'audio' ? settings.audio === false : !settings[key];
  const r = await call(window.shio.saveSettings({ [key]: on }));
  if (r.ok) { fillSettings(r.data); toast(`${label} ${on ? 'aktif' : 'nonaktif'} (berlaku di mirroring berikutnya)`); }
}
$('qRec').addEventListener('click', () => quickToggle('record', 'Rekam layar'));
$('qAudio').addEventListener('click', () => quickToggle('audio', 'Audio'));

const SETTING_KEYS = ['windowTitle', 'screenshotAction', 'alwaysOnTop', 'borderless', 'fullscreen', 'showSerial',
  'maxSize', 'bitrate', 'maxFps', 'codec', 'orientation',
  'control', 'audio', 'record', 'turnScreenOff', 'powerOffOnClose', 'stayAwake', 'showTouches',
  'intlKeyboard', 'hideSoftKeyboard', 'gamepad'];
function setField(k, v) { const el = $('s_' + k); if (!el) return; if (el.type === 'checkbox') el.checked = !!v; else el.value = v == null ? '' : v; }
function fillSettings(s) { settings = s; for (const k of SETTING_KEYS) setField(k, s[k]); render(); }
function readForm() {
  const s = {};
  for (const k of SETTING_KEYS) {
    const el = $('s_' + k);
    s[k] = el.type === 'checkbox' ? el.checked : (el.type === 'number' ? Number(el.value) : el.value);
  }
  return s;
}
$('saveSettings').addEventListener('click', async () => {
  const r = await call(window.shio.saveSettings(readForm()));
  if (r.ok) { fillSettings(r.data); $('saveMsg').textContent = 'Tersimpan ✓'; setTimeout(() => { $('saveMsg').textContent = ''; }, 2500); }
});
$('resetSettings').addEventListener('click', async () => {
  const r = await window.shio.getDefaults();
  if (r.ok) { for (const k of SETTING_KEYS) setField(k, r.data[k]); $('saveMsg').textContent = 'Default dimuat — tekan Simpan'; }
});
const PRESETS = { eco: { maxSize: 800, bitrate: 4, maxFps: 30 }, balanced: { maxSize: 1024, bitrate: 8, maxFps: 60 }, gaming: { maxSize: 1920, bitrate: 16, maxFps: 90 } };
document.querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', () => {
  const p = PRESETS[b.dataset.preset]; for (const k of Object.keys(p)) setField(k, p[k]);
  $('saveMsg').textContent = 'Preset dimuat — tekan Simpan';
}));
// keyboard internasional dan sembunyikan keyboard HP tidak bisa aktif bersamaan
$('s_hideSoftKeyboard').addEventListener('change', (e) => { if (e.target.checked) $('s_intlKeyboard').checked = false; });
$('s_intlKeyboard').addEventListener('change', (e) => { if (e.target.checked) $('s_hideSoftKeyboard').checked = false; });

window.shio.onDevices((d) => { devices = d; adbError = false; render(); banner(null); });
window.shio.onDevicesError((m) => { adbError = true; updateStatus(); banner(m); });
window.shio.onMirror((e) => { if (e.running) running.add(e.serial); else running.delete(e.serial); if (e.error) banner('Mirroring berhenti: ' + e.error); render(); });
window.shio.onLog(logLine);

(async () => {
  render();
  const s = await window.shio.getSettings(); if (s.ok) fillSettings(s.data);
  const l = await window.shio.listDevices(); if (l.ok) { devices = l.data; render(); }
  const i = await window.shio.info();
  if (i.ok) { $('infoBox').textContent = `Aplikasi : v${i.data.version}\nADB      : ${i.data.adb}\nscrcpy   : ${i.data.scrcpy}\nFolder bin: ${i.data.binDir}`; $('verTag').textContent = 'v' + i.data.version; }
})();
