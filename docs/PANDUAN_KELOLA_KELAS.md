# Kelola Kelas

Fitur ini menggunakan akun yang sudah tersedia. Pembuatan kelas, keanggotaan,
jadwal pretest, dan pelepasan jadwal posttest adalah tindakan terpisah.

## Penerapan

Jalankan `pnpm db:migrate` pada lingkungan DEVELOPMENT yang sesuai sebelum
menjalankan versi aplikasi ini. Migrasi `0013_windy_goliath.sql` hanya menambahkan
kolom nama kelas yang boleh kosong; kelas lama tetap menggunakan kode lamanya
sebagai nama tampilan. Migrasi tidak mengubah akun, jadwal, keanggotaan, atau hasil.
Migrasi untuk database aplikasi tidak dijalankan otomatis selama implementasi.

## Peneliti

1. Buka **Kelas & peserta → Buat kelas**.
2. Isi nama kelas dan pilih guru aktif. Penelitian Fluida Statis terhubung
   otomatis; tidak perlu membuat atau memilih kegiatan. Jika seluruh penelitian
   sebelumnya sudah berakhir, sistem menyiapkan periode baru tanpa memindahkan data lama.
3. Pada detail kelas, cari username/kode akun siswa (minimal dua karakter).
   Pencarian menampilkan maksimal 30 hasil; persempit pencarian bila perlu.
4. Pilih siswa, lalu **Tinjau peserta**. Peserta baru mengikuti kelompok eksperimen.
5. Periksa daftar akun dan tekan **Simpan peserta**. Maksimal 100 akun sekali simpan.
6. Buka **Jadwal** untuk menentukan waktu pretest, pembelajaran, dan posttest.
   Kelas dan peserta boleh disiapkan sebelum jadwal dan konten diaktifkan.

Siswa di kelas lain dalam pelaksanaan yang sama tidak dapat ditambahkan. Jika
konflik baru terjadi saat menyimpan, seluruh batch ditolak. Permintaan berulang
untuk siswa di kelas yang sama tidak membuat keanggotaan atau audit tambahan.
Kelompok keanggotaan lama tidak ditimpa.

Pendaftaran kelas pada periode yang pretestnya sudah berakhir ditolak. Setelah seluruh periode berakhir, pembuatan kelas baru menyiapkan periode berikutnya secara otomatis. Kelas lama tetap tersimpan; daftar peserta tidak dipindahkan.

Label kesiapan pada daftar kelas menunjukkan guru aktif dan keterisian peserta,
bukan izin mengerjakan tes. Buka Jadwal untuk memeriksa waktu tes yang sudah tersedia.

## Guru

Buka **Kelas Anda**, kemudian **Lihat detail** untuk melihat peserta pada kelas
penugasan sendiri. Gunakan tautan **Kesiapan, jadwal pretest & posttest** serta
**Hasil peserta** untuk mengakses fitur yang sudah ada. Guru tidak memperoleh
hak membuat kelas, menambahkan peserta, atau mengubah konfigurasi pretest.

## Siswa

Masuk dengan akun dan kata sandi yang sama, lalu muat ulang beranda. Nama kelas
baru muncul dalam keanggotaan. Buka **Diagnosis & tes** untuk melihat status tes.
Server tetap memeriksa konfigurasi, keanggotaan, jadwal, dan prasyarat pretest;
penambahan ke kelas tidak otomatis membuka tes.

## Pemeriksaan

- `pnpm typecheck`
- `pnpm lint`
- `pnpm test`
- `APP_MODE=DEVELOPMENT DATABASE_URL=<database PostgreSQL kosong flubot_test_*> pnpm test:classes`

Suite integrasi menolak database yang sudah berisi tabel dan memerlukan pgvector
seperti suite proyek lainnya. Cakupannya: pembuatan kelas/audit, batas akses,
penambahan bersamaan, konflik, validasi batch/protokol, keutuhan kredensial dan
riwayat tes, keanggotaan di dashboard, serta jadwal dan prasyarat tes.

Tidak tersedia penghapusan/pemindahan peserta, pembuatan akun, reset password,
pendaftaran mandiri, atau impor Excel. Aktivasi penelitian dan pembatasan tes
mengikuti mekanisme proyek yang sudah ada.

Hasil verifikasi implementasi (21 Desember 2026): pemeriksaan tipe lulus,
lint tanpa error (dua warning pada berkas lama), 126 tes unit/UI dan 7 tes
integrasi kelas lulus. Browser memverifikasi Peneliti membuat kelas dan menambah
peserta, Guru melihat penugasan/peserta, serta Siswa melihat kelas setelah
muat ulang dengan kredensial yang sama. Seluruh pengujian memakai PostgreSQL
sementara dan akun sintetis; data aplikasi tidak diubah.

Pemeriksaan browser juga menemukan formulir login lama dapat mengirim isian
melalui URL sebelum JavaScript siap. Formulir kini menetapkan metode POST,
dengan tes regresi render server.
