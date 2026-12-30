# Tahap 5 — Jadwal per kelas

Implementasi 29–30 Desember 2026. Tidak mengubah hasil, identitas enrollment, atau konfigurasi instrumen/protokol yang sudah tersimpan.

## Model dan konsumen

`class_schedules` menyimpan PRE, rentang belajar/pertemuan, POST, revision, provenance legacy, dan aktor per kelas dengan FK komposit kelas/pelaksanaan. `class_assessment_configs` dan `class_learning_configs` menggabungkan konten bersama dengan waktu kelas. Tidak ada fallback waktu konfigurasi run untuk akses kegiatan. Kolom waktu konfigurasi lama tetap menjadi arsip dan input kompatibilitas impor, bukan pemberian akses.

Konsumen yang dialihkan: daftar/mulai tes dan deadline baru; konteks pembelajaran/investigasi/material retrieval; konteks enqueue dan validasi commit worker dialog melalui `learningDialogueContext`; daftar pembelajaran termasuk jeda pertemuan; pembukaan POST; kesiapan Admin/Peneliti/guru; pemilihan pelaksanaan aktif/opsi kelas; monitoring serta metadata CSV/JSON. Worker penutupan tes tetap menggunakan deadline attempt yang sudah dipin, termasuk attempt sebelum migrasi. Follow-up tetap menggunakan durasi paketnya sendiri.

POST rencana kelas menghentikan pembelajaran. `posttest_releases` hanya memberi akses dalam subset rentang POST tersebut; tidak memperpanjang belajar. Guru tetap hanya dapat merilis kelasnya. Admin dan Peneliti memakai layanan bersama. Release identik dapat diulang; setelah release, jadwal kelas tidak dapat diganti.

## Form dan transaksi

Halaman `/peneliti/jadwal` juga tersedia bagi Admin. Form menampilkan nama kelas, guru, jumlah anggota aktif dan nama peserta dari server. Pilih satu atau beberapa kelas pada pelaksanaan yang sedang dipersiapkan. Semua waktu UI dalam WIB; API ISO ber-offset; penyimpanan PostgreSQL `timestamptz`.

Payload berisi `classIds` unik dan `expectedRevisions` (0 untuk kelas tanpa jadwal), waktu, serta `requestId`. Validasi mencakup pelaksanaan yang sama, guru siap, peserta aktif, kesesuaian fixture, instrumen/paket/protokol, urutan PRE → pertemuan → POST, durasi, waktu mendatang, penguncian dan revision. Batch invalid di-rollback seluruhnya. Kelas tidak dipilih tidak berubah. Retry sukses dengan request dan aktor sama mengembalikan receipt yang sama; input berbeda konflik.

Konfigurasi awal dibuat dalam transaksi yang sama dengan jadwal kelas terpilih. Pengaturan kelas berikutnya memakai konfigurasi run yang sama. Kelas kosong tidak bisa menerima jadwal baru; kelas kosong legacy tetap dipertahankan.

## Keanggotaan dan konkurensi

Mutex database yang sudah diperkenalkan pada tahap 3 dipertahankan. Transaksi layanan mengambil advisory lock provisioning `872110`, lalu membership `872111`, sebelum mengambil lock enrollment/attempt/session. Writer konfigurasi, registrasi, jadwal, release dan trigger SQL memakai membership mutex yang sama. Ini sengaja mengutamakan kebenaran dengan serialisasi transaksi pendek; bukan optimasi throughput per kelas.

Predicate penguncian kini memakai waktu kelas, latch `membership_locked`, attempt tes, sesi belajar (termasuk investigasi/dialog/tindak lanjut yang bergantung pada riwayat tersebut), dan row partisipasi walaupun timestamp null. Jadwal tidak boleh dipindah ke masa depan untuk membuka anggota kembali. Mutasi enrollment yang sudah memiliki catatan monitoring/identitas ditolak. Tidak ada pemindahan/penghapusan hasil historis. Sebelum mulai, anggota baru yang sah mengikuti jadwal kelas; setelah mulai, seluruh kelas terkunci.

