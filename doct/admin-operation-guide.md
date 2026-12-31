# Panduan operasi Admin

Diperbarui: 31 Desember 2026 (WIB); berdasarkan verifikasi 30 Desember 2026. Berlaku untuk implementasi sampai migrasi `0016_previous_mimic.sql`. Hasil pemeriksaan dan batas bukti: [admin-verification.md](admin-verification.md).

## Batas dukungan

Admin mewarisi fitur Peneliti melalui halaman `/peneliti/*` dan layanan yang sama, ditambah pengelolaan akun guru/siswa. Identitasnya tetap `ADMIN`. Peneliti tetap mempunyai kemampuan sebelumnya; pengelolaan akun hanya untuk Admin. Admin tidak dapat menyamar sebagai siswa, mengubah hasil, melewati validasi protokol, atau mengaktifkan penelitian.

Runtime kegiatan, konfigurasi, dan worker masih dibatasi DEVELOPMENT; penelitian tetap DRAFT. Bootstrap mendukung target dengan marker environment yang sesuai, termasuk RESEARCH dengan HTTPS, tetapi ini **bukan** dukungan menjalankan seluruh aplikasi dalam RESEARCH. Script migrasi yang tersedia hanya mendukung database DEVELOPMENT lokal. Jangan mengganti marker, menghapus guard, atau menjalankan fixture untuk mengatasi penolakan environment.

## Bootstrap pertama

1. Operator memverifikasi target `DATABASE_URL`, `APP_MODE`, marker database, dan migrasi. Sediakan `AUTH_SECRET` yang kuat (minimal 32 karakter) serta `AUTH_BASE_URL` sesuai origin aplikasi melalui konfigurasi rahasia yang dikelola operator. Jangan menyalin nilai rahasia ke tiket, dokumentasi, log, atau repository.
2. Dari akar proyek, pada terminal interaktif, jalankan:

   ```sh
   pnpm auth:bootstrap-admin
   ```

3. Ketik nama database tujuan saat diminta, lalu nama dan username Admin. Username dinormalisasi menjadi huruf kecil; panjang 3–64 karakter, diawali huruf/angka, karakter berikutnya boleh huruf/angka/titik/garis bawah/tanda hubung.
4. Ketik password 12–128 karakter dan konfirmasinya pada prompt tersembunyi. Tidak ada password bawaan. Jangan memakai argumen CLI, piping, variabel environment, rekaman terminal, atau file untuk memasukkan password bootstrap.
5. Login melalui `/login`; Admin diarahkan ke `/admin`. Simpan kredensial lewat pengelola password yang disetujui.

Bootstrap hanya sekali: adanya akun Admin **atau** audit `ADMIN_BOOTSTRAPPED` menutupnya, termasuk jika Admin dinonaktifkan. Bootstrap paralel hanya menghasilkan satu Admin, tidak membuat sesi login, dan kegagalan transaksi tidak meninggalkan akun parsial. Tidak tersedia UI membuat Admin/Peneliti tambahan atau memulihkan Admin yang kehilangan akses. Jangan menghapus audit untuk mengulang bootstrap; pemulihan akses Admin memerlukan prosedur operator tersendiri.

## Registrasi guru, kelas, dan siswa

1. Admin membuka **Akun guru** (`/admin/akun-guru`), mengisi nama, username unik dan password awal. Registrasi publik tetap ditutup.
2. Buka **Kelas & peserta** (`/peneliti/kelas`), buat kelas dan pilih guru aktif yang sudah mempunyai kredensial. Pelaksanaan persiapan digunakan bersama; kelas berada dalam satu pelaksanaan penelitian, bukan kelas sekolah lintas tahun.
3. Buka **Akun siswa** (`/admin/akun-siswa`). Isi nama, username, password awal dan **pilih kelas** dari server. Pilihan memberi konteks guru/jumlah anggota. Kelompok tidak dipilih bebas: mengikuti protokol EXPERIMENTAL non-fixture yang didukung.
4. Jika belum ada guru/kelas, selesaikan langkah sebelumnya. Kelas dengan guru nonaktif, fixture tidak cocok, protokol tidak didukung, atau keanggotaan terkunci tidak tersedia untuk registrasi. Server memvalidasi ulang saat menyimpan, jadi pilihan yang baru saja valid masih dapat ditolak setelah waktu mulai.
5. Pastikan siswa muncul di anggota kelas, kemudian siswa login ke `/siswa` dan guru ke `/guru`. Guru hanya mengakses kelas yang ditugaskan. Akun, profil/kredensial, enrollment dan audit dibuat dalam satu transaksi; sesi Admin tidak berganti menjadi sesi akun baru.

