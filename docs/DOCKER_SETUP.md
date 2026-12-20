# Menjalankan FluBot melalui Docker

Pilihan utama sekarang: **aplikasi dan PostgreSQL sama-sama berjalan di Docker**.
PC tidak perlu memasang Node.js, pnpm, atau PostgreSQL secara terpisah. Developer
menyiapkan folder project; pemilik tesis mengikuti langkah berikut dari folder itu.
Ini instalasi lokal DEVELOPMENT untuk mencoba aplikasi, bukan aktivasi penelitian.

Instruksi native di dokumen lain merupakan alternatif; lewati jika mengikuti panduan
ini. Jangan sekaligus menjalankan `npm run dev` atau `pnpm dev` di host. Untuk
Tahap 7, Ollama berjalan sebagai service Compose. Model embedding perlu diunduh
sekali melalui perintah dalam [MATERIALS.md](MATERIALS.md).

## 1. Pasang dan buka Docker Desktop

Pasang Docker Desktop yang sesuai Windows/macOS dari situs resmi Docker, lalu buka
aplikasinya sampai engine berjalan. Pada Windows, ikuti petunjuk installer untuk WSL 2
bila diminta. Restart komputer bila installer meminta. Internet diperlukan untuk
mengunduh image dan dependency pada build pertama.

Buka terminal di folder project (folder yang berisi `compose.yaml`). Periksa:

```sh
docker --version
docker compose version
```

## 2. Buat konfigurasi sekali saja

Melalui editor/file manager, salin `.env.docker.example` menjadi `.env.docker`.
Jangan menimpa file yang sudah pernah dikonfigurasi. File `.env.local` milik development
native tidak dipakai oleh Docker dan tidak dimasukkan ke image.

Untuk membuat nilai acak tanpa memasang Node di PC, jalankan **dua kali**:

```sh
docker run --rm node:22-bookworm-slim node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Masukkan hasil pertama ke POSTGRES_PASSWORD dan kedua ke AUTH_SECRET:

```dotenv
POSTGRES_PASSWORD=<hasil-pertama>
AUTH_SECRET=<hasil-kedua>
FLUBOT_PORT=3000
```

Ganti seluruh placeholder termasuk `< >`. Gunakan hasil hex tadi agar password aman
dipakai dalam URL database tanpa encoding tambahan. Simpan file secara privat.
DATABASE_URL, APP_MODE dan AUTH_BASE_URL diatur otomatis oleh Compose.

Jangan mengganti POSTGRES_PASSWORD setelah database pertama dibuat: perubahan file
saja tidak mengganti password pada database yang sudah tersimpan. Bila perlu mengganti,
minta developer melakukan rotasi. Jangan menghapus volume untuk mengatasi masalah ini.

## 3. Bangun dan jalankan

```sh
docker compose --env-file .env.docker up -d --build --wait
```

Build pertama dapat memerlukan waktu untuk mengunduh dependency dan mengompilasi Next.
Urutan otomatis: PostgreSQL siap → migrasi berhasil → aplikasi mulai → health diperiksa.
Migrasi gagal akan memblokir startup aplikasi. Tidak ada fixture yang dimuat otomatis.

Periksa status:

```sh
docker compose --env-file .env.docker ps -a
```

`database` dan `app` seharusnya healthy/running; `migrate` selesai dengan exit code 0
adalah normal. Buka:

- Login: `http://localhost:3000/login`
- Pemeriksaan layanan: `http://localhost:3000/api/health` (status `ok`)

Jika port 3000 sudah dipakai, ubah FLUBOT_PORT ke 3001 lalu ulangi perintah up. Buka
`http://localhost:3001/login`. Gunakan `localhost` sesuai origin auth yang disiapkan.

## 4. Siapkan akun percobaan (sekali, oleh developer/pengelola)

Belum ada akun login bawaan. Muat data sintetis berlabel:

```sh
docker compose --env-file .env.docker exec app pnpm db:fixtures
```

Buat file `akun.json` di folder privat **di luar project**, dengan isi berikut dan
password pilihan sendiri sepanjang 12–128 karakter:

