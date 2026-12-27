# Prompt plan: Admin, registrasi akun, kelas, dan jadwal

Status: rencana implementasi; dokumen ini tidak mengubah perilaku aplikasi.

## Tujuan dan keputusan produk

- Tambahkan role `ADMIN` sebagai role tersendiri.
- Admin memiliki **seluruh kewenangan RESEARCHER**, termasuk konfigurasi instrumen/protokol, materi, pelaksanaan, monitoring, hasil, dan analisis yang sudah tersedia. Admin juga mengelola akun guru/siswa, kelas, dan jadwal.
- Pertahankan role `RESEARCHER` beserta kewenangannya yang sudah ada. Penambahan Admin tidak boleh mengurangi akses Peneliti.
- Registrasi guru dan siswa dilakukan melalui halaman Admin. Registrasi publik tetap ditutup.
- Registrasi siswa wajib memilih kelas. Akun, kredensial, dan keanggotaan kelas harus tersimpan secara atomik.
- Admin pertama dibuat melalui mekanisme bootstrap satu kali yang aman. Operasional pembuatan guru/siswa berikutnya tidak memerlukan perubahan kode atau script manual.
- Pembuatan jadwal harus menggunakan pilihan kelas dan menampilkan peserta yang berasal dari relasi kelas, tanpa meminta username siswa satu per satu.
- Untuk tahap awal, gunakan kelas dalam pelaksanaan penelitian yang sudah ada. Kelas sekolah lintas tahun/lintas penelitian berada di luar cakupan.
- Pertahankan aturan kelompok penelitian dan pemisahan data fixture dengan data nyata. Admin tetap mengikuti validasi protokol, kesiapan, dan siklus kegiatan yang berlaku.
- Penambahan atau perpindahan anggota kelas setelah kegiatan dimulai perlu dibatasi agar hasil historis tetap konsisten.

## Cara menggunakan dokumen

Jalankan prompt umum bersama satu prompt tahap secara berurutan. Selesaikan dan verifikasi satu tahap sebelum lanjut ke tahap berikutnya. Jika memakai percakapan baru, sertakan dokumen ini dan minta agen membaca hasil implementasi tahap sebelumnya.

Dokumen ini adalah rencana, bukan bukti bahwa suatu fitur sudah diterapkan. Setelah setiap tahap, catat file yang berubah, keputusan, verifikasi yang dijalankan, serta pekerjaan yang masih tersisa. Jangan menandai selesai jika pemeriksaan penting terblokir.

## Prompt umum untuk setiap tahap

```text
Baca AGENTS.md dan doct/prompt-plan-admin.md. Kerjakan hanya tahap yang disebutkan dalam permintaan ini.

Sebelum menulis kode Next.js, baca panduan yang relevan di node_modules/next/dist/docs/ sesuai instruksi proyek. Periksa implementasi aktual; referensi dalam rencana ini adalah titik awal, bukan asumsi bahwa kode tidak berubah.

Pertahankan perubahan pengguna dan hindari refactor di luar kebutuhan tahap. Jangan mencetak, menyalin, atau menyimpan password, token, maupun isi file akun nyata ke log atau dokumentasi. Gunakan data sintetis untuk pengujian.

ADMIN wajib memiliki seluruh kewenangan RESEARCHER, ditambah administrasi akun, kelas, dan jadwal. Terapkan otorisasi pada server dan batas data query, bukan hanya pada tampilan menu. Hak ini tidak boleh melewati validasi protokol, fixture, kepemilikan data yang relevan, atau kesiapan kegiatan.

Registrasi publik tetap ditutup. Jangan memberikan kemampuan membuat Admin atau Peneliti melalui formulir registrasi siswa/guru. Jangan mengganti sesi Admin menjadi sesi akun yang baru dibuat.

Jalankan pemeriksaan yang relevan terhadap perubahan. Laporkan hasil sebenarnya dan keterbatasannya. Jangan melakukan deploy, menjalankan migrasi pada database produksi, atau commit otomatis.
```

## Tahap 1 — Audit dan rancangan teknis

