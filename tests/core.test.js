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
console.log(`\n${n} tes lulus.`);
