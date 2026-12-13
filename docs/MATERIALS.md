# Kelola Materi Peneliti

Panduan impor melalui dashboard, Tahap 10A.3 (13 Desember 2026).
Tersedia dalam mode DEVELOPMENT untuk akun peneliti. Guru, siswa, dan pengguna
belum login tidak berwenang mengelola materi; server memeriksa aksesnya.
Penerbitan materi dan pengaitan sumber **tidak mengaktifkan RESEARCH**.

## Sebelum mulai

Pengelola harus sudah menyiapkan aplikasi, akun peneliti, database, penyimpanan
privat, worker materi, dan model embedding lokal (lihat bagian pengelola di bawah).
Siapkan PDF materi pembelajaran, kode materi, judul, nomor versi, serta bukti
validasi ahli yang benar-benar tersedia. Jangan unggah kunci tes sebagai materi.
PDF harus memiliki teks yang dapat diekstrak; batas unggah 100 MiB / 500 halaman.

Login sebagai peneliti, buka **Kelola Materi** dari dashboard (`/peneliti/materi`).
Semua pilihan materi, model, indeks, dan pelaksanaan diambil dari server.
Tidak perlu membuat berkas JSON, mencari UUID, atau menjalankan perintah terminal.
Materi existing dapat dilihat melalui **Materi existing dari database** secara
hanya baca. Jangan mengimpor ulang, menerbitkan, atau mengganti materi existing
sekadar untuk mencoba aplikasi. Fixture hanya dipakai dalam pengujian otomatis.

## 1. Unggah PDF dan identitas versi

Pilih **Berkas PDF**, isi **Kode materi**, **Versi**, dan **Judul materi**.
Kode memakai huruf kecil, angka, atau tanda hubung; gunakan kode yang sama dan
nomor versi baru untuk revisi sumber. Klik **Unggah & mulai ekstraksi**.

Hasil yang diharapkan: PDF tersimpan privat, draf muncul, dan pekerjaan ekstraksi
masuk antrean. Tunggu sampai draf siap ditinjau; unggah belum menerbitkan materi.
Identitas versi dibekukan setelah unggah. Kode/versi yang sudah ada ditolak.

## 2. Petakan dan tinjau seluruh halaman

Pilih **Draf tersimpan**. Bandingkan PDF privat dengan hasil ekstraksi halaman
menggunakan **Halaman PDF** atau **Buka PDF privat di tab baru**. Nomor halaman
mengikuti urutan PDF, termasuk sampul, bukan nomor cetak di dalam dokumen.

Tentukan **Dari halaman**, **Sampai halaman**, **Subkonsep**, dan tahap pembelajaran,
lalu klik **Terapkan rentang**. Periksa **Lihat pemetaan** dan daftar halaman belum
dipetakan. Penerapan mengganti peta dalam rentang tersebut; hanya halaman terpetakan
masuk indeks. Sampul tidak perlu dipetakan sebagai materi konsep. Tidak ada pemetaan
ilmiah otomatis. Mengubah peta membatalkan konfirmasi review sebelumnya.

Setelah peta sesuai, tinjau **seluruh halaman**, termasuk halaman yang tidak dipetakan.
Centang pernyataan membandingkan halaman setelah benar-benar memeriksanya. Catat
**Referensi bukti validasi ahli**, satu rujukan per baris. Konfirmasi pemeriksaan
rumus/simbol/tabel, kesesuaian ekstraksi, tidak adanya kunci asesmen, dan persetujuan
ahli untuk materi siswa hanya jika memang terpenuhi. Isian ini mencatat bukti;
aplikasi tidak memverifikasi sendiri keabsahan persetujuan ahli.

Klik **Simpan draf**. Review parsial boleh disimpan dan dilanjutkan kemudian.
Hasil yang diharapkan: pemberitahuan tersimpan dan data yang sama setelah dimuat
ulang. Isian dengan status **Perubahan belum tersimpan** masih lokal; reload atau
menutup tab dapat membuangnya. Simpan sebelum meninggalkan halaman.