```text
Lakukan audit untuk implementasi Admin tanpa mengubah kode aplikasi. Simpan hasil ke doct/admin-implementation-design.md.

Telusuri:
1. Definisi role, identitas, login, redirect, layout, navigasi, dan seluruh pemeriksaan akses RESEARCHER/TEACHER/STUDENT, termasuk SQL, worker, serta constraint database.
2. Pembuatan akun dan kredensial, pembatasan DEVELOPMENT, transaksi, audit, fixture, serta penonaktifan akun/sesi.
3. Relasi accounts, classes, enrollments, research_runs, guru kelas, dan partisipasi siswa.
4. Jadwal PRE, pertemuan pembelajaran, POST, pembukaan posttest per kelas, dan semua pemeriksaan waktu di server.
5. Referensi konfigurasi penelitian yang masih memiliki satu jadwal untuk seluruh penelitian, termasuk laporan dan worker yang mengonsumsinya.

Titik awal: src/features/auth/contracts.ts, src/server/auth/, src/server/db/schema.ts, src/server/classes/, src/features/classes/, src/server/activities/, src/features/researcher/, src/server/assessment/schedule.ts, dan layanan monitoring.

Hasilkan matriks kemampuan per role dan inventaris lokasi yang harus berubah. Nyatakan bahwa Admin mewarisi seluruh kemampuan Peneliti, sedangkan Peneliti mempertahankan akses lama. Tentukan cara berbagi UI dan layanan agar implementasi Peneliti tidak disalin menjadi cabang terpisah.

Rancang jadwal dengan cakupan kelas: setiap kelas dapat memiliki waktu berbeda; satu formulir dapat menerapkan waktu yang sama ke beberapa kelas. Pisahkan konfigurasi instrumen penelitian dari waktu pelaksanaan kelas. Tentukan kebijakan transisi untuk jadwal lama dan pembukaan posttest agar tidak ada dua sumber waktu yang bertentangan.

Rancang aturan anggota: sebelum kegiatan dimulai, anggota aktif kelas mengikuti jadwal kelas; setelah ada kegiatan yang dimulai atau attempt/partisipasi tercatat, perubahan anggota ditolak untuk tahap awal. Tentukan pemicu penguncian yang tepat berdasarkan seluruh jenis aktivitas aktual, beserta perlindungan terhadap request bersamaan.

Jangan memperkenalkan snapshot peserta atau tabel kelas sekolah baru tanpa kebutuhan yang terbukti. Jika ada konflik dengan protokol penelitian yang ada, dokumentasikan konflik dan keputusan yang perlu dikonfirmasi sebelum mengimplementasikan bagian yang bergantung padanya.
```

Kriteria selesai: rancangan memetakan seluruh akses Peneliti, cakupan jadwal, transaksi registrasi, kompatibilitas data lama, dan batas keanggotaan kelas.

## Tahap 2 — Fondasi role Admin dan pewarisan akses Peneliti

```text
Implementasikan tahap 2 berdasarkan rancangan tahap 1.

Tambahkan ADMIN pada skema database, migrasi, tipe, kontrak, identitas, redirect login, dan navigasi. Buat beranda /admin serta akses Admin ke seluruh fitur Peneliti melalui komponen dan layanan bersama.

Gunakan pemeriksaan kemampuan yang jelas, misalnya kemampuan menjalankan fitur penelitian untuk ADMIN dan RESEARCHER, serta kemampuan administrasi akun khusus ADMIN. Jangan menyamarkan identitas Admin menjadi RESEARCHER atau menggunakan perbandingan urutan role.

Audit setiap pemeriksaan role dan filter query. Menambah ADMIN pada guard saja tidak cukup jika query masih hanya mengizinkan RESEARCHER melihat seluruh kelas atau penelitian. Pastikan UI tidak menampilkan tautan yang kemudian menolak Admin.

Siapkan bootstrap Admin pertama yang terdokumentasi, dapat digunakan pada lingkungan tujuan secara sah, tidak memakai kredensial bawaan, dan tidak membuka registrasi publik. Jangan sekadar menghapus pembatasan DEVELOPMENT pada layanan provisioning lama. Pertahankan pemisahan fixture dan data nyata.

Uji Admin dapat masuk dan mengakses kemampuan Peneliti yang terinventarisasi, Peneliti tetap dapat mengakses fitur lama, dan siswa/guru tidak memperoleh akses baru. Verifikasi migrasi pada database pengujian, termasuk data yang telah memiliki role lama.
```

Kriteria selesai: Admin memiliki akses Peneliti secara menyeluruh pada UI, API, dan data; bootstrap tersedia; batas akses role lain tetap benar.