Username duplikat setelah normalisasi ditolak. Daftar akun mendukung pencarian dan halaman berisi 20 akun. Password tidak dapat diambil kembali dari daftar/detail. Serahkan password awal melalui saluran privat yang disetujui, terpisah dari daftar peserta; aplikasi tidak mengirim email/chat otomatis dan belum mewajibkan penggantian pada login pertama.

## Reset password dan penonaktifan

Pada daftar akun guru/siswa, pilih tindakan pada akun sasaran dan periksa nama/username dalam dialog konfirmasi.

- **Reset password:** masukkan password baru 12–128 karakter untuk akun aktif yang memiliki kredensial. Sesi target dicabut; login bersamaan dengan password lama tidak dapat meninggalkan sesi yang valid setelah reset. Berikan password baru secara privat; jika hilang, lakukan reset baru.
- **Nonaktifkan:** akun tidak bisa login dan sesi target dicabut. Enrollment, attempt, catatan, audit dan hasil historis dipertahankan. Menonaktifkan guru juga memblokir akses kegiatan siswa yang bergantung pada guru tersebut.
- Keduanya tetap dapat digunakan setelah kelas terkunci dan tidak mengubah hasil penelitian. Target hanya guru/siswa, bukan Admin/Peneliti. Audit menyimpan aktor, aksi, target dan waktu tanpa password/hash/token.

Tidak tersedia penghapusan permanen, pengaktifan ulang, atau pemindahan guru otomatis. Reset tidak mengaktifkan kembali akun nonaktif. Konfirmasikan dampak penonaktifan guru sebelum melakukannya; jangan menghapus relasi untuk membuka kelas kembali.

## Jadwal kelas

Buka **Jadwal** (`/peneliti/jadwal`) sebagai Admin atau Peneliti. Siapkan pasangan instrumen PRE/POST, paket pembelajaran dan sumber materi/protokol yang kompatibel. Impor konten baru tertentu masih memakai CLI operator yang tersedia; UI ini bukan editor instrumen baru.

1. Pilih satu atau beberapa kelas pada pelaksanaan yang sama. Periksa guru, anggota aktif dan daftar peserta. Username siswa bukan input jadwal.
2. Isi PRE, pertemuan belajar, dan POST. UI memakai WIB; API memakai ISO dengan offset dan database menyimpan `timestamptz`.
3. PRE baru harus di masa depan, ditutup sebelum belajar; pertemuan tidak tumpang tindih; belajar selesai sebelum POST. Rentang tes harus cukup untuk durasinya. Protokol yang disahkan menetapkan tes 45 menit dan 1–2 pertemuan, pertemuan pertama maksimal 90 menit dan kedua maksimal 20 menit; setiap pertemuan harus berada dalam satu hari WIB; aturan tersebut tetap berlaku untuk Admin.
4. Simpan. Satu batch bersifat atomik: jika satu kelas invalid, seluruh batch ditolak. Kelas yang tidak dipilih tidak berubah. Kelas boleh memiliki waktu berbeda; kelas baru/tanpa jadwal tidak otomatis mewarisi waktu global.
5. Jika terjadi konflik revision, muat ulang data kelas dan periksa ulang waktu sebelum menyimpan. Retry request identik dapat mengembalikan hasil yang sama; perubahan input dengan request lama ditolak.

Kelas kosong tidak dapat menerima jadwal baru; guru/peserta harus aktif dan sesuai fixture/protokol. Jadwal dapat diubah sebelum waktu mulai, sebelum ada riwayat kegiatan, dan sebelum release POST. Konten penelitian bersama tetap immutable; mengubah waktu bukan cara mengganti instrumen.

**POST perlu release terpisah.** Admin/Peneliti dapat membuka semua kelas; guru hanya kelasnya sendiri. Waktu release harus merupakan subset rentang POST kelas. Release identik boleh diulang, tetapi release yang sudah tersimpan tidak dapat diganti. Pembelajaran berhenti pada pembukaan POST terjadwal, walaupun release baru dibuka kemudian. Attempt yang sudah berjalan tetap memakai deadline yang dipin, termasuk setelah migrasi. Follow-up memakai durasi paketnya sendiri.

## Batas perubahan anggota

Sebelum mulai, anggota baru yang sah langsung mengikuti jadwal kelas. Satu siswa hanya mempunyai satu enrollment per pelaksanaan. Jalur tambah peserta lama tetap tersedia bagi Admin/Peneliti, tetapi tidak dapat dipakai untuk menimpa penempatan siswa yang sudah ada di kelas lain pada pelaksanaan sama. Tidak ada fitur perpindahan otomatis pada tahap ini.

Seluruh kelas terkunci jika waktu pembukaan paling awal PRE/belajar/POST telah tiba, atau ada attempt tes, sesi belajar, atau row partisipasi (meskipun timestamp partisipasi masih null). Dialog dan follow-up terkait riwayat sesi/attempt tersebut. Lock bersifat permanen; menggeser jadwal, menghapus peserta, atau menonaktifkan akun tidak membukanya. Trigger melindungi INSERT/UPDATE/DELETE enrollment, kelompok, scope kelas dan riwayat terkait. Catatan monitoring/pemetaan identitas juga menghalangi perpindahan yang merusak riwayat.

