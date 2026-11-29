# SHIO Android Controller

Aplikasi Windows (x64) untuk melihat dan mengendalikan HP Android dari PC lewat kabel USB.
Dibangun dengan Electron + ADB + scrcpy (Genymobile).

## Fitur
- Deteksi otomatis HP yang terhubung (USB maupun Wi-Fi), tampil status Siap / Belum diizinkan / Offline
- Mirroring layar real-time (resolusi, bitrate, FPS bisa diatur)
- Kontrol mouse & keyboard langsung di jendela layar HP
- Tombol Back, Home, Recent, Power, Volume, Bangunkan, Enter
- Kirim teks ke HP, screenshot (tersimpan di `Pictures\SHIO`), pasang APK
- Hubungkan lewat Wi-Fi (`IP:port`), disconnect aman
- **Go Wireless**: satu klik pindah dari kabel USB ke Wi-Fi
- **Rekam layar** ke video MP4 (`Videos\SHIO`), codec H.264/H.265, pilihan orientasi layar
- Nama kustom perangkat dan opsi tampilkan/sembunyikan nomor seri
- Seret & lepas file ke jendela layar HP (fitur bawaan scrcpy: APK dipasang, file lain dikirim ke Download)
- Tampilan bergaya gaming (sidebar, control deck, toggle neon) dan preset **Hemat / Seimbang / Gaming**
- Setelan ala Vysor: judul jendela, aksi screenshot (file/clipboard), borderless, selalu di atas
- Keyboard internasional, sembunyikan keyboard layar HP, teruskan gamepad
- **Mode Cast**: pintasan ke "Memproyeksikan ke PC ini" Windows untuk menampilkan layar tanpa USB debugging (tanpa kontrol)
- Pesan error berbahasa Indonesia

## Instalasi (pengguna)
1. Buka halaman **Releases** repository ini, unduh `SHIO-Android-Controller-1.1.0-x64.exe`.
2. Jalankan file tersebut, ikuti langkah instalasi.
   - Windows mungkin menampilkan peringatan **SmartScreen** karena installer belum ditandatangani. Klik **More info → Run anyway**.
3. Alternatif tanpa instalasi: unduh file `.zip`, ekstrak, jalankan `SHIO Android Controller.exe`.

## Menghubungkan HP
1. Di HP: **Pengaturan → Tentang ponsel**, ketuk **Nomor build** 7 kali sampai mode pengembang aktif.
2. **Pengaturan → Opsi pengembang → aktifkan "USB debugging"**.
3. Colok HP ke PC dengan kabel USB yang mendukung data (bukan kabel khusus charger).
4. Di HP muncul dialog **"Izinkan USB debugging?"** → centang "Selalu izinkan" → **Izinkan**.
5. Buka SHIO Android Controller. HP muncul di daftar dengan status **Siap**.
6. Klik **▶ Mulai Mirroring**. Jendela layar HP terbuka; klik dan ketik langsung di jendela itu.
7. Klik **■ Disconnect** untuk berhenti.

Beberapa merek (Xiaomi/Redmi/POCO) perlu mengaktifkan juga **"USB debugging (Security settings)"** agar kontrol sentuh berfungsi.

## Lewat Wi-Fi (opsional)
Colok USB sekali, lalu di Command Prompt jalankan `adb tcpip 5555` (atau gunakan "Wireless debugging" Android 11+), lalu isi `IP-HP:5555` di kolom Wi-Fi dan klik **Hubungkan**.

## Pemecahan masalah
| Gejala | Solusi |
|---|---|
| HP tidak muncul | Ganti kabel/port USB, pastikan USB debugging aktif, instal driver USB dari pabrikan HP |
| Status "Belum diizinkan" | Lihat layar HP dan tekan Izinkan |
| Layar hitam / error saat mirroring | Turunkan resolusi (mis. 800) dan bitrate (mis. 4) di Pengaturan |
| Tidak ada suara | Audio butuh Android 11+; matikan opsi audio bila bermasalah |

## Untuk developer (membangun ulang)
GitHub Actions otomatis: unduh scrcpy+adb, tes, build installer & zip, rilis.
- Manual: tab **Actions → Build SHIO Android Controller → Run workflow**.
- Rilis: `git tag v1.0.0 && git push origin v1.0.0`.

Lokal (Windows): salin isi `scrcpy-win64-v3.1` ke folder `bin/`, lalu `npm install`, `npm test`, `npm start` / `npm run dist`.

## Lisensi & kredit
Menggunakan [scrcpy](https://github.com/Genymobile/scrcpy) (Apache-2.0) dan ADB (Android SDK Platform-Tools).
