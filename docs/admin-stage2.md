# Tahap 2 — Fondasi Admin dan akses penelitian bersama

Tanggal: 27 Desember 2026. Cakupan: role Admin, bootstrap pertama, beranda/navigasi, serta pewarisan akses Peneliti. Tahap registrasi/pengelolaan akun dan jadwal kelas belum diimplementasikan.

## Perubahan

- `ADMIN` ditambahkan pada enum database melalui `drizzle/0014_admin_role.sql` beserta journal/snapshot, kontrak Zod/TypeScript, validasi identitas dan `roleHome.ADMIN = /admin`. Readiness database mensyaratkan enum baru agar aplikasi menolak schema yang belum dimigrasikan.
- `src/features/auth/capabilities.ts` menyediakan `canManageResearch` untuk Admin/Peneliti dan `canAdministerAccounts` hanya untuk Admin. Identitas sesi, DTO dan audit tetap menyatakan Admin sebagai Admin.
- Beranda `/admin` menggunakan `StatusPanel` global dan menaut ke halaman penelitian yang sama. Shell menampilkan identitas/menu Admin. Tidak ada salinan implementasi kelas, jadwal, monitoring, materi atau kesiapan. Tidak ada tautan ke formulir akun yang belum tersedia.
- Guard halaman penelitian, class manager, workspace hasil/jadwal/status bahan, materi, readiness, dan RolePage menerima kemampuan penelitian. Halaman guru/siswa tetap mempunyai batas role semula.
- Layanan activities, classes, monitoring, readiness, assessment schedule, material management, scope account/class dan dashboard menerima kemampuan bersama. SQL kelas/monitoring/readiness/release menggunakan boolean kemampuan yang dihitung server, bukan flag request. Query runs dan katalog instrumen juga tersedia bagi Admin.
- Worker materi membaca role aktor dari database lalu memeriksa kemampuan/enablement. Marker publikasi Admin memakai awalan `admin`; marker Peneliti lama tetap `researcher`. Retry masih dibatasi pemilik job. Audit mutasi Admin memakai `ADMIN_UI`, bukan `RESEARCHER_UI`.
- `src/server/auth/bootstrap-admin.ts` dan `scripts/bootstrap-admin.ts` menyediakan bootstrap operator tersendiri; provisioning DEVELOPMENT lama tidak diperluas dan tidak menerima role Admin.

## Batas yang dipertahankan

Admin tidak boleh mengerjakan attempt atau sesi siswa, membuka data melalui identitas palsu, melewati validasi instrumen, kelompok protokol, fixture, deadline, kesiapan, atau kepemilikan job. Registrasi publik tetap ditutup pada wrapper HTTP dan hook Better Auth. Tidak ada endpoint bootstrap ataupun promosi role melalui form.

Hak Peneliti tidak dikurangi. Guru tetap hanya melihat kelas yang ditugaskan dan tidak memperoleh roster/pemetaan identitas monitoring, administrasi akun, mutasi kelas, atau authoring materi. Guru masih dapat membuka POST kelasnya dengan gate lama. Pembatasan DEVELOPMENT pada authoring/kegiatan dan ketidaksiapan runtime RESEARCH tidak dihapus.

Role Admin tidak berarti layanan pengelolaan akun tahap 3 sudah tersedia. Penguncian anggota dan pemisahan waktu per kelas tetap tahap berikutnya menurut rancangan tahap 1.

## Bootstrap Admin pertama

Prasyarat:

1. Operator mempunyai akses resmi ke deployment dan database tujuan, dependency aplikasi termasuk `tsx`, konfigurasi autentikasi yang benar, dan terminal interaktif. Gunakan jalur rahasia deployment untuk menyediakan environment; jangan memasukkan kredensial ke argumen shell atau dokumen.
2. Database sudah dimigrasikan sampai `0014_admin_role`, mempunyai marker `database_environment` yang cocok dengan `APP_MODE`, dan lolos readiness. URL autentikasi harus HTTPS dalam mode RESEARCH. Bootstrap tidak membuat database, memigrasikan schema, mengganti mode, atau mengaktifkan penelitian.
3. Verifikasi target database secara independen sebelum menjalankan command. Script meminta operator mengetik nama database tujuan; ia tidak mencetak connection string. Jangan menjalankan terhadap database yang targetnya belum dipastikan.