## 3. Terbitkan versi

Setelah peta dan review lengkap tersimpan, klik **Terbitkan versi**, lalu periksa
konfirmasi. Server mensyaratkan peta nonkosong, bukti ahli, review semua halaman,
seluruh konfirmasi, dan ekstraksi yang layak. Halaman kosong/pindai/glyph rusak
menghalangi penerbitan; centang persetujuan tidak melewati pemeriksaan tersebut.

Hasil yang diharapkan: pekerjaan publikasi berhasil dan versi berstatus **Terbit**.
Versi terbit bersifat tetap; koreksi memerlukan versi baru. Terbit berarti sumber
layak masuk corpus, belum berarti indeks selesai atau siswa dapat menggunakannya.

## 4. Buat indeks embedding

Pada **Buat indeks embedding**, pilih 1–20 materi non-fixture yang sudah terbit,
lalu pilih **Model embedding lokal**. Klik **Buat indeks dari … materi**.
Server menentukan dan menyimpan identitas model, digest, serta dimensi embedding.

Hasil yang diharapkan: pekerjaan berhasil dan indeks muncul di **Indeks siap**.
Indeks baru tersedia setelah seluruh embedding berhasil. Indeks gagal tidak
menggantikan indeks run yang aktif dan tidak menyediakan corpus setengah jadi.
Periksa judul dan versi dokumen sumber pada indeks sebelum mengaitkannya.

## 5. Kaitkan ke pelaksanaan yang kompatibel

Pilih **Indeks siap**, kemudian **Pelaksanaan dan kelas terkait**. Pilih run
non-fixture yang belum terhubung. Periksa kode pelaksanaan dan semua kelas yang
terkena dampak, lalu klik **Kaitkan indeks ke seluruh kelas dalam run** dan konfirmasi.

Hasil yang diharapkan: pekerjaan pengaitan berhasil dan run menunjukkan indeks
terhubung. Semua kelas dalam run memakai versi indeks yang sama. Pengaitan tidak
dapat diganti; indeks/model baru memerlukan run baru yang disiapkan secara resmi.
Materi asli tidak boleh diubah menjadi fixture agar cocok dengan run contoh.

Jika hanya ada run fixture atau belum ada run, publikasi dan indeks tetap dapat
disiapkan. Pengaitan menunggu run non-fixture resmi. Dashboard materi tidak membuat
run maupun melengkapi konfigurasi pembelajaran. Ketergantungan pembelajaran pada
fixture, evaluator, instrumen, dan konfigurasi run adalah tindak lanjut **Tahap 10B**.

## Status dan pemulihan

Lihat **Pekerjaan & pemulihan**; status dipantau dari server setiap beberapa detik.

| Kondisi/status | Makna dan tindakan |
| --- | --- |
| Antrean / diproses | Permintaan sudah tersimpan. Reload tidak membatalkan pekerjaan. Jika tidak bergerak, minta pengelola memeriksa worker, database, dan storage. |
| Ekstraksi gagal / PDF ditolak | Pastikan berkas benar-benar PDF, tidak rusak, dan dalam batas ukuran. Perbaiki sumber; gunakan versi baru bila identitas versi sudah tersimpan. Retry tidak memperbaiki isi PDF. |
| Draf / review belum lengkap | Lanjutkan pemetaan, review seluruh halaman, bukti dan konfirmasi; simpan sebelum publikasi. |
| Konflik versi / revisi | Untuk kode-versi yang sama, lanjutkan draf existing atau unggah versi baru. Untuk konflik antartab, catat perubahan lokal lalu **Muat ulang dari server** dan tinjau ulang. Jangan menimpa perubahan tab lain. |
| Respons terputus / klik berulang | Periksa draf dan pekerjaan terlebih dahulu. UI menahan klik bersamaan dan menyimpan kunci permintaan di sesi tab; server memeriksa duplikasi. Sesudah reload, unggah yang belum tersimpan dapat memerlukan pemilihan file kembali. |
| Daftar model tidak tersedia | Pengelola memulihkan Ollama/model/konektivitas; klik **Muat ulang model**. Review dan publikasi tidak memerlukan embedding. |
| Indeks gagal | Pulihkan layanan/model lalu pemohon awal memilih **Coba ulang** pada pekerjaan gagal. Identitas model yang sudah dipin tetap diperiksa; model berubah mungkin memerlukan pekerjaan indeks baru. Indeks lama tetap terikat. |
| Pekerjaan gagal | Baca pesan, perbaiki penyebab, lalu gunakan **Coba ulang** jika tersedia bagi pemohon awal. Pekerjaan diproses worker; bukan selesai hanya karena tombol diklik. |
| Run fixture / sudah terhubung | Pilih run non-fixture baru yang sesuai. Pengaitan existing tetap; jangan mengganti label materi atau menjalankan bypass. |

