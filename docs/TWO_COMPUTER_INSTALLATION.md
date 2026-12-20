# Instalasi pengembang dan peneliti di kota berbeda

Target yang dilaporkan pemilik: komputer peneliti Windows, prosesor AMD, GPU NVIDIA,
RAM 8 GB. Model CPU/GPU, VRAM, versi Windows, ruang disk dan dukungan virtualisasi
belum diperiksa. Paket harus sesuai arsitektur host (umumnya linux/amd64 pada AMD
x64 dengan Docker Desktop); periksa manifest, jangan menganggap semua perangkat sama.

## Pembagian instalasi

- Komputer pengembang: kode, pengujian dan data sintetis.
- Komputer peneliti: satu aplikasi dan database untuk penelitian di lokasi peneliti.
- Siswa: browser ke komputer pusat melalui jaringan sekolah yang sama setelah
  konfigurasi LAN/HTTPS selesai. Tidak perlu terhubung ke komputer pengembang.
- Pembaruan dikirim sebagai image/version bundle; data penelitian tidak ikut diganti.
- Tidak ada sinkronisasi database dua arah. Remote support terpisah dan opsional.

## Status paket saat ini

**PREVIEW_ONLY, belum instalasi RESEARCH operasional.** Bootstrap yang tersedia
menggunakan DEVELOPMENT dan port loopback. Ini sengaja mencerminkan keterbatasan
runtime saat ini: evaluator dan alur non-fixture serta lifecycle aktivasi masih
belum selesai. Paket ini bukan bukti aplikasi siap mengambil data penelitian.
Jangan mengubah APP_MODE sendiri: guard backend dan penanda DB harus konsisten.

## Persiapan Windows

1. Periksa versi Windows, virtualisasi, dukungan WSL 2 dan Docker Desktop bersama
   pengelola komputer. Pasang Docker Desktop untuk Linux containers dan Node.js 22.
   Jangan memasang ulang jika sudah tersedia dan sesuai.
2. Di PowerShell, jalankan `docker version`, `docker compose version`, `node --version`
   dan `nvidia-smi`. Catat model GPU, VRAM dan driver; keberadaan logo NVIDIA saja
   tidak membuktikan inferensi menggunakan GPU.
3. Sediakan ruang disk untuk image, model, bahan, database dan backup. Matikan sleep
   selama sesi, gunakan daya listrik, dan hindari build aplikasi pada komputer ini.
4. RAM 8 GB perlu uji nyata bersama Windows/WSL, PostgreSQL, aplikasi dan Ollama.
   Jangan menetapkan kapasitas 35–40 siswa dari spesifikasi atau hasil build saja.
5. Internet mungkin dibutuhkan saat pemasangan image/model dan penggunaan PhET.
   Video lokal tidak membuat seluruh pembelajaran otomatis offline.

## Membuat paket di komputer pengembang

Bangun image versi yang sudah diuji dengan tag unik, lalu gunakan:

```sh
node scripts/prepare-local-installation.mjs flubot:<versi> /lokasi/paket-baru --export-image
```

Direktori tujuan harus baru. Tanpa `--export-image`, keluaran hanya perangkat
konfigurasi dan manifest, bukan paket siap dipindahkan. Perintah tidak melakukan
deploy atau menyalin kredensial, database, akun, kunci instrumen, bahan privat,
atau volume model. Image aplikasi sendiri harus dibangun dengan Dockerfile dan
.dockerignore yang ditinjau; inventaris sumber di manifest bukan pembuktian bahwa
image berasal dari commit tertentu. Image ID dan platform dicatat secara eksplisit.

Image database/Ollama dan bobot model tidak termasuk application-image.tar.
Siapkan lewat jaringan atau ekspor terpisah bila tujuan tanpa internet. Jangan
mengirim volume database pengembangan sebagai database penelitian.

Kirim folder paket melalui media penyimpanan/transfer privat. Bahan materi, video
serta instrumen privat dipindahkan terpisah sesuai kebutuhan impor. Jangan masukkan
kunci tes ke direktori web publik. File `.env.researcher` dibuat di komputer tujuan,
bukan disalin dari komputer pengembang.