Jalankan dari akar proyek pada lingkungan operator yang sudah dikonfigurasi:

```sh
pnpm auth:bootstrap-admin
```

Script meminta konfirmasi nama database, nama Admin, username, password dan pengulangan password. Password tidak ditampilkan, tidak diterima melalui argumen/file/environment khusus password, dan tidak dicetak pada hasil/error. Username mengikuti normalisasi login; password sepanjang 12–128 karakter mengikuti kebijakan library. Tidak ada username/password bawaan.

Bootstrap membuat akun non-fixture baru; tidak mengubah akun lama menjadi Admin. Akun domain, auth user, credential dan audit dibuat dalam satu transaksi dengan advisory lock bersama provisioning. Kegagalan membatalkan semuanya. `autoSignIn:false` berarti tidak ada sesi baru otomatis; operator login melalui aplikasi setelah sukses dan diarahkan ke `/admin`.

Jika account Admin sudah ada, termasuk nonaktif, atau receipt `ADMIN_BOOTSTRAPPED` sudah tercatat, command menolak. Dua request paralel hanya menghasilkan satu Admin. Ini bukan alat reset password, pemulihan Admin nonaktif, atau pembuatan Admin kedua. Jangan menghapus receipt atau melonggarkan guard untuk menjalankan ulang. Error yang sengaja generik tidak memuat input atau exception library mentah.

Audit bootstrap berisi channel operator, aksi, subjectId, mode dan waktu; tidak memuat nama/password/hash/token atau isi request. Semua kegagalan harus diperiksa lewat status target dan konfigurasi yang aman, bukan dengan menambahkan log rahasia.

## Migrasi dan batas rollback

Migrasi 0014 hanya menambahkan nilai enum Admin. Tidak mengubah role atau data akun lama, jadwal, enrollment, hasil maupun trigger protokol. Terapkan lewat runner migrasi yang disetujui sebelum menjalankan versi aplikasi ini.

`pnpm db:migrate` yang sudah ada tetap khusus DEVELOPMENT lokal. Tahap ini tidak menyediakan runner migrasi produksi atau menghapus guard runner tersebut. Untuk deployment lain, penerapan migration chain/journal oleh operator resmi merupakan prasyarat bootstrap; tidak ada migrasi produksi yang dijalankan pada pekerjaan ini.

Penambahan enum tidak mempunyai down migration sederhana. Setelah akun Admin dipakai, rollback aplikasi ke versi yang tidak mengenal Admin tidak aman. Pilih perbaikan maju atau rollback terencana beserta backup dan penilaian dampak; jangan mengubah Admin menjadi Peneliti diam-diam.

## Verifikasi

