'use strict';
const $ = (id) => document.getElementById(id);
let devices = [];
let selected = null;
const running = new Set();

function logLine(t) { const b = $('logBox'); b.textContent += t + '\n'; b.scrollTop = b.scrollHeight; }
function banner(msg) { const b = $('banner'); if (msg) { b.textContent = msg; b.classList.remove('hidden'); } else b.classList.add('hidden'); }
async function call(p) { const r = await p; if (!r.ok) { banner(r.error); } else banner(null); return r; }

document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => {
  document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x === t));
  document.querySelectorAll('.panel').forEach((p) => p.classList.toggle('active', p.id === 'tab-' + t.dataset.tab));
}));

function selectedDevice() { return devices.find((d) => d.serial === selected && d.state === 'device'); }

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
    const name = document.createElement('span'); name.className = 'name'; name.textContent = d.model + (d.transport === 'wifi' ? ' (Wi-Fi)' : ' (USB)');
    const badge = document.createElement('span'); badge.className = 'badge ' + d.state;
    badge.textContent = d.state === 'device' ? 'Siap' : d.state === 'unauthorized' ? 'Belum diizinkan' : d.state;
    top.append(name, badge);
    const ser = document.createElement('div'); ser.className = 'ser'; ser.textContent = d.serial;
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
    if (d.transport === 'wifi') {
      const w = document.createElement('button'); w.className = 'ghost'; w.textContent = 'Putuskan Wi-Fi';
      w.addEventListener('click', async (e) => { e.stopPropagation(); await call(window.shio.wifiDisconnect(d.serial)); });
      act.append(w);
    }
    el.append(top, ser, act);
    list.append(el);
  }
  const sd = selectedDevice();
  $('selLabel').textContent = sd ? '— ' + sd.model : '— pilih perangkat';
  document.querySelectorAll('[data-key],#sendText,#btnShot,#btnApk').forEach((x) => { x.disabled = !sd; });
}

document.querySelectorAll('[data-key]').forEach((b) => b.addEventListener('click', () => {
  const sd = selectedDevice(); if (sd) call(window.shio.key(sd.serial, b.dataset.key));
}));
$('sendText').addEventListener('click', async () => {
  const sd = selectedDevice(); const v = $('textInput').value; if (!sd || !v) return;
  const r = await call(window.shio.text(sd.serial, v)); if (r.ok) $('textInput').value = '';
});
$('textInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('sendText').click(); });
$('btnShot').addEventListener('click', () => { const sd = selectedDevice(); if (sd) call(window.shio.screenshot(sd.serial)); });
$('btnApk').addEventListener('click', () => { const sd = selectedDevice(); if (sd) call(window.shio.installApk(sd.serial)); });
$('btnShots').addEventListener('click', () => window.shio.openScreenshots());
$('wifiConnect').addEventListener('click', async () => {
  const a = $('wifiAddr').value.trim(); if (!a) return;
  const r = await call(window.shio.wifiConnect(a)); if (r.ok) logLine(r.data);
});

const SETTING_KEYS = ['maxSize', 'bitrate', 'maxFps', 'control', 'audio', 'stayAwake', 'turnScreenOff', 'alwaysOnTop', 'showTouches', 'fullscreen'];
function fillSettings(s) {
  for (const k of SETTING_KEYS) { const el = $('s_' + k); if (el.type === 'checkbox') el.checked = !!s[k]; else el.value = s[k]; }
}
$('saveSettings').addEventListener('click', async () => {
  const s = {};
  for (const k of SETTING_KEYS) { const el = $('s_' + k); s[k] = el.type === 'checkbox' ? el.checked : Number(el.value); }
  const r = await call(window.shio.saveSettings(s));
  if (r.ok) { fillSettings(r.data); $('saveMsg').textContent = 'Tersimpan ✓'; setTimeout(() => { $('saveMsg').textContent = ''; }, 2500); }
});

window.shio.onDevices((d) => { devices = d; render(); banner(null); });
window.shio.onDevicesError((m) => banner(m));
window.shio.onMirror((e) => { if (e.running) running.add(e.serial); else running.delete(e.serial); if (e.error) banner('Mirroring berhenti: ' + e.error); render(); });
window.shio.onLog(logLine);

(async () => {
  render();
  const s = await window.shio.getSettings(); if (s.ok) fillSettings(s.data);
  const l = await window.shio.listDevices(); if (l.ok) { devices = l.data; render(); }
  const i = await window.shio.info();
  if (i.ok) $('infoBox').textContent = `Aplikasi : v${i.data.version}\nADB      : ${i.data.adb}\nscrcpy   : ${i.data.scrcpy}\nFolder bin: ${i.data.binDir}`;
})();
