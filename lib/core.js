'use strict';
// Logika murni (tanpa Electron) supaya bisa diuji otomatis.

const KEYCODES = { home: 3, back: 4, recents: 187, power: 26, volup: 24, voldown: 25, menu: 82, enter: 66, wake: 224 };

const DEFAULT_SETTINGS = {
  maxSize: 1024, bitrate: 8, maxFps: 60,
  turnScreenOff: false, stayAwake: true, alwaysOnTop: false,
  control: true, showTouches: false, audio: true, fullscreen: false,
  codec: 'h264', orientation: 'auto', record: false, showSerial: false, aliases: {},
  windowTitle: '', screenshotAction: 'file', borderless: false, intlKeyboard: false, hideSoftKeyboard: false,
  gamepad: false, powerOffOnClose: false
};

function parseDevices(output) {
  const devices = [];
  for (const raw of String(output || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('List of devices') || line.startsWith('*')) continue;
    const m = line.match(/^(\S+)\s+(device|unauthorized|offline|recovery|sideload|bootloader|no permissions)\b(.*)$/);
    if (!m) continue;
    const model = (m[3].match(/model:(\S+)/) || [])[1];
    devices.push({
      serial: m[1],
      state: m[2],
      model: model ? model.replace(/_/g, ' ') : 'Perangkat Android',
      transport: m[1].includes(':') ? 'wifi' : 'usb'
    });
  }
  return devices;
}

function clampInt(v, min, max, def) {
  const n = Number.parseInt(v, 10);
  if (Number.isNaN(n)) return def;
  return Math.min(max, Math.max(min, n));
}

function normalizeSettings(input) {
  const s = Object.assign({}, DEFAULT_SETTINGS, input || {});
  return {
    maxSize: clampInt(s.maxSize, 0, 4096, DEFAULT_SETTINGS.maxSize),
    bitrate: clampInt(s.bitrate, 1, 64, DEFAULT_SETTINGS.bitrate),
    maxFps: clampInt(s.maxFps, 10, 120, DEFAULT_SETTINGS.maxFps),
    turnScreenOff: !!s.turnScreenOff, stayAwake: !!s.stayAwake, alwaysOnTop: !!s.alwaysOnTop,
    control: !!s.control, showTouches: !!s.showTouches, audio: !!s.audio, fullscreen: !!s.fullscreen,
    codec: ['h264', 'h265'].includes(s.codec) ? s.codec : DEFAULT_SETTINGS.codec,
    orientation: ['auto', '0', '90', '180', '270'].includes(String(s.orientation)) ? String(s.orientation) : 'auto',
    record: !!s.record, showSerial: !!s.showSerial,
    aliases: normalizeAliases(s.aliases),
    windowTitle: String(s.windowTitle || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 60),
    screenshotAction: ['file', 'clipboard', 'both'].includes(s.screenshotAction) ? s.screenshotAction : 'file',
    borderless: !!s.borderless,
    hideSoftKeyboard: !!s.hideSoftKeyboard,
    intlKeyboard: !!s.intlKeyboard && !s.hideSoftKeyboard, // --prefer-text hanya untuk mode keyboard sdk
    gamepad: !!s.gamepad, powerOffOnClose: !!s.powerOffOnClose
  };
}

// Nama kustom perangkat: { serial: nama }. Kunci harus serial valid, nama maks 40 karakter.
function normalizeAliases(input) {
  const out = {};
  if (!input || typeof input !== 'object') return out;
  for (const [k, v] of Object.entries(input)) {
    const name = String(v == null ? '' : v).trim().slice(0, 40);
    if (isValidSerialOrAddress(k) && name) out[k] = name;
  }
  return out;
}

// Ambil alamat IPv4 dari keluaran `ip -f inet addr show wlan0`.
function parseWlanIp(output) {
  const m = String(output || '').match(/inet (\d{1,3}(?:\.\d{1,3}){3})/);
  return m ? m[1] : null;
}

function safeFileName(v) { return String(v).replace(/[^A-Za-z0-9._-]/g, '_'); }

function buildScrcpyArgs(serial, settings, recordPath) {
  const s = normalizeSettings(settings);
  const a = ['-s', serial, '--window-title', s.windowTitle || ('SHIO - ' + (s.aliases[serial] || serial))];
  if (s.maxSize > 0) a.push('--max-size', String(s.maxSize));
  a.push('--video-bit-rate', s.bitrate + 'M', '--max-fps', String(s.maxFps));
  if (s.turnScreenOff) a.push('--turn-screen-off');
  if (s.stayAwake) a.push('--stay-awake');
  if (s.alwaysOnTop) a.push('--always-on-top');
  if (!s.control) a.push('--no-control');
  if (s.showTouches) a.push('--show-touches');
  if (!s.audio) a.push('--no-audio');
  if (s.fullscreen) a.push('--fullscreen');
  if (s.codec === 'h265') a.push('--video-codec', 'h265');
  if (s.orientation !== 'auto') a.push('--orientation', s.orientation);
  if (s.borderless) a.push('--window-borderless');
  if (s.hideSoftKeyboard) a.push('--keyboard=uhid');
  else if (s.intlKeyboard) a.push('--prefer-text');
  if (s.gamepad) a.push('--gamepad=uhid');
  if (s.powerOffOnClose) a.push('--power-off-on-close');
  if (recordPath) a.push('--record', recordPath);
  return a;
}

// Teks untuk `adb shell input text`: spasi -> %s, karakter khusus shell di-escape.
function escapeInputText(text) {
  return String(text).replace(/ /g, '%s').replace(/([\\'"`&|;<>()$*?!#~{}\[\]^])/g, '\\$1');
}

function isValidSerialOrAddress(v) {
  return /^[A-Za-z0-9._:\-]{3,64}$/.test(String(v || ''));
}

function friendlyError(err) {
  const msg = String((err && (err.stderr || err.message)) || err || '');
  if (/ENOENT/.test(msg)) return 'Program adb/scrcpy tidak ditemukan. Instal ulang aplikasi atau pastikan folder "bin" lengkap.';
  if (/unauthorized/i.test(msg)) return 'HP belum memberi izin. Lihat layar HP dan tekan "Izinkan" pada dialog USB debugging.';
  if (/offline/i.test(msg)) return 'HP berstatus offline. Cabut dan colok ulang kabel USB, lalu coba lagi.';
  if (/no devices|device not found|not found/i.test(msg)) return 'Perangkat tidak ditemukan. Pastikan kabel terpasang dan USB debugging aktif.';
  if (/more than one/i.test(msg)) return 'Ada lebih dari satu perangkat. Pilih salah satu perangkat dulu.';
  if (/timed out|ETIMEDOUT|SIGTERM/i.test(msg)) return 'Perintah melewati batas waktu. Coba lagi atau colok ulang kabel.';
  if (/INSTALL_FAILED/i.test(msg)) return 'Instalasi APK gagal: ' + ((msg.match(/INSTALL_FAILED\w+/) || [''])[0]);
  if (/cannot connect|failed to connect|10061/i.test(msg)) return 'Gagal terhubung lewat Wi-Fi. Periksa alamat IP:port dan pastikan satu jaringan.';
  return msg.trim().split(/\r?\n/).slice(-3).join(' ').slice(0, 300) || 'Terjadi kesalahan yang tidak diketahui.';
}

module.exports = { KEYCODES, DEFAULT_SETTINGS, parseDevices, normalizeSettings, normalizeAliases, parseWlanIp, safeFileName, buildScrcpyArgs, escapeInputText, isValidSerialOrAddress, friendlyError };
