# Alternatif: PostgreSQL native lokal

Pilihan utama terbaru adalah [Docker](DOCKER_SETUP.md). Panduan di bawah hanya untuk
developer yang memilih menjalankan aplikasi tanpa container.

Panduan ini untuk DEVELOPMENT dengan data percobaan berlabel. Docker tidak diperlukan.
PostgreSQL adalah aplikasi database terpisah yang berjalan sebagai layanan di komputer;
menutup terminal FluBot tidak menghapus database.

## 1. Persiapan satu kali

Pasang Node.js 22, pnpm 11.5.0 dan PostgreSQL 16 langsung pada komputer. Gunakan patch
terbaru yang tersedia dalam seri PostgreSQL 16. Langkah installer berbeda per OS:

- Windows: pada installer PostgreSQL, sertakan server, pgAdmin dan command-line tools.
  Catat password administrator yang Anda tetapkan. Port default adalah 5432.
  Pastikan layanan PostgreSQL berjalan melalui aplikasi Services.
- macOS: gunakan installer PostgreSQL atau instalasi native yang sudah ada. Pastikan
  server PostgreSQL berjalan dan catat user administrator serta port instalasinya.
- Jika sudah ada PostgreSQL, gunakan instalasi itu bila kompatibel; tidak perlu memasang
  server kedua. Jangan menghapus database lain atau mengganti passwordnya.

Developer sebaiknya membantu pemasangan awal dan menyiapkan akun. Setelah itu pemilik
komputer cukup mengikuti bagian “Pemakaian sehari-hari”. Instalasi native pada komputer
pemilik tesis belum diverifikasi; panduan ini tidak mengklaim database sudah terpasang.

## 2. Buat user dan database khusus FluBot

Buka pgAdmin, hubungkan ke server lokal menggunakan akun administrator instalasi.

1. Di Login/Group Roles, buat role `flubot_development`.
2. Isi password pilihan sendiri pada Definition. Simpan secara privat.
3. Aktifkan Can login pada Privileges; biarkan Superuser dan Create roles nonaktif.
4. Di Databases, buat database `flubot_development`, owner `flubot_development`.

Database ini harus baru dan kosong untuk migrasi pertama. Tidak perlu membuat tabel
manual. Untuk instalasi CLI yang sudah menyediakan psql, administrator dapat memakai
perintah berikut di konsol psql sebagai alternatif pgAdmin:

```sql
CREATE ROLE flubot_development LOGIN;
\password flubot_development
CREATE DATABASE flubot_development OWNER flubot_development;
```

`\password` meminta password tanpa memasukkannya ke teks SQL. Jangan menjalankan ulang
CREATE pada role/database yang sudah tersedia. Aplikasi terhubung ke `127.0.0.1`, bukan
server internet; tidak perlu membuka port database ke jaringan.

## 3. Isi konfigurasi aplikasi

Di folder project, salin `.env.example` menjadi `.env.local` melalui editor/file manager.
Jika `.env.local` sudah ada, edit file itu tanpa menimpanya. Isi:

```dotenv
APP_MODE=DEVELOPMENT
DATABASE_URL=postgresql://flubot_development:<password-terenkode>@127.0.0.1:5432/flubot_development
DB_POOL_MAX=5
DB_CONNECT_TIMEOUT_MS=2000
AUTH_SECRET=<secret-acak-minimal-32-karakter>
AUTH_BASE_URL=http://localhost:3000
```

Ganti placeholder beserta tanda `< >`. Password DATABASE_URL harus sama dengan password
role PostgreSQL tadi. Jika password berisi karakter khusus seperti @, : atau /, encode
bagian password sebagai komponen URL; jangan encode seluruh URL. Jangan memasukkan
password ke situs encoder. Port 5432 harus disesuaikan jika instalasi memakai port lain.
Variabel POSTGRES_PASSWORD tidak dibutuhkan aplikasi native ini.

Buat AUTH_SECRET di terminal lokal:

```sh
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Salin hasilnya ke AUTH_SECRET. Jangan membagikan `.env.local` atau mengunggahnya ke Git.
AUTH_SECRET cukup dibuat satu kali; menggantinya membuat cookie lama tidak valid.

## 4. Persiapan aplikasi dan akun

Jalankan terminal pada folder project:

```sh
pnpm install --frozen-lockfile
pnpm db:migrate
pnpm db:fixtures
```

Fixture berisi akun contoh tanpa password, bukan data penelitian. Developer/pengelola
kemudian mengikuti [AUTH.md](AUTH.md) untuk provisioning kredensial siswa, guru dan
peneliti. Tidak ada pendaftaran publik atau password default.

## 5. Pemakaian sehari-hari

1. Pastikan layanan PostgreSQL aktif.
2. Buka terminal pada folder FluBot dan jalankan `pnpm dev`.
3. Buka `http://localhost:3000/login` dan gunakan akun yang disiapkan pengelola.
4. Untuk menghentikan FluBot, tekan Ctrl+C di terminal. Database tetap tersimpan.

Sesudah perubahan schema dari developer, jalankan `pnpm db:migrate` sebelum startup.
Tidak perlu mengulang fixture/provisioning untuk pemakaian sehari-hari.

## Bila belum berhasil

- `Invalid environment fields`: periksa field yang disebut pada `.env.local`. Setelah
  mengedit, hentikan lalu jalankan kembali `pnpm dev`.
- Koneksi database gagal: periksa layanan PostgreSQL, port, username dan password pada
  DATABASE_URL. Pastikan database sudah dibuat dan user aplikasi menjadi owner.
- `/api/health` mengembalikan 503: periksa koneksi dan jalankan migrasi. Respons 200
  berarti fondasi siap, bukan izin aktivasi penelitian.
- Port aplikasi 3000 sudah dipakai: hentikan aplikasi lain yang Anda kenali atau gunakan
  port lain dan sesuaikan AUTH_BASE_URL dengan origin browser secara persis.

Run penelitian tetap DRAFT dan persyaratan riset belum lengkap. Instalasi lokal tidak
mengaktifkan penelitian atau mengubah keputusan K01–K07 dan M04.
