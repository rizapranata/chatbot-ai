# FluBot

Fondasi dan autentikasi Tahap 2 pada Next.js App Router + TypeScript, PostgreSQL,
Drizzle dan Better Auth. Login tersedia di `/login`, dengan dashboard per peran.
Fitur kegiatan penelitian belum tersedia. Health 200 hanya berarti fondasi database siap, bukan penelitian boleh aktif.

## Menjalankan dengan Docker (pilihan utama)

Pilihan pengguna: **Docker saja untuk aplikasi dan database**. Jangan lanjut menjalankan
instruksi native setelah langkah Docker. Ollama tersedia sebagai service Compose; unduh model sekali sesuai panduan MATERIALS.

Ikuti [panduan Docker langkah demi langkah](docs/DOCKER_SETUP.md). Aplikasi dan
PostgreSQL berjalan bersama; tidak perlu memasang Node/pnpm/PostgreSQL di PC.
Setelah Docker Desktop aktif dan `.env.docker` diisi dari `.env.docker.example`:

```sh
docker compose --env-file .env.docker up -d --build --wait
```

Buka `http://localhost:3000/login`. Panduan mencakup provisioning akun percobaan,
pemakaian sehari-hari, menghentikan aplikasi dan penanganan error. Mode tetap DEVELOPMENT.

## Alternatif development tanpa Docker — lewati untuk penggunaan Docker

Gunakan Node 22, pnpm 11.5.0 dan **PostgreSQL 16 yang dipasang langsung di komputer**.
Docker tidak diperlukan. Versi dependency aplikasi ada di `pnpm-lock.yaml`.
Ikuti [panduan pemasangan lokal](docs/LOCAL_SETUP.md) untuk membuat database dan
konfigurasi pertama kali. Setelah konfigurasi selesai:

```sh
pnpm install --frozen-lockfile
pnpm db:migrate
pnpm db:fixtures  # opsional: data sintetis berlabel, tanpa password bawaan
```

Siapkan akun sesuai [panduan auth](docs/AUTH.md), lalu jalankan:

```sh
pnpm dev
```

Buka `http://localhost:3000/login`. Untuk menjalankan kembali pada hari berikutnya,
pastikan layanan PostgreSQL aktif lalu jalankan `pnpm dev`; tidak perlu membuat ulang
database, menyalin ulang environment atau provisioning akun yang sama.

`.env.local` menyimpan konfigurasi komputer masing-masing dan tidak dikomit. Skrip CLI
dan Next membaca file tersebut; environment proses mengambil prioritas atas file.
Jangan memasukkan credential ke NEXT_PUBLIC_*. `.env.example` tidak berisi credential.

Skrip mutation hanya menerima database lokal `flubot_development` atau `flubot_test`
(suffix `_...` diperbolehkan), host loopback dan APP_MODE=DEVELOPMENT. Jangan menunjuk
CLI ke database penelitian. Provisioning/migrasi RESEARCH belum tersedia.

## Migrasi dan fixture

`pnpm db:generate` menghasilkan SQL dan snapshot dari `src/server/db/schema.ts` tanpa
koneksi DB. Review SQL lalu `pnpm db:migrate`. Jangan menjalankan `drizzle-kit push`
atau SQL manual untuk melewati guard CLI. Migrasi awal mensyaratkan database kosong;
selanjutnya marker database harus DEVELOPMENT. Migrasi memakai ledger Drizzle,
transaksi dan advisory lock. Aplikasi tidak bermigrasi otomatis saat startup.

Tabel awal: `database_environment`, `accounts`, `research_runs`, `classes`,
`enrollments`, `participation_sessions`. Username dinormalisasi lowercase ASCII dan
unik; akun tidak berisi nama asli, email, password atau token. Sesi di sini adalah
record partisipasi per enrollment, bukan sesi autentikasi. Migrasi kedua menambahkan
tabel Better Auth, relasi akun domain dan throttle login PostgreSQL. Identifier internal
UUID@accounts.flubot.invalid disetujui pengguna; bukan email pribadi siswa.

ResearchRun hanya menerima `DRAFT` melalui constraint DB. Tidak ada batas durasi tes,
isi instrumen, keyakinan chat atau parameter penelitian yang ditebak. Future migration
harus menambahkan gerbang konten/config sebelum menyediakan status aktif.

Fixture CLI menggunakan transaksi, ID tetap dan `is_fixture=true` pada semua record.
Isinya tiga akun sintetis, satu draft run, kelas, enrollment dan sesi belum dimulai.
Boleh dijalankan ulang; menolak DB dengan marker lain atau record non-fixture. Tidak
ada password bawaan. Siapkan password melalui CLI operator sesuai [panduan auth](docs/AUTH.md)
sebelum mencoba login. Tidak ada tombol/endpoint seed.