## Migrasi dan operasi

Migrasi `0016_previous_mimic.sql` hanya menyalin jadwal untuk kelas yang sudah ada saat migrasi. Timestamp, null/konfigurasi parsial, meeting windows, release, ID config, attempt, hasil dan deadline lama dipertahankan. Release di luar kelas/run/rentang yang benar menghentikan migrasi; tidak diperluas diam-diam. Tidak ada trigger pewarisan jadwal untuk kelas baru.

Hentikan writer/worker saat cutover, ambil backup, jalankan migrasi terkontrol, lalu jalankan versi aplikasi ini bersama worker. Jangan menjalankan aplikasi lama setelah jadwal antarkelas berbeda: aplikasi lama masih membaca waktu global. Rollback memerlukan restore terkoordinasi atau perbaikan maju, bukan penggabungan jadwal.

CLI impor/configure lama menyiapkan konten dan tidak lagi membuka akses kelas secara implisit. Untuk penjadwalan eksplisit, gunakan UI atau `pnpm classes:schedule` dengan JSON stdin `{ "actorId": "...", "schedule": { ... } }`. `schedule` memakai kontrak `CreateActivity`: targetRunId, classIds, expectedRevisions, requestId dan konfigurasi/waktu yang sama dengan form. Aktor harus Admin/Peneliti aktif. CLI memakai validasi dan transaksi layanan UI. Fixture/trial yang dahulu hanya membuat konfigurasi global harus menyiapkan jadwal kelas secara eksplisit; jangan menambahkan fallback untuk membuat fixture lama lolos.

## Verifikasi

Suite khusus: `pnpm test:class-schedules` dengan database PostgreSQL+pgvector **kosong** bernama `flubot_test_*`. Suite memasang skema sebelum cutover, membuat data legacy sintetis, lalu menjalankan migrasi sesungguhnya. Akun/rahasia nyata tidak dipakai. Hasil final pemeriksaan dicatat setelah seluruh verifikasi selesai.

Hasil verifikasi akhir:

- 32 berkas unit, 179 tes lulus.
- 11 tes integrasi jadwal kelas lulus pada database PostgreSQL+pgvector terisolasi: batch atomik/idempotensi, beda waktu, kelas kosong/tanpa jadwal/lintas run, nonanggota, konflik revision, penempatan sebelum/sesudah lock, start bersamaan dengan reschedule/registrasi, partisipasi null, migrasi legacy parsial/aktif, release guru, serta cutoff sesi belajar dan konteks worker.
- Browser Admin: simpan dua kelas melalui form, kelas lain identik, WIB tersimpan benar, keyboard berfungsi, tidak ada overflow horizontal pada 390 px. Skrip: `tests/browser/class-schedules.js`; bukti: `docs/evidence/admin-stage5/mobile.png`.
- Typecheck lulus. Lint tanpa error; dua warning lama pada skrip browser di luar perubahan ini.
- Build produksi `FLUBOT_VERIFY=1 pnpm build` lulus, termasuk TypeScript dan 45 halaman. Dua warning tracing filesystem pada modul penyimpanan materi yang tidak diubah. Build awal pada output default terkena kegagalan izin port loader Turbopack; build output verifikasi terpisah berhasil.
- `git diff --check` bersih. Perubahan pengguna yang sudah ada pada presentasi tes siswa dipertahankan.

Sesuai arahan lanjutan, tidak menambah tes lagi setelah verifikasi tersebut. Tidak menjalankan seluruh suite integrasi lama, deploy, commit, atau migrasi database utama. Migrasi yang dijalankan hanya pada database uji kosong/legacy sintetis. Penerapan pada database operasional tetap memerlukan cutover dengan backup seperti langkah di atas.