```json
{"username":"fixture-student","password":"<password-pilihan-sendiri>","role":"STUDENT"}
```

Untuk Windows PowerShell:

```powershell
Get-Content -Raw "C:\folder-privat\akun.json" | docker compose --env-file .env.docker exec -T app pnpm auth:provision
```

Untuk macOS/Linux:

```sh
docker compose --env-file .env.docker exec -T app pnpm auth:provision < /path/privat/akun.json
```

Login dengan `fixture-student` dan password tersebut. Untuk mencoba peran lain, ulangi
provisioning dengan username `fixture-teacher`, role `TEACHER`, atau username
`fixture-researcher`, role `RESEARCHER`. Akun yang sudah diprovision tidak perlu dibuat
ulang. Hapus file password sementara setelah digunakan. Rincian izin ada di AUTH.md.

## 5. Pemakaian sehari-hari

Buka Docker Desktop dan tunggu engine siap. Dari folder project:

```sh
docker compose --env-file .env.docker up -d --wait
```

Buka `/login` pada alamat di atas. Tidak perlu mengulang langkah konfigurasi, fixture,
atau provisioning. Untuk berhenti tanpa menghapus data:

```sh
docker compose --env-file .env.docker stop
```

Data disimpan di named volume Docker. Jangan memakai `down -v`, menghapus volume di
Docker Desktop, atau reset data Docker: tindakan itu dapat menghapus database. Volume
persisten bukan pengganti backup; backup/restore penelitian belum divalidasi.

## 6. Memperbarui aplikasi

Setelah developer menyediakan perubahan kode, hentikan aplikasi lalu build ulang:

```sh
docker compose --env-file .env.docker stop
docker compose --env-file .env.docker up -d --build --wait
```
atau pakai step satu-satu:
```sh
docker compose --env-file .env.docker build app
docker compose --env-file .env.docker up -d --wait app
```

Perintah `up ... app` juga menyalakan Ollama, worker dialog, dan worker penilaian melalui dependensi Compose. Jangan gunakan `--no-deps` untuk startup normal: halaman web dapat sehat sementara pesan tidak diproses. Jika chat mengantre terus, periksa `docker compose --env-file .env.docker ps -a`; Ollama dan kedua worker harus hidup.

Database tetap memakai volume yang sama; migrasi berledger tidak mengulang SQL yang
sudah diterapkan. Jangan mengganti nama project Compose atau folder konfigurasi secara
acak karena dapat mengarahkan ke volume berbeda.

## Jika gagal

```sh
docker compose --env-file .env.docker logs --tail=80 app migrate
```

- Docker daemon tidak tersedia: buka Docker Desktop terlebih dahulu.
- Variable wajib kosong: isi `.env.docker`, bukan `.env.local`.
- Build unduhan gagal: periksa internet lalu ulangi build.
- Health gagal: periksa log migrasi dan database; jangan menghapus volume.
- Login gagal: pastikan provisioning berhasil dan alamat browser menggunakan localhost
  serta port FLUBOT_PORT. Registrasi publik memang belum tersedia.

Jangan membagikan `.env.docker` atau output `docker compose config` tanpa `--quiet`,
karena konfigurasi lengkap berisi credential.

## Catatan teknis dan batas

Compose memaksa APP_MODE=DEVELOPMENT, hanya menerbitkan port aplikasi pada loopback dan
membiarkan port PostgreSQL internal. App/migrate berbagi network namespace database
agar koneksi tetap `127.0.0.1` dan guard CLI lokal tidak dilonggarkan. Runtime aplikasi
memakai user non-root; credential runtime tidak disalin saat build. Image menyertakan
CLI/dependency development agar migrasi dan provisioning bisa dijalankan tanpa Node host.

Dockerfile memakai Node 22 dan pnpm 11.5.0; package aplikasi mengikuti lockfile. PostgreSQL
memakai seri 16. Tag image dapat mendapat pembaruan patch; ini bukan pin digest image.
Tidak ada deploy internet, perubahan data penelitian, atau layanan berbayar yang dibuat.
K01–K07 tetap terbuka, M04 sementara, run tetap DRAFT. Fitur kegiatan belum tersedia.

