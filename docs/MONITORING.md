# Monitoring, ekspor, dan catatan kelas — Tahap 10

Mode DEVELOPMENT; migrasi 0008 menambah catatan dan identitas penghubung terpisah.
Tidak ada impor PDF guru, override tahap, perubahan nilai atau aktivasi RESEARCH.
K01–K07 dan M04 tetap mengikuti keputusan sebelumnya.

## Mencoba melalui Docker

Ikuti `docs/DOCKER_SETUP.md` untuk konfigurasi dan provisioning akun. Setelah update:

```sh
docker compose --env-file .env.docker up -d --build --wait
```

Masuk sebagai guru (`/guru`) atau peneliti (`/peneliti`). Pada **Monitoring & ekspor**,
pilih kelas lalu **Muat data terbaru**. Pilih kode peserta untuk membuka sesi,
kategori tes, jalur/target, prediksi, anggaran bantuan, pengamatan/arsip, video,
percakapan per giliran, audit, tindak lanjut, dan catatan. Muat ulang untuk snapshot
terbaru; panel tidak melakukan polling. Sumber belum tersedia tidak diganti fixture.
Status PDF terikat dan konfigurasi video hanya bisa dibaca. Status konfigurasi
video bukan jaminan URL sedang hidup; evidence peserta menyimpan kegagalannya.

Guru hanya dapat meninjau kelasnya serta menambah catatan teknis/insiden sebelum
POST selesai. Catatan bantuan konsep guru baru diizinkan setelah POST peserta final.
Catatan adalah append-only melalui API, memiliki waktu server, dan retry dengan
command ID sama tidak menggandakan record. Catatan tidak mengubah pembelajaran.
Peneliti dapat mencatat observasi bantuan konsep darurat; flag bantuan tetap
menyertai peserta tanpa mengeluarkannya dari analisis secara otomatis.

Admin/peneliti dapat mengelola penghubung nama–kode. Sesuai permintaan pemilik,
guru dapat membaca nama dan username peserta melalui roster kelas yang diampunya;
kelas di luar cakupannya tetap ditolak. Tabel Hasil & Peserta memakai nama yang
tersimpan, atau username jika nama belum diisi, dengan pencarian dan filter status.
Nama tidak ditebak dari username. Kode `P-<UUID enrollment>` tetap digunakan pada
ekspor dan stabil untuk satu peserta dalam satu run; peserta pada run berbeda
mempunyai kode berbeda. Isi percakapan/catatan tetap dipertahankan
sebagai bukti; jangan menulis nama atau informasi pribadi di teks bebas.

## Kontrak ekspor

Semua format menggunakan snapshot transaksi REPEATABLE READ dan `Cache-Control:
no-store`, dengan pemeriksaan autentikasi/peran/kelas pada setiap unduhan.
`GET /api/monitoring?classId=<uuid>&kind=tests|summary|audit`:

- **tests**: CSV UTF-8 BOM, satu baris per butir PRE/POST, tiga tier, kategori,
  subtype, completeness, urutan, versi/checksum/status instrumen, scoring version,
  waktu/deadline/durasi dan snapshot perlakuan. Tes belum mulai tetap mendapat
  baris `NOT_STARTED` untuk setiap fase.
- **summary**: CSV satu baris per enrollment, termasuk yang belum berkegiatan.
  Kolom terstruktur disimpan sebagai JSON dalam sel: kategori, jalur, mastery,
  bantuan/klarifikasi, prediksi, pengamatan/video/arsip, event tahap, mode AI,
  catatan, tindak lanjut, dan partisipasi.
- **audit**: JSON seluruh record monitoring, percakapan per giliran beserta
  `ai_mode`, versi prompt/model/rubrik/index, rujukan, fallback/failure, latensi,
  sumber pengamatan dan video evidence. Metadata autentikasi tidak diekspor.

Semua ekspor memuat `monitoring-v1`, waktu, mode, fixture dan flag. `analysis_eligible`
hanya berarti PRE dan POST final dengan semua tier lengkap. `treatment_complete`
berasal dari snapshot saat POST dimulai, bukan kondisi belajar terbaru; null
berarti snapshot belum tersedia. Flag bantuan tidak otomatis mengecualikan peserta.
Followup tetap terpisah dari hasil utama. Tidak ada hitungan restart yang ditebak;
event asli dipertahankan. Waktu masuk tahap dan waktu event dapat digunakan untuk
menelusuri durasi; waktu berjalan bukan durasi final.

CSV mengutip semua sel, menggandakan kutip, dan memberi apostrof pada awalan
formula termasuk whitespace/control character. Ekspor tidak memuat nama penghubung,
username, account ID, atau sesi autentikasi. Pseudonimisasi field terstruktur tidak
menyensor otomatis nama yang mungkin ditulis pengguna dalam teks bebas.

## Verifikasi terisolasi

`pnpm test:monitoring` membutuhkan PostgreSQL pgvector **kosong** dengan nama
`flubot_test_*` dan `APP_MODE=DEVELOPMENT`; jangan memakai database aplikasi.
Suite menjalankan migrasi/fixture, membandingkan ekspor dengan record DB, menguji
AC12/AC13, CSRF, retry catatan, tidak adanya override, dan isolasi identitas.
`pnpm test` memeriksa format CSV/formula injection dan kasus peserta tanpa tes.
Belum menggantikan uji browser/mobile, beban 35 peserta, atau peninjauan isi penelitian.