## Tahap 3 — Layanan registrasi dan pengelolaan akun oleh Admin

```text
Implementasikan layanan server dan API administrasi akun khusus ADMIN.

Registrasi guru memerlukan nama, username, dan password awal. Registrasi siswa memerlukan field tersebut serta classId. Simpan nama pada struktur profil yang sesuai dengan autentikasi yang sudah ada. Validasi username unik dengan normalisasi yang konsisten dan gunakan mekanisme hashing library autentikasi yang sudah digunakan.

Validasi kelas, pelaksanaan penelitian, guru aktif, kelompok sesuai protokol, dan status keanggotaan sebelum registrasi siswa. Pilihan kelompok harus mengikuti rancangan penelitian, bukan keputusan bebas pada form siswa. Pertahankan aturan satu kelas per siswa per pelaksanaan penelitian.

Pastikan pembuatan akun domain, kredensial autentikasi, enrollment, dan audit berada dalam satu transaksi yang benar-benar atomik. Uji rollback bila salah satu langkah gagal serta benturan username/request bersamaan. Jangan mengambil jalan pintas dengan membuka endpoint sign-up publik atau memanggil provisioning CLI yang khusus DEVELOPMENT dari route handler.

Sediakan daftar akun dengan pencarian/paginasi, detail aman, penonaktifan, dan reset password oleh Admin. Penonaktifan dan reset password harus membatalkan sesi yang relevan. Tidak ada penghapusan permanen akun yang memiliki riwayat penelitian. Batasi target pengelolaan akun pada siswa/guru untuk tahap ini.

Catat aktor Admin, aksi, target, dan waktu pada audit tanpa password, hash, token, atau isi request sensitif. Tetapkan mekanisme penyerahan password awal dan reset yang aman; jangan menyimpan password plaintext atau menampilkannya kembali pada daftar/detail akun.

Uji akses tanpa login, akses dari Peneliti/guru/siswa, classId tidak sah, duplikasi username, kelas terkunci, kegagalan parsial, sesi Admin yang tetap aktif, dan pencabutan sesi target.
```

Kriteria selesai: registrasi dan pengelolaan akun bekerja melalui API Admin, dengan transaksi dan batas akses yang terverifikasi.

## Tahap 4 — Antarmuka Admin untuk akun dan kelas

```text
Implementasikan halaman Admin menggunakan layanan tahap 3 dan pola UI proyek.

Sediakan menu Akun guru, Akun siswa, Kelas, Jadwal, serta akses ke seluruh fitur Peneliti. Form siswa wajib memilih kelas dan menampilkan guru serta jumlah anggota sebagai konteks. Kelas harus dipilih dari data server yang memenuhi syarat; jangan meminta pengguna mengetik ID teknis.

Jika belum ada guru atau kelas, tampilkan langkah yang jelas untuk membuatnya. Alur operasional: daftar guru → buat kelas/pilih guru → daftar siswa/pilih kelas → atur jadwal.

Gunakan pengelolaan kelas bersama yang sudah ada. Admin dapat membuat kelas, melihat anggota, dan mengelola penempatan siswa sesuai aturan. Pertahankan akses Peneliti yang sudah tersedia. Terapkan aturan penguncian keanggotaan pada seluruh jalur penambahan/perpindahan anggota, termasuk endpoint lama.

Sediakan feedback validasi, status penyimpanan, pencegahan submit ganda, pencarian, paginasi, serta tampilan kosong dan gagal. Sediakan tindakan reset password dan penonaktifan dengan konfirmasi yang menyebut akun sasaran.

Verifikasi alur dari browser dengan data sintetis: Admin membuat guru, kelas, dan siswa; siswa langsung muncul sebagai anggota kelas dan dapat login; guru hanya melihat kelas yang ditugaskan. Periksa navigasi, keyboard, dan tampilan layar kecil.
```

Kriteria selesai: pendaftaran guru/siswa dan penempatan kelas dapat dilakukan sepenuhnya melalui UI Admin tanpa script manual.

## Tahap 5 — Jadwal berbasis pilihan kelas