Referensi: [urutan startup Compose](https://docs.docker.com/compose/how-tos/startup-order/)
dan [networking Compose](https://docs.docker.com/compose/how-tos/networking/).

## Status verifikasi terbaru

Build image final berhasil pada Docker 26.0.0/Compose 2.26.1, Linux x64. Pemeriksaan
native SWC 16.4.6, build Next dan TypeScript lulus. Uji Compose pada database fixture
terpisah lulus untuk startup, migrasi, health, halaman login, API tanpa sesi ditolak,
provisioning, login/cookie sesi dan persistensi akun setelah stop/start. Container uji
sudah dihentikan; volume tidak dihapus. File environment pengguna tidak diubah.

Lint/sintaks skrip SWC dan git diff --check lulus. Jalur instalasi cadangan npm belum
terpicu pada build berhasil karena SWC tersedia dari pnpm. Linux arm64, PC Windows
pemilik tesis dan backup/restore belum diuji. Riwayat build awal gagal akibat timeout
registry; cache dan timeout sekarang ditangani pada tahap dependency.

## Jika build berhenti pada “Downloading swc package”

SWC adalah compiler native Next.js. Paket Linux diperlukan di container meskipun host
memakai Windows/macOS. Error `UND_ERR_SOCKET`/`terminated` pada pengunduhan menunjukkan
koneksi unduhan terputus, bukan error password PostgreSQL atau migrasi.

Dockerfile kini menyimpan cache paket antar-build, memperpanjang timeout unduhan dan
memastikan SWC native versi persis Next sudah dapat dimuat sebelum `pnpm build`.
Jika dependency opsional tidak tersedia, compiler dipasang sebagai dependency wajib
di direktori terisolasi image, tanpa mengganti package.json/lockfile project. Pemeriksaan
memilih Linux x64 atau arm64 sesuai arsitektur container; image Debian memakai glibc.

Setelah mengambil perubahan Dockerfile dan scripts/docker, jalankan:

```sh
docker compose --env-file .env.docker build app
docker compose --env-file .env.docker up -d --no-build --wait
```

Jangan memakai `--no-cache` untuk percobaan ulang biasa; cache justru menghemat unduhan.
Jika koneksi registry tetap terputus, periksa koneksi/proxy Docker Desktop lalu ulangi.
Perbaikan ini tidak dapat menjamin keberhasilan unduhan ketika jaringan tidak tersedia.
Tidak perlu menghapus volume database atau mengganti isi `.env.docker`.

## Pembaruan Tahap 4: worker deadline

Compose kini menjalankan `assessment-worker` setelah migrasi selesai, selain app dan
database. Jalankan ulang perintah build/up di atas untuk menerapkan perubahan.
Worker menutup attempt kedaluwarsa meskipun browser tertutup; jangan dihentikan saat
tes berjalan. `docker compose --env-file .env.docker logs --tail=50 assessment-worker`
menampilkan status tanpa jawaban/kunci. Startup tidak mengimpor instrumen atau memilih
durasi otomatis. Ikuti [ASSESSMENT.md](ASSESSMENT.md) untuk impor dan konfigurasi fixture.
Image baru dengan worker belum dibangun dalam verifikasi Tahap 4; aplikasi production
HTTP dan worker CLI telah diuji terpisah terhadap PostgreSQL development kosong.

## Tambahan Tahap 7: pgvector dan PDF privat

Compose kini memakai image pgvector 0.8.0 berbasis PostgreSQL 16 dengan digest tetap.
Cadangkan database/volume sebelum memperbarui instalasi existing; perpindahan image
pada volume pengguna belum diuji. Jangan memakai `down -v` untuk memperbaiki migrasi.
Volume `material_data` menyimpan PDF/preview di `/app/private-materials`, tidak di public.
Ollama berjalan pada service `ollama`, dengan volume `ollama_data` dan tanpa port
host. Set `.env.docker`: `OLLAMA_BASE_URL=http://ollama:11434`. Unduh model sekali
dan ambil metadata melalui helper pada panduan material.
Lihat [MATERIALS.md](MATERIALS.md) untuk langkah impor dan pencarian tanpa generasi.

## Tambahan Tahap 8: worker dialog

`docker compose --env-file .env.docker up -d --build --wait` juga menjalankan migrasi
0006 dan service `dialogue-worker`. Tidak ada konfigurasi naskah atau corpus otomatis.
Ollama yang gagal tidak menghentikan login; chat menampilkan keterbatasan/fallback
sesuai validasi. Model dialog dan naskah disiapkan sesuai [DIALOGUE.md](DIALOGUE.md).
Jangan menjalankan worker native sekaligus untuk penggunaan biasa. Antrean bersama
membatasi satu inferensi aktif; kapasitas 35 siswa belum diuji.

### Setelah pembaruan Tahap 9

Jalankan kembali `docker compose --env-file .env.docker up -d --build --wait`.
Migrasi 0007 menambah jadwal kelas, paket konten, followup dan snapshot perlakuan.
Worker tes existing juga menutup followup yang waktunya habis. Tidak ada service
atau dependency tambahan. Konfigurasi POST saja sekarang belum membuka tes baru:
guru/peneliti menetapkan release kelas lewat dashboard. Panduan lengkap dan urutan
percobaan: [POSTTEST.md](POSTTEST.md). Konten alternatif/pembahasan belum tersedia
akan tampil menunggu konten; posttest utama tetap bisa dicoba sesuai jadwal.


## Verifikasi terisolasi 10B.6 — 15 Desember 2026

Image produksi kode 10B lulus build dan startup dengan user non-root. Auth kini
menunggu request nyata sebelum inisialisasi layanan saat prerender. Pengujian
menggunakan container/DB baru tanpa volume aplikasi, bukan menjalankan ulang
Compose pengguna. Browser berhasil resume sesi/bukti sesudah container aplikasi
tes diganti dengan image perbaikan. HTTP harness membunuh proses worker materi
saat job aktif lalu memverifikasi pemulihan oleh proses baru.

Ini bukan bukti backup/restore atau upgrade volume pengguna berhasil. Compose
lengkap terbaru, Windows/ARM64/perangkat pemilik belum diuji pada 10B.6. Jangan
menggunakan nama project/volume produksi untuk reproduksi. Lihat
[prosedur dan bukti serah terima](STAGE_10B_HANDOFF.md).

Service/model Ollama aktual tersedia, tetapi probe embedding timeout dua kali
pada mesin Docker 4 CPU/~3,82 GiB. Dialog browser memakai **stub eksplisit** untuk
verifikasi perangkat lunak. Tidak ada rekomendasi kapasitas atau klaim mutu model.
Jangan menjalankan build dan cold-start model bersamaan pada mesin terbatas;
benchmark web/DB dan Ollama harus dipisah dalam Tahap 11. Tetap gunakan timeout
aplikasi dan catat kegagalan, bukan melabelinya lulus.


### Jika chat lambat setelah Docker dinyalakan

Status Ollama `healthy` hanya membuktikan API hidup, bukan model sudah dimuat.
Pada komputer lokal 8 GB, pemuatan pertama embedding dapat melampaui timeout
permintaan siswa (30 detik). Sebelum kelas dimulai, jalankan:

```sh
docker compose --env-file .env.docker up -d --wait app
docker compose --env-file .env.docker exec -T app node scripts/warm-dialogue-models.mjs
```

Perintah persiapan ini memuat `embeddinggemma:latest` dan `qwen3:0.6b` yang sudah
terpasang; tidak mengunduh model, mengirim pesan siswa, atau mengubah hasil tes.
Ia melaporkan waktu tiap model dan gagal jika persiapan tidak selesai dalam 180
detik per model. Model diminta tetap dimuat selama 30 menit; tekanan memori atau
restart dapat menyebabkan model harus dimuat ulang. Jika pemuatan gagal, jangan
menganggap chat siap hanya karena web sudah dapat dibuka.

Pesan `EXPIRED` tidak diputar ulang otomatis dan tidak mengurangi kuota bantuan.
Setelah layanan pulih, siswa dapat mengirim ulang jika jadwal belajar masih aktif.