Perubahan anggota, jadwal, dan mulai kegiatan diserialkan dengan mutex database. Tunggu respons dan muat ulang bila konflik; jangan mengulang melalui SQL atau menonaktifkan trigger. Helper jadwal legacy dalam `tests/support/` hanya untuk database sintetis pengujian, **bukan prosedur operasional**.

## Migrasi dan pemulihan

Tidak ada perintah `down`/rollback migrasi pada proyek. Jangan menghapus baris journal migrasi atau menjalankan aplikasi lama di atas skema baru sebagai pengganti rollback.

| Migrasi | Dampak dan batas rollback |
| --- | --- |
| `0014_admin_role.sql` | Menambah nilai enum ADMIN. Tidak ada penghapusan enum/down yang didukung; akun Admin dapat membuat aplikasi lama tidak kompatibel. |
| `0015_new_white_tiger.sql` | Menambah latch dan guard keanggotaan serta backfill lock. Menghapus trigger/mereset latch bukan rollback yang didukung. |
| `0016_previous_mimic.sql` | Menyalin waktu lama hanya ke kelas yang sudah ada, menambah view runtime dan guard jadwal/release. Jadwal parsial/overlap legacy dipertahankan. Setelah jadwal berbeda antar kelas, tidak ada konversi balik tanpa kehilangan makna ke satu waktu global. |

**Ketiganya tidak dapat dibatalkan langsung melalui tooling proyek. Backup sebelum migrasi wajib untuk pemulihan versi lama.**

Urutan yang didukung untuk DEVELOPMENT lokal dan rehearsal terisolasi:

1. Catat versi aplikasi, worker, migrasi terakhir, extension PostgreSQL/pgvector dan konfigurasi environment. Hentikan app serta worker assessment/dialogue/materials dan seluruh writer CLI sebelum cutover; jangan hanya menghentikan UI.
2. Ambil backup konsisten database serta penyimpanan materi privat dan simpan konfigurasi rahasia secara terpisah. Contoh libpq memakai service yang **sudah dikonfigurasi operator**, tanpa kredensial di perintah:

   ```sh
   pg_dump --dbname='service=verified_backup_source' --format=custom --file=before-admin.dump
   ```

3. Restore backup ke database **baru dan terisolasi** dengan versi extension yang sesuai. Contoh service tujuan harus menunjuk database uji kosong:

   ```sh
   pg_restore --dbname='service=isolated_restore_target' --exit-on-error --no-owner before-admin.dump
   ```

   Periksa ownership/grants sesuai peran deployment; `--no-owner` tidak merekonstruksi pemilik lama. Backup berisi data sensitif: lindungi akses, retensi dan lokasi penyimpanannya.
4. Pada target DEVELOPMENT loopback bernama `flubot_development*` atau `flubot_test*`, verifikasi konfigurasi lalu jalankan `pnpm db:migrate`. Script memeriksa marker dan menolak initial migration pada database nonkosong yang belum memiliki marker. Migrasi memakai advisory lock dan journal Drizzle; pengulangan migrasi yang sudah diterapkan tidak mengulang backfill.
5. Jika release lama berada di luar run/kelas/rentang yang sah, migrasi 0016 menolak. Jangan memperlebar waktu atau menghapus release diam-diam. Investigasi pada salinan uji dan lakukan koreksi yang disetujui sebelum mengulang.
6. Periksa jumlah/ID akun, enrollment, attempt, hasil, deadline, release dan kesetaraan timestamp sebelum/sesudah. Pastikan kelas baru tetap tanpa jadwal. Jalankan suite Admin, akun, kelas dan jadwal kelas pada database uji baru per suite, lalu smoke test login dan akses kegiatan.
7. Jalankan versi app dan worker yang cocok bersama-sama setelah semua pemeriksaan terpenuhi. Rehearsal bukan izin deploy/migrasi produksi; runner migrasi RESEARCH/produksi belum disediakan proyek.

Jika harus kembali: hentikan seluruh writer, pilih perbaikan maju atau restore **backup sebelum migrasi** ke target terpisah, pulihkan materi/konfigurasi yang sesuai, verifikasi, lalu arahkan app dan worker versi lama ke hasil restore secara terkoordinasi. Semua write setelah titik backup harus direkonsiliasi; restore dapat menghilangkannya. Jangan menjalankan app lama pada database yang sudah memiliki jadwal kelas berbeda. Verifikasi ini menguji backup/restore database sintetis sesudah migrasi, bukan cutover produksi atau rollback penuh app/worker/storage.
