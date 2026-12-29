# Tahap 4 — UI akun Admin dan penguncian anggota

29 Desember 2026. Menggunakan layanan tahap 3 dan pengelolaan kelas bersama.

## Alur

- Menu Admin: Akun guru, Akun siswa, Kelas & peserta, Jadwal, dan tautan fitur penelitian bersama. Menu Peneliti tetap dipertahankan.
- `/admin/akun-guru`: daftar guru dengan nama, username, password awal; lanjut membuat kelas dan memilih guru.
- `/admin/akun-siswa`: daftar siswa dengan pilihan kelas dari server. Pilihan menampilkan nama kelas, guru, dan jumlah anggota. Tidak meminta ID teknis atau kelompok dari pengguna.
- Jika belum ada guru/kelas yang memenuhi syarat, tampilkan tautan langkah berikutnya. Siswa otomatis menjadi anggota kelas dalam transaksi tahap 3; jadwal tetap memakai halaman bersama.
- Daftar akun terpisah per role, pencarian nama/username, pagination 20 akun, status aktif/nonaktif, loading, empty state, error dan retry.
- Reset password dan penonaktifan memakai dialog native dengan nama/username sasaran, konfirmasi, Escape, serta fokus kembali ke pemicu. Submit ganda diblokir dengan ref dan tombol disabled.
- Password tidak masuk penyimpanan browser, daftar, atau detail. Form dibersihkan setelah sukses/batal; input password juga dibersihkan ketika route disembunyikan oleh cache Next.js. Label memakai ID unik agar halaman yang dicache tidak menimbulkan label ganda.
- Allowlist redirect pada formulir login kini menerima `/admin`.

## Aturan anggota dan migrasi

Terapkan `0015_new_white_tiger.sql` sebelum menjalankan versi ini. Readiness mensyaratkan fungsi penguncian baru. Migrasi menambah `classes.membership_locked`, mengisi lock untuk kelas yang sudah mulai/berpartisipasi, dan memasang guard database.

Predicate bersama memeriksa waktu PRE, pembelajaran, POST dan keberadaan attempt, learning session atau participation record. Pilihan kelas registrasi memakai predicate yang sama; server memeriksa kembali saat menyimpan. Jadwal masih berskala run sesuai struktur yang ada.

Trigger melindungi INSERT/UPDATE/DELETE enrollment, termasuk endpoint lama dan provisioning. Kelas asal maupun tujuan diperiksa pada perpindahan; kelas terkunci juga tidak boleh diubah kelompok atau dihapus anggotanya. Latch tidak dapat dibuka kembali. Aturan konfigurasi/jadwal immutable yang sudah ada tetap berlaku. Tidak ada endpoint perpindahan baru: layanan lama tetap menolak siswa yang sudah berada di kelas lain pada pelaksanaan sama.

Mutex transaksi PostgreSQL yang sama menserialisasi perubahan anggota dengan pencatatan awal aktivitas/jadwal. Jalur layanan yang sudah mengambil row lock mengambil mutex terlebih dahulu; trigger juga melindungi penulis SQL. Mutex ini bersifat global untuk operasi terkait, sehingga write bersamaan dapat menunggu singkat. Tidak mengunci setiap pembacaan dashboard atau setiap jawaban siswa. Disable/reset tetap tersedia setelah kelas terkunci dan tidak mengubah enrollment/hasil.

## Verifikasi

- Unit: 31 file, 167 tes lulus (`pnpm exec vitest run --maxWorkers=2`). Percobaan paralel awal mengalami dua timeout pada tes tooling/PDF; keduanya lulus ketika jumlah worker dibatasi.
- Integrasi akun: 12 tes lulus, termasuk pilihan kelas, endpoint anggota lama, penolakan perpindahan/penghapusan SQL, lock monotonik, rollback dan sesi tahap 3.
- Integrasi kelas: 7 tes lulus; ekspektasi penambahan setelah kegiatan dimulai diperbarui menjadi penolakan CLASS_LOCKED.
- Regresi Admin tahap 2: 8 tes lulus.
- Browser: guru, kelas, dan siswa dibuat melalui UI; siswa muncul pada anggota kelas; siswa dapat login dan guru hanya melihat kelas yang ditugaskan (akses kelas lain ditolak 404). Reset password, login dengan password baru, penonaktifan, pencegahan submit ganda, pencarian, navigasi Jadwal, Escape/fokus dialog, menu mobile dan lebar 390px diperiksa. Error GET 503 disimulasikan dan tombol Coba lagi berhasil memulihkan daftar. [Screenshot mobile](evidence/admin-stage4/mobile.png).

TypeScript, lint file yang diubah, dan `git diff --check` lulus. Server dev uji sempat dipulihkan dengan restart setelah sesi kerja terputus; seluruh pemeriksaan browser dilanjutkan sampai berhasil. Pengujian memakai Webpack dev, bukan build produksi.

Tes browser dapat diulang dengan cluster/database PostgreSQL+pgvector **kosong** bernama `flubot_test_*`, environment DEVELOPMENT dan AUTH_BASE_URL yang sama dengan server uji. `tests/support/admin-browser-seed.ts` menyiapkan Admin sintetis dan menolak database nonkosong. Setelah login sintetis, jalankan `tests/browser/admin-ui.js` lalu `tests/browser/admin-sessions.js` melalui playwright-cli. Skrip hanya untuk data sintetis terpisah; bukan jalur provisioning operasional.

Server/browser dan cluster PostgreSQL sintetis sudah dihentikan setelah verifikasi. Tidak ada deploy, commit atau migrasi database operasional. Jadwal per kelas tetap tahap berikutnya.