## Menjalankan pratinjau di Windows

Ekstrak paket ke folder lokal privat, misalnya `C:\FluBot\preview-v1`, lalu PowerShell:

```powershell
cd C:\FluBot\preview-v1
node .\manage.mjs load
node .\manage.mjs init
node .\manage.mjs check
node .\manage.mjs start
node .\manage.mjs status
```

`init` membuat secret acak dan menolak menimpa konfigurasi yang sudah ada.
`load` membutuhkan application-image.tar. Image database/Ollama harus tersedia
atau dapat diunduh. Buka `http://localhost:3118` pada komputer itu. Akun/run/model
belum diprovision oleh installer: tampilan login bukan berarti penelitian aktif.
Nama project `flubot-researcher-preview` memisahkan volume dari `flubot-local`.
Jangan menjalankan dua pratinjau dengan nama project ini pada host sama.

Untuk berhenti tanpa menghapus data:

```powershell
node .\manage.mjs stop
```

**Jangan menjalankan `docker compose down -v` atau menghapus volume.** Jangan membuka
port PostgreSQL/Ollama ke jaringan siswa. Pratinjau belum dapat diakses siswa lewat
LAN karena port sengaja terikat ke loopback.

## Menjadi instalasi penelitian operasional

Pekerjaan aplikasi: integrasi form/rubrik, evaluator bahasa dan antrean, tahap
MSC/LK/SC, kontrol guru, lifecycle database/run RESEARCH dan pencegahan fixture.
Persetujuan lisan pembimbing sudah diterima; tidak meminta dokumen validasi baru.

Pekerjaan lokasi: pilih alamat LAN tetap dan nama host, siapkan HTTPS yang dipercaya
perangkat siswa, firewall akses aplikasi saja, dan cek Wi-Fi sekolah tidak mengisolasi
perangkat. Siapkan konfigurasi NVIDIA/Ollama setelah model GPU/VRAM diketahui;
paket pratinjau ini belum mengonfigurasi GPU.

Verifikasi pada mesin tujuan: login → PRE → pembelajaran lengkap → POST; logout/reload,
restart, backup/restore ke DB terpisah; beban realistis 35 dan target 40 dengan
p50/p95, error, timeout dan antrean. Ukur web/DB terpisah dari Ollama. Hasil hardware
pengembang tidak otomatis berlaku di Windows peneliti.

## Backup dan pembaruan penelitian

Sebelum pengumpulan data, implementasikan dan uji backup otomatis harian dan ekspor
per pertemuan. Backup mencakup database, bahan privat yang terikat, konfigurasi
rahasia yang dilindungi, dan manifest model/aplikasi. Simpan salinan terpisah di
perangkat lain; uji restore ke database dan storage baru, bukan menimpa data aktif.

Pembaruan dilakukan di luar sesi: hentikan penerimaan data, buat backup konsisten,
verifikasi restore, simpan image dan konfigurasi lama, muat image baru, jalankan
migrasi yang telah diuji, lakukan smoke test, lalu buka sesi kembali. Mengembalikan
image lama saja belum tentu membalik perubahan skema. Prosedur rollback harus
memasangkan versi aplikasi, skema dan backup yang sesuai; jangan menimpa data yang
terkumpul setelah backup tanpa keputusan pemilik data.

Otomasi backup, upgrade/rollback dan LAN/HTTPS belum disediakan oleh helper
pratinjau ini. Helper hanya mendukung init, check, load, start, stop dan status.

## Bukti verifikasi perangkat instalasi

Dua tes perangkat instalasi, syntax check dan lint terarah lulus. Pembuatan paket,
init dan check diuji dengan Docker lokal; konfigurasi Compose dan image ID cocok.
Tidak ada layanan baru dijalankan, image diekspor, atau data penelitian dipindahkan.
Belum diuji langsung pada Windows peneliti. Bukti pada repositori pengembang:
`docs/evidence/local-installation/verification.json`.
