# Autentikasi — Tahap 2

Pembaruan 10B (13 Desember 2026): jalur non-fixture DEVELOPMENT tersedia dengan
prasyarat dan batas evaluator eksplisit. Lihat [panduan 10B](DEVELOPMENT_NON_FIXTURE.md).
Instruksi fixture di bawah tetap khusus data sintetis; RESEARCH tidak diaktifkan.

Pengguna menyetujui identifier internal Better Auth berbentuk
`UUID@accounts.flubot.invalid`. Identifier hanya memenuhi kolom library, tidak diminta
pada login, tidak menjadi email pribadi dan tidak dipakai mengirim email. Better Auth
1.7.29 menyimpan hash password dan sesi PostgreSQL; akun domain menentukan izin.

Untuk instalasi Docker, ikuti perintah fixture dan provisioning dalam
[DOCKER_SETUP.md](DOCKER_SETUP.md); tidak perlu pnpm di komputer host.

## Mencoba login development

Ikuti persiapan README, isi AUTH_SECRET dan AUTH_BASE_URL, lalu jalankan migrasi dan
fixture. Buat file JSON sementara lokal di luar repository dengan izin baca hanya
pemilik. Isinya, dengan password pilihan sendiri minimal 12 maksimal 128 karakter:

```json
{"username":"fixture-student","password":"<password-pilihan-sendiri>","role":"STUDENT"}
```

```sh
docker compose --env-file .env.docker exec -T app pnpm auth:provision < ./akun_guru.json
atau
pnpm auth:provision < /path/privat/akun.json
pnpm dev
```

Buka `/login`. Untuk guru atau peneliti gunakan fixture-teacher/TEACHER atau
fixture-researcher/RESEARCHER dengan file input terpisah. Hapus file password sementara
setelah provisioning. Password tidak dilewatkan sebagai argumen CLI atau dicetak pada
output. Provisioning akun yang sudah mempunyai kredensial ditolak.

CLI hanya menerima DEVELOPMENT, database lokal yang dijaga marker dan akun fixture.
Siswa harus memiliki enrollment. Siswa baru memerlukan `classId` dan `group` eksplisit
(EXPERIMENTAL atau CONTROL); assignment existing tidak boleh ditimpa. Role berasal dari
operator CLI tepercaya, tidak diterima dari form login. CLI RESEARCH sengaja ditolak;
prosedur provisioning penelitian tetap perlu disiapkan sebelum aktivasi penelitian.

## Sesi dan pembatasan

- Cookie HttpOnly, SameSite=Lax, Secure pada HTTPS. HTTP hanya diizinkan untuk loopback
  DEVELOPMENT. RESEARCH mensyaratkan HTTPS. Cookie bukan sumber role/kelas.
- Sesi berakhir absolut setelah 60 menit tanpa refresh otomatis. Ini masa sesi teknis,
  bukan durasi kegiatan penelitian. DB diperiksa pada setiap request; cache cookie mati.
- Logout mencabut sesi server. UI memeriksa expiry, focus dan polling 30 detik;
  server tetap menolak sesi kedaluwarsa meski timer browser tidak berjalan.
- Batas login atomik PostgreSQL: 5 percobaan/username/menit dan 200 global/menit.
  Username throttle di-hash; header IP client tidak dipercaya. Batas global dapat
  memengaruhi ketersediaan saat serangan; belum dilakukan benchmark 35 siswa.
- Mutasi auth membutuhkan Origin persis AUTH_BASE_URL. Input login strict hanya
  username/password, maksimum body 2048 byte. Pesan gagal tidak mengungkap akun ada/tidak.
- Signup publik, email login, update user, admin dan endpoint bawaan lain ditutup.
  Registrasi mandiri tetap nonaktif; alur undangan belum diimplementasikan dan memerlukan
  persetujuan kebijakan serta validasi kode sebelum dibuka. Ini usulan implementasi,
  bukan aturan tesis. Tidak ada OAuth, reset email atau layanan email berbayar.

## Pemeriksaan akses

Siswa hanya kelas enrollment dan akun sendiri. Guru hanya kelas miliknya dan akun siswa
pada kelas miliknya, serta akun sendiri. Peneliti boleh membaca akun/kelas dalam database
mode terkait. Data di luar scope menghasilkan 404. Perubahan role atau penonaktifan akun
di server berlaku pada request berikutnya. Fixture tidak boleh login pada RESEARCH.

Route UI berada di `src/app/(auth)/login/page.tsx`; route group tidak mengubah URL
`/login`. Halaman `/siswa`, `/guru`, `/peneliti` menampilkan dashboard yang dibatasi peran/kelas. Progres tes dan kegiatan belum tersedia. Kontrak HTTP ada di API_CONTRACT.md.


Jika output menampilkan `scripts/provision.ts akun_siswa.json`, file telah diberikan
sebagai argumen, bukan stdin. Hentikan dengan Ctrl+C dan gunakan redirection:
`docker compose --env-file .env.docker exec -T app pnpm auth:provision < ./akun_siswa.json`.
Jangan tambahkan tanda `>` di akhir. Skrip terbaru menolak argumen filename langsung
dengan petunjuk penggunaan, agar tidak menunggu stdin. Rebuild image untuk memperoleh
perbaikan pesan ini; sintaks redirection juga bekerja pada image sebelumnya.