Draf dan antrean persisten dapat dilanjutkan setelah worker dinyalakan kembali.
Pemulihan pada batas commit direkonsiliasi terhadap artifact yang sudah tersimpan;
ini bukan jaminan terhadap semua kegagalan disk atau listrik. Cadangan tetap tanggung
jawab pengelola. Jangan mencoba restart layanan produksi untuk pengujian.

## Akses siswa dan hasil retrieval

PDF mentah tetap privat dan tidak disediakan kepada siswa. Instrumen berlabel
asesmen privat tidak dapat dipratinjau/diterbitkan sebagai materi. Isi berkunci yang
salah dilabeli materi tetap harus ditolak dalam review manusia; tidak ada klaim
pendeteksi kunci otomatis. Retrieval hanya memakai corpus terbit dalam indeks yang
terikat ke run, mengikuti subkonsep dan tahap yang diizinkan server. Versi baru tidak
mengubah sumber run lama. Hasil memuat rujukan halaman dan versi; tidak ada corpus
atau kegagalan embedding tidak diganti dengan sumber sembarang.

## Persiapan awal oleh pengelola server

Ini prasyarat instalasi, bukan langkah impor peneliti:

- Jalankan aplikasi dalam DEVELOPMENT dengan PostgreSQL 16/pgvector dan migrasi
  hingga 0009, autentikasi serta akun RESEARCHER yang sudah tersedia. Penyediaan
  akun penelitian non-fixture belum diselesaikan oleh tahap impor ini; jangan memakai
  provisioning fixture sebagai prosedur operasional penelitian.
- Konfigurasikan DATABASE_URL, AUTH_SECRET dan AUTH_BASE_URL sesuai origin aplikasi.
  Request mutasi lintas origin ditolak. Reverse proxy harus mempertahankan origin
  yang benar serta mengizinkan batas body/durasi unggah yang sesuai.
- App dan **materials-worker** harus memakai database dan MATERIAL_STORAGE_DIR
  privat persisten yang sama, dengan izin baca/tulis; jangan letakkan PDF di public.
  Worker materi harus berjalan terus, bukan hanya worker asesmen/dialogue.
- Siapkan Ollama lokal melalui OLLAMA_BASE_URL dan unduh model embedding sekali.
  App dan worker harus dapat menjangkaunya. Pertahankan volume model; identitas
  model yang dipin indeks diperlukan juga saat retrieval.
- Untuk Compose, layanan migrate, app, materials-worker, database dan ollama sudah
  didefinisikan; volume material_data dan ollama_data harus persisten. Backup database
  beserta storage sebelum pemeliharaan. Jangan hapus volume untuk pemulihan biasa.
- Penyediaan run/kelas dan konfigurasi pembelajaran resmi dilakukan terpisah.
  Tidak ada aktivasi RESEARCH melalui halaman materi.

Perintah instalasi, probe model, dan CLI pemeliharaan dipisahkan dalam
[MATERIALS_CLI.md](MATERIALS_CLI.md); peneliti tidak wajib menjalankannya.
Kontrak teknis: [MATERIAL_MANAGEMENT_API.md](MATERIAL_MANAGEMENT_API.md).
Bukti pengujian, batas browser/model aktual, dan tindak lanjut 10B:
[IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md).