| Pemeriksaan | Hasil |
| --- | --- |
| `pnpm test` | 31 file, 167 pengujian lulus; termasuk 10 pengujian baru kemampuan/UI bersama |
| `pnpm test:admin` dengan environment database uji kosong | 8 pengujian integrasi lulus pada PostgreSQL/pgvector terpisah dengan data sintetis |
| Migrasi upgrade | Rantai migrasi sampai 0013, insert STUDENT/TEACHER/RESEARCHER lama, lalu 0014; data tetap identik dan menjalankan migrator lagi tidak menduplikasi perubahan |
| Bootstrap server | Rollback setelah auth dibuat tetapi insert domain gagal; bootstrap bersamaan; mode RESEARCH/HTTPS yang marker-nya cocok; penolakan ulang setelah Admin dinonaktifkan; tidak membuat sesi otomatis |
| Bootstrap CLI interaktif | Berhasil pada database uji baru, lima prompt selesai, password tidak di-echo; percobaan bootstrap ulang ditolak dengan error generik. Raw mode/listener dipasang sebelum prompt untuk mencegah balapan input cepat |
| Smoke test server Next.js hasil build | Login HTTP nyata mengembalikan `/admin` dan identity ADMIN; 7 halaman beranda/penelitian serta 5 endpoint read berhasil diakses. Server dihentikan sesudah uji |
| Login dan batas akses | Login nyata Better Auth menghasilkan redirect `/admin` dan identity ADMIN; endpoint auth publik tetap tertutup; fixture Admin ditolak dalam RESEARCH; sesi akun disabled ditolak |
| Kesetaraan data/aksi penelitian | Admin dan Peneliti membaca scope lintas kelas, katalog/readiness, roster/identitas, monitoring/ekspor; Admin membuat kelas/peserta/kegiatan, dan release POST tetap dapat dipakai Peneliti/guru sesuai scope |
| Materi/worker | Admin unggah PDF sintetis, review, publikasi, pemulihan job publikasi, indeks dengan provider sintetis, binding dan retrieval; Peneliti tetap diterima; retry job orang lain dan actor disabled ditolak |
| `pnpm lint` | 0 error; 2 warning lama `no-unused-expressions` pada `docs/evidence/research-protocol/browser-fast-save.js` dan `tests/browser/chat-ui.js` |
| `pnpm typecheck` dan pemeriksaan TypeScript setelah perubahan terakhir | Lulus |
| Build standar Turbopack | Gagal saat helper CSS mencoba bind port dengan `Operation not permitted`; retry dengan izin lebih luas memberi hasil sama |
| `FLUBOT_VERIFY=1 … pnpm exec next build --webpack` | Lulus kompilasi, TypeScript, prerender dan build; `/admin` masuk route output |

Build Webpack merupakan pemeriksaan pembanding tanpa perubahan konfigurasi bundler proyek; bukan bukti bahwa kegagalan Turbopack sudah diperbaiki atau bahwa rendering CSS antarbundler identik. Tidak dilakukan uji browser interaktif/visual responsif atau uji model Ollama nyata. Provider embedding pada uji materi bersifat sintetis. Pengujian ini tidak menyatakan runtime RESEARCH operasional sudah siap.

Untuk mengulang integrasi, gunakan database **kosong** dengan nama `flubot_test_*`, mode DEVELOPMENT dan target loopback yang benar, lalu `pnpm test:admin`. Suite menolak database nonkosong; jangan memakai akun/database nyata. Uji mode RESEARCH hanya mengubah marker pada database uji sementara dan mengembalikannya, bukan pada database operasional.

## Inventaris file

- Fondasi: `src/features/auth/{contracts,capabilities,role-page}`, `src/server/auth/{identity,bootstrap-admin}`, `src/server/db/{schema,readiness}`, migrasi/journal/snapshot 0014, `scripts/bootstrap-admin.ts`, `package.json`.
- UI bersama: `src/app/(dashboard)/admin/page.tsx`, halaman materi Peneliti, `features/classes/page`, `features/dashboard/shell`, `features/researcher/workspace-page`, `features/run-readiness/{page,panel}`.
- Layanan/query/worker: `server/{activities/service,assessment/schedule,classes/service,monitoring/service,run-readiness/service,services/dashboard,policies/scope,materials/management,materials/management-worker,materials/management-contracts,materials/retrieval}`.
- Verifikasi: `tests/admin-ui.test.tsx`, `tests/admin.integration.test.ts`, `vitest.admin.config.mts`, dokumen ini. Dokumen tahap 1 dan rencana pengguna dipertahankan.

Container PostgreSQL pengujian beserta database sintetis dan server smoke test sudah dihentikan/dihapus. Tidak ada deploy, migrasi database operasional, pembuatan akun nyata, atau commit otomatis.