## Pemeriksaan

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm start
```

Build memakai DM Sans/Manrope lokal dan tidak membutuhkan unduhan Google Fonts. Runtime Node memerlukan
APP_MODE/DATABASE_URL serta AUTH_SECRET/AUTH_BASE_URL valid. DB yang sedang mati tidak membuat server membuka akses;
health mengembalikan 503 dengan detail aman. Lihat [kontrak API](docs/API_CONTRACT.md).

Uji integrasi memerlukan **database PostgreSQL baru dan kosong** bernama `flubot_test`
atau `flubot_test_<suffix>` pada loopback. Set APP_MODE=DEVELOPMENT dan DATABASE_URL
untuk database itu dalam environment proses, kemudian jalankan:

```sh
pnpm test:integration
# Gunakan database kosong berbeda untuk setiap suite berikut:
pnpm test:auth
FLUBOT_VERIFY=1 pnpm build
pnpm test:auth:http
```

Suite menerapkan migrasi, mencoba replay, memuat fixture, menguji constraint dan
kegagalan koneksi. Suite sengaja gagal pada DB nonkosong; gunakan DB test baru untuk
pengulangan. Suite tidak menghapus database atau data pengguna. Jangan memakai DB
berisi data kerja. Test unit tidak memerlukan PostgreSQL.

## Batas tahap

K01–K07 tetap terbuka; M04 tetap sementara. Tidak ada AI, PDF, video, instrumen final,
benchmark 35 siswa, backup/restore penelitian atau persetujuan aktivasi penelitian.
API akun/kelas terbatas scope server; dashboard menampilkan enrollment, kelas dan jumlah peserta dari DB; progres kegiatan belum tersedia. Mode RESEARCH
tidak dapat digunakan untuk fixture, provisioning atau migrasi melalui CLI saat ini; mengubah APP_MODE tidak mengubah marker database.

Dokumen aktif lokal: `AGENTS/BRD.md`, `PRD.md`, `DECISIONS.md`,
`IMPLEMENTATION_PROMPTS.md`, `DEVELOPMENT_PLAYBOOK.MD`. Folder AGENTS masih diabaikan
Git sesuai konfigurasi existing. [Rencana](docs/TECHNICAL_PLAN.md),
[status dan bukti pemeriksaan](docs/IMPLEMENTATION_STATUS.md).

Untuk menjalankan verifikasi berdampingan dengan dev server yang sudah ada, gunakan
`FLUBOT_VERIFY=1` pada build dan start (keduanya harus sama), misalnya:

```sh
FLUBOT_VERIFY=1 pnpm build
FLUBOT_VERIFY=1 pnpm start --hostname 127.0.0.1 --port 3101
```

Output berada di `.next-verification`, diabaikan Git/ESLint. Flag ini hanya memilih
lokasi artefak build, tidak memberi izin atau mengaktifkan mode penelitian.

Panduan dashboard, cakupan AC07/AC13 dan batas verifikasi: [DASHBOARD.md](docs/DASHBOARD.md).

## Instrumen dan tes (Tahap 4)

Panduan impor versi instrumen, konfigurasi durasi/jadwal, fixture dan worker deadline:
[docs/ASSESSMENT.md](docs/ASSESSMENT.md). Halaman siswa: `/siswa/tes`. Docker menjalankan
worker otomatis; native memerlukan terminal kedua `pnpm assessment:worker`.
Paket nyata/durasi penelitian belum tersedia, sehingga hanya fixture DEVELOPMENT
yang dapat dijadwalkan. Tidak ada soal atau durasi tebakan untuk penelitian.

R01/R06 telah diterapkan: lihat bagian terbaru [panduan assessment](docs/ASSESSMENT.md)
untuk migrasi 0003 dan mencoba dua paket draf asli melalui opt-in DEVELOPMENT.
Attempt/hasil lama tetap memakai penilaian v1; attempt baru memakai v2.

### Mesin pembelajaran (Tahap 5)

Ruang belajar `/siswa/belajar` tersedia untuk uji DEVELOPMENT dengan pretest
sintetis final dan jadwal eksplisit. Jalankan migrasi baru (Docker: rebuild Compose;
native: `pnpm db:migrate`). Konfigurasi memakai `pnpm learning:fixture` melalui JSON
stdin; tidak ada data/jadwal otomatis. Panduan: [docs/LEARNING.md](docs/LEARNING.md).
`pnpm test:learning` hanya untuk database kosong khusus `flubot_test_*`.
RESEARCH tetap diblokir; penyelidikan memakai pengamatan lengkap yang diselesaikan siswa.

### Simulasi dan pengamatan (Tahap 6)

Dongkrak React/SVG, pencatatan server dan input manual PhET tersedia
pada penyelidikan DEVELOPMENT. Fitur video dihapus sesuai keputusan peneliti
22 Desember 2026. Rebuild Docker untuk memperbarui UI/server. Ikuti [docs/INVESTIGATION.md](docs/INVESTIGATION.md)
untuk konfigurasi, skenario coba dan batas penelitian yang masih diblokir.

### Corpus privat dan retrieval (Tahap 7)

Ikuti [docs/MATERIALS.md](docs/MATERIALS.md) untuk menyiapkan pgvector/Ollama,
migrasi, impor PDF melalui CLI, preview per halaman, review, indeks dan pencarian.
Tidak ada unggah guru atau publikasi PDF otomatis. `pnpm test:materials` memerlukan
DB kosong khusus `flubot_test_*`; fixture dan embeddings tes tidak untuk penelitian.

### Dialog Sokratik lokal (Tahap 8)

Chat pada ruang belajar memakai antrean server dan worker Docker terpisah. Respons
model harus cocok dengan naskah dan sumber tervalidasi; tidak mengubah nilai/tahap.
Jalankan pembaruan Docker untuk migrasi 0006 dan service dialogue-worker. Model dialog
berbeda dari model embedding. Tanpa config naskah/corpus, UI memberi respons terbatas.
Panduan konfigurasi dan batas: [docs/DIALOGUE.md](docs/DIALOGUE.md).

Tahap 9: [panduan posttest, pembukaan jadwal kelas, dan tindak lanjut](docs/POSTTEST.md).
Setelah rebuild Docker, guru/peneliti menetapkan release kelas sebelum siswa memulai
posttest baru. Paket alternatif/pembahasan aktual tetap menunggu bahan tervalidasi.