```text
Implementasikan rancangan jadwal kelas dari tahap 1. Baca kembali seluruh konsumen jadwal sebelum mengubah skema.

Form jadwal Admin harus memilih satu atau beberapa kelas dalam pelaksanaan penelitian yang sama, menampilkan guru, jumlah anggota, serta ringkasan peserta. Username tidak menjadi input penentuan peserta. Terapkan waktu yang diisi ke kelas terpilih secara atomik; kelas yang tidak dipilih tidak ikut berubah.

Gunakan konfigurasi instrumen/protokol penelitian yang sama, tetapi simpan cakupan waktu pelaksanaan per kelas sesuai rancangan. Sesuaikan PRE, pertemuan, POST, pembukaan posttest, pemeriksaan akses siswa, tampilan guru/Peneliti/Admin, worker, monitoring, dan laporan yang bergantung pada jadwal.

Pertahankan aturan urutan kegiatan, zona waktu WIB pada UI, penyimpanan waktu yang konsisten, dan validasi kesiapan penelitian. Selaraskan pembukaan posttest per kelas dengan jadwal baru agar waktu akses tidak ambigu. Pertahankan kewenangan Peneliti dan guru yang sudah ada dalam batas cakupannya.

Migrasikan jadwal lama dengan hasil akses dan waktu yang tetap setara untuk kelas lama. Jika kelas dibuat setelah migrasi, jadwal tidak boleh diwarisi secara tidak sengaja. Hindari fallback yang diam-diam memberikan akses kelas yang belum dijadwalkan.

Terapkan kebijakan anggota kelas dan penguncian tahap 1 pada server, termasuk request bersamaan antara perubahan anggota, perubahan jadwal, dan mulai tes. Jangan mengubah riwayat hasil atau penempatan siswa secara retroaktif.

Uji dua kelas dengan waktu berbeda, beberapa kelas dengan waktu yang sama, kelas tanpa jadwal, kelas kosong, kelas milik pelaksanaan lain, siswa nonanggota, perubahan anggota sebelum/sesudah penguncian, dan jadwal lama setelah migrasi.
```

Kriteria selesai: jadwal dan akses kegiatan mengikuti kelas yang dipilih, semua konsumen waktu konsisten, dan data lama tetap dapat digunakan.

## Tahap 6 — Verifikasi menyeluruh dan panduan operasional

```text
Lakukan verifikasi integrasi seluruh tahap. Perbaiki temuan dalam cakupan fitur ini.

Uji alur lengkap: bootstrap Admin → login → registrasi guru → membuat kelas → registrasi siswa ke kelas → jadwal kelas → siswa mengikuti kegiatan → guru memantau → Admin memakai seluruh fitur Peneliti → hasil tampil konsisten.

Periksa kembali matriks kemampuan tahap 1 terhadap implementasi final, termasuk API dan filter SQL. Verifikasi Peneliti tidak kehilangan fitur, siswa/guru tidak mendapat akses administrasi, dan Admin tetap tunduk pada validasi protokol.

Jalankan lint, typecheck, build, dan suite pengujian yang relevan mengikuti scripts proyek serta kebutuhan environment. Verifikasi migrasi menggunakan database uji berisi data lama. Laporkan pengujian yang tidak dapat dijalankan dan penyebabnya; jangan menyatakan lolos tanpa bukti.

Simpan panduan ke doct/admin-operation-guide.md: cara bootstrap tanpa menulis kredensial nyata, alur registrasi, pemilihan kelas, reset password, penonaktifan, aturan jadwal, batas perubahan anggota, dan langkah migrasi/rollback yang benar-benar didukung. Tandai migrasi yang tidak dapat dibatalkan langsung dan jelaskan kebutuhan backup.

Simpan hasil akhir ke doct/admin-verification.md berisi cakupan yang selesai, pemeriksaan beserta hasilnya, risiko tersisa, dan tindak lanjut. Jangan melakukan deploy atau migrasi produksi.
```

Kriteria selesai: alur lengkap terverifikasi, kesetaraan akses Admin–Peneliti terbukti, dan panduan operasional tersedia.

## Di luar cakupan awal

- Registrasi publik atau pembuatan Admin/Peneliti melalui form siswa/guru.
- Impor akun massal dari CSV/Excel.
- Kelas sekolah lintas tahun, banyak sekolah, atau multi-tenant.
- Banyak guru dalam satu kelas apabila model saat ini hanya memiliki satu guru penanggung jawab.
- Perpindahan peserta setelah kegiatan dimulai dan rekonstruksi riwayat keanggotaan.
- Penghapusan permanen hasil penelitian atau perubahan protokol ilmiah tanpa keputusan eksplisit.
