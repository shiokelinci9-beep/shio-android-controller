'use strict';
const assert = require('assert');
const c = require('../lib/core');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('  ✓ ' + name); };

t('parseDevices: USB siap + model', () => {
  const out = 'List of devices attached\nR58M123ABC          device usb:1-1 product:a52q model:SM_A525F device:a52q transport_id:1\n\n';
  const d = c.parseDevices(out);
  assert.strictEqual(d.length, 1); assert.strictEqual(d[0].serial, 'R58M123ABC');
  assert.strictEqual(d[0].state, 'device'); assert.strictEqual(d[0].model, 'SM A525F'); assert.strictEqual(d[0].transport, 'usb');
});
t('parseDevices: unauthorized, offline, wifi, abaikan daemon', () => {
  const out = '* daemon not running; starting now at tcp:5037\n* daemon started successfully\nList of devices attached\nAAA111 unauthorized usb:1-2\nBBB222 offline\n192.168.1.5:5555 device model:Pixel_7\r\n';
  const d = c.parseDevices(out);
  assert.deepStrictEqual(d.map((x) => x.state), ['unauthorized', 'offline', 'device']);
  assert.strictEqual(d[2].transport, 'wifi');
});
t('parseDevices: kosong', () => assert.deepStrictEqual(c.parseDevices('List of devices attached\n\n'), []));
t('normalizeSettings: batas nilai', () => {
  const s = c.normalizeSettings({ maxSize: 99999, bitrate: -5, maxFps: 'abc', control: 0 });
  assert.strictEqual(s.maxSize, 4096); assert.strictEqual(s.bitrate, 1); assert.strictEqual(s.maxFps, 60); assert.strictEqual(s.control, false);
});
t('buildScrcpyArgs: default', () => {
  const a = c.buildScrcpyArgs('ABC123', {});
  assert.ok(a.includes('-s') && a.includes('ABC123') && a.includes('--stay-awake'));
  assert.ok(!a.includes('--no-control') && !a.includes('--turn-screen-off'));
  assert.strictEqual(a[a.indexOf('--video-bit-rate') + 1], '8M');
});
t('buildScrcpyArgs: opsi aktif', () => {
  const a = c.buildScrcpyArgs('X1', { control: false, audio: false, turnScreenOff: true, alwaysOnTop: true, maxSize: 0 });
  ['--no-control', '--no-audio', '--turn-screen-off', '--always-on-top'].forEach((f) => assert.ok(a.includes(f), f));
  assert.ok(!a.includes('--max-size'));
});
t('escapeInputText', () => {
  assert.strictEqual(c.escapeInputText('halo dunia'), 'halo%sdunia');
  assert.strictEqual(c.escapeInputText('a&b;c'), 'a\\&b\\;c');
});
t('isValidSerialOrAddress menolak injeksi', () => {
  assert.ok(c.isValidSerialOrAddress('192.168.1.5:5555')); assert.ok(c.isValidSerialOrAddress('R58M123ABC'));
  assert.ok(!c.isValidSerialOrAddress('x; rm -rf /')); assert.ok(!c.isValidSerialOrAddress('')); assert.ok(!c.isValidSerialOrAddress(null));
});
t('friendlyError', () => {
  assert.match(c.friendlyError({ message: 'spawn adb ENOENT' }), /tidak ditemukan/);
  assert.match(c.friendlyError('error: device unauthorized.'), /Izinkan/);
  assert.match(c.friendlyError('error: no devices/emulators found'), /tidak ditemukan/);
});
t('KEYCODES lengkap', () => ['home', 'back', 'recents', 'power', 'volup', 'voldown'].forEach((k) => assert.ok(c.KEYCODES[k])));
t('settings baru: codec, orientasi, rekam', () => {
  const d = c.normalizeSettings({});
  assert.strictEqual(d.codec, 'h264'); assert.strictEqual(d.orientation, 'auto'); assert.strictEqual(d.record, false);
  const x = c.normalizeSettings({ codec: 'vp9', orientation: '45' });
  assert.strictEqual(x.codec, 'h264'); assert.strictEqual(x.orientation, 'auto');
});
t('buildScrcpyArgs: h265, orientasi, rekam', () => {
  const a = c.buildScrcpyArgs('X1', { codec: 'h265', orientation: '90' }, 'C:\\v\\a.mp4');
  assert.strictEqual(a[a.indexOf('--video-codec') + 1], 'h265');
  assert.strictEqual(a[a.indexOf('--orientation') + 1], '90');
  assert.strictEqual(a[a.indexOf('--record') + 1], 'C:\\v\\a.mp4');
  const b = c.buildScrcpyArgs('X1', {});
  assert.ok(!b.includes('--record') && !b.includes('--orientation') && !b.includes('--video-codec'));
});
t('aliases: bersihkan kunci/nama tidak valid', () => {
  const a = c.normalizeAliases({ 'ABC123': '  HP Kantor ', 'x; rm': 'jahat', 'DEF456': '', 'GHI789': 'a'.repeat(90) });
  assert.deepStrictEqual(Object.keys(a), ['ABC123', 'GHI789']);
  assert.strictEqual(a.ABC123, 'HP Kantor'); assert.strictEqual(a.GHI789.length, 40);
});
t('parseWlanIp', () => {
  assert.strictEqual(c.parseWlanIp('27: wlan0: <UP>\n    inet 192.168.1.23/24 brd 192.168.1.255 scope global wlan0'), '192.168.1.23');
  assert.strictEqual(c.parseWlanIp('Device "wlan0" does not exist.'), null);
});
t('safeFileName', () => assert.strictEqual(c.safeFileName('192.168.1.5:5555'), '192.168.1.5_5555'));
t('opsi gaming & keyboard', () => {
  const a = c.buildScrcpyArgs('X1', { gamepad: true, borderless: true, powerOffOnClose: true, intlKeyboard: true, windowTitle: 'Game HP' });
  ['--gamepad=uhid', '--window-borderless', '--power-off-on-close', '--prefer-text'].forEach((f) => assert.ok(a.includes(f), f));
  assert.strictEqual(a[a.indexOf('--window-title') + 1], 'Game HP');
  const b = c.buildScrcpyArgs('X1', { hideSoftKeyboard: true, intlKeyboard: true });
  assert.ok(b.includes('--keyboard=uhid') && !b.includes('--prefer-text'));
});
t('judul jendela: alias dipakai, kontrol dibersihkan', () => {
  const a = c.buildScrcpyArgs('ABC123', { aliases: { ABC123: 'POCO Ku' } });
  assert.strictEqual(a[a.indexOf('--window-title') + 1], 'SHIO - POCO Ku');
  assert.strictEqual(c.normalizeSettings({ windowTitle: 'a\nb' }).windowTitle, 'ab');
  assert.strictEqual(c.normalizeSettings({ screenshotAction: 'x' }).screenshotAction, 'file');
});
console.log(`\n${n} tes lulus.`);
