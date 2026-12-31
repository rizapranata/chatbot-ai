# Verifikasi Admin tahap 6

Pengujian: 30 Desember 2026; finalisasi laporan: 31 Desember 2026 (WIB). Rujukan rancangan: [matriks tahap 1](../docs/admin-implementation-design.md), [rencana](../docs/prompt-plan-admin.md), serta laporan tahap 2–5 di `docs/`. Dokumen tahap 6 disimpan di `doct/` sesuai permintaan terbaru.

## Kesimpulan dan cakupan selesai

Integrasi layanan/API Admin, registrasi, kelas, jadwal, aktivitas siswa dan hasil staf berhasil diverifikasi dengan PostgreSQL 16 + pgvector pada cluster sementara terpisah. Hasil akhir: **179 tes unit dan 150 tes integrasi lulus**, lint tanpa error, typecheck lulus, build produksi **Webpack** lulus (45 halaman). Build default **Turbopack tidak lulus di environment ini** karena pembukaan port proses loader ditolak. Cluster PostgreSQL uji sudah dihentikan setelah verifikasi. Tidak ada deploy, migrasi produksi, perubahan database aplikasi, atau commit otomatis.

Klaim end-to-end pada laporan ini berarti request/response handler HTTP aplikasi dengan Better Auth, cookie sesi nyata dan database nyata; bukan browser yang terhubung ke server Next.js. Lompatan waktu PRE → belajar → POST pada tes alur memakai clock domain sintetis; autentikasi tetap menggunakan waktu nyata. Pengujian boundary waktu dan race database yang sesungguhnya tercakup pada suite jadwal kelas.

[Petunjuk operasional](admin-operation-guide.md) mencakup bootstrap interaktif tanpa kredensial nyata, registrasi guru/siswa, pilihan kelas, reset, penonaktifan, jadwal, lock keanggotaan, migrasi, backup dan batas rollback.

## Temuan dan perbaikan

1. **Impor fixture tidak lagi idempotent setelah guard keanggotaan.** `INSERT ... ON CONFLICT DO NOTHING` tetap menjalankan BEFORE INSERT; partisipasi fixture yang sudah ada menyebabkan replay enrollment ditolak. `scripts/fixtures.ts` kini mengambil mutex provisioning/keanggotaan dan tidak mencoba insert enrollment yang sudah ada. Tes database menjalankan impor dua kali dan membuktikan hasil tetap idempotent tanpa membuka kelas terkunci.
2. **Readiness belum memeriksa view pembelajaran kelas.** `src/server/db/readiness.ts` kini mensyaratkan `class_learning_configs`. Tes database menghapus view pada database sintetis, memverifikasi readiness menolak, memulihkan view, lalu memverifikasi readiness kembali berhasil.
3. **Setup integrasi lama mengasumsikan waktu global membuka akses kelas.** Suite konsumen lama diperbarui agar secara eksplisit memiliki jadwal kelas sintetis. Tes Admin/kegiatan memakai `classIds` dan `expectedRevisions`; kelas baru tetap diuji tidak mewarisi jadwal. Tes yang dahulu memindahkan kelompok/menambah peserta sesudah mulai diperbarui untuk menuntut penolakan, atau menyiapkan peserta sebelum mulai. Fixture monitoring menggunakan run/kelas baru, sehingga riwayat fixture dasar tidak diubah.
4. **Alur lintas tahap belum menjadi satu tes.** Suite Admin kini menghubungkan sesi bootstrap/login, registrasi guru melalui API Admin, pembuatan kelas melalui API, registrasi siswa, login guru/siswa, penjadwalan kelas melalui API, PRE lengkap, simpan bukti belajar, release guru, POST lengkap, ekspor dan perbandingan hasil tiga role. Registrasi setelah mulai dan akses akun dari guru/siswa juga ditolak.

Helper `tests/support/legacy-schedules.ts` hanya menerima nama database `flubot_test_*`. Ia menanam representasi historis parsial/overlap pada tes konsumen lama, dengan guard jadwal dinonaktifkan **hanya dalam transaksi setup** dan dipulihkan sebelum menguji perilaku. Helper ini bukan bukti bahwa jadwal historis dapat dibuat lewat API baru, bukan jalur migrasi operasional, dan bukan fallback pada aplikasi. Suite `class-schedules` menjalankan migrasi asli dari skema lama; helper mendeteksi tabel baru belum ada sehingga tidak dipakai untuk mengisi migrasi tersebut. Alur baru Admin memakai scheduler aktual, tanpa menonaktifkan guard.

## Alur lengkap dan bukti

| Langkah | Bukti aktual |
| --- | --- |
| Bootstrap → login Admin | Suite Admin: migrasi role lama, rollback bootstrap gagal, bootstrap paralel hanya satu berhasil, penutupan bootstrap walau Admin nonaktif, login cookie nyata dan redirect `/admin`. |
| Guru → kelas → siswa | Tes alur baru memakai handler akun/kelas aktual; username dan kredensial dibuat oleh layanan registrasi, siswa langsung mempunyai enrollment, sesi Admin tetap sama. |
| Jadwal kelas | API menerima pilihan kelas dan revision; sebelum pembukaan PRE, siswa ditolak. Suite jadwal menguji kelas berbeda waktu, batch atomik, kelas kosong/tanpa jadwal/lintas run, retry dan revision. |
| Siswa mengikuti kegiatan | PRE disimpan/navigasi/disubmit, sesi belajar dimulai dan bukti disimpan, guru merilis POST, POST disimpan/navigasi/disubmit. Tidak menyisipkan hasil akhir langsung dalam tes alur baru. |
| Guru memantau → hasil konsisten | ID attempt, status, isi hasil tes dan sesi belajar sama pada proyeksi guru, Peneliti dan Admin; ekspor CSV tes/ringkasan dan audit JSON mengembalikan 200; kelas milik guru lain 404. |
| Seluruh fitur Peneliti yang tersedia | Suite Admin mencakup dashboard, kelas, katalog, kesiapan, konfigurasi/jadwal, release, monitoring/identitas/catatan/ekspor, retrieval, unggah/review/publikasi/index/binding materi dan worker. Ownership retry job dan aktor nonaktif tetap dibatasi. |
| Reset, disable, transaksi dan audit | Suite akun: rollback kegagalan setiap bagian, username bersamaan, pencabutan sesi target, sesi Admin tetap, login bersamaan dengan reset, target role terbatas dan audit tidak memuat rahasia. |

## Matriks kemampuan final: guard, API dan SQL

A = Admin; P = Peneliti; G = Guru; S = Siswa. “Seluruh” tetap tunduk pada fixture, kesiapan, protokol, waktu dan ownership yang relevan. Tidak ditemukan literal RESEARCHER-only yang tersisa pada jalur penelitian server yang diaudit; `canManageResearch` digunakan untuk A/P, bukan mengubah identitas Admin.

| Kemampuan tahap 1 | Hak final | Guard/API dan batas data yang diperiksa | Bukti |
| --- | --- | --- | --- |
| Login, sesi, logout | A/P/G/S sendiri; signup publik ditutup | `/api/auth/*`, allowlist endpoint, resolusi domain enabled/fixture, `roleHome` | auth, admin, admin-accounts |
| Dashboard, run, kelas | A/P seluruh; G kelas sendiri; S enrollment sendiri | `/api/dashboard`, `/api/classes/[id]`, `services/dashboard`, `policies/scope`; kondisi boolean kemampuan A/P atau teacher FK/enrollment | auth, admin, classes |
| Buat kelas/persiapan run, tambah peserta | A/P; G/S ditolak | `/api/class-management`, guard mutasi `classActor`; teacher aktif, scope run/fixture, satu enrollment/run dan trigger lock | classes, activities, admin, admin-accounts |
| PRE/pertemuan/POST per kelas | A/P; G tidak mengubah jadwal dasar; S hanya akses sendiri | `/api/activities`, `requireResearcher`, `applyClassSchedule`; filter kelas dalam run, roster aktif, revision dan mutex | activities, class-schedules, admin |
| Release POST | A/P semua kelas; G kelas sendiri; S ditolak | `/api/posttest-schedules`, SQL `canManageResearch OR teacher_account_id`; rentang kelas dan release immutable | posttest, class-schedules, admin |
| Katalog/paket/protokol/kesiapan/salin kegiatan | A/P shared; G baca kesiapan kelasnya; S ditolak | katalog API, page/service readiness; filter run/kelas berdasarkan kemampuan atau teacher FK, instrumen hanya A/P | activities, research-protocol, development, admin |
| Unggah, review, publikasi, indeks/binding/job materi | A/P; G/S ditolak | `/api/research/materials`, guard management; worker membaca role/enabled aktual; retry job tetap milik aktor | material-management, admin |
| Pencarian materi | A/P scope penelitian; G run dengan kelas sendiri; S sesi/tahap/konsep sah | `/api/materials/search`; teacher FK, enrollment/account ID, `learningDialogueContext`, fixture index dan dokumen publik | materials, dialogue, development, admin |
| Monitoring, hasil, ringkasan, CSV/JSON | A/P seluruh; G kelas sendiri; S hasil sendiri | `/api/monitoring`; SQL scope kelas, pseudonim dan sanitasi ekspor; hasil pribadi melalui layanan asesmen/posttest | monitoring, admin, posttest |
| Roster dan pemetaan identitas | A/P; G/S ditolak pada API monitoring | `kind=roster/identities`, `participantRoster`, `identities`; account API juga menolak G membaca akun siswa | monitoring, admin, auth |
| Catatan teknis/observasi | A/P; G kelas sendiri; S ditolak | `kind=note`, `addNote`, scope kelas dan enrollment | monitoring, admin |
| Bantuan konseptual sebelum POST final | A/P; G hanya setelah POST final | guard jenis catatan dan status attempt, bukan sekadar menu | monitoring, admin |
| Mengerjakan tes/belajar/dialog/follow-up | S sendiri, gate domain; A/P/G tidak menyamar | `/api/assessments`, `/api/learning`, `/api/dialogue`, `/api/followups`, `/api/posttest-results`; role STUDENT, sesi, ownership, jadwal kelas | assessment, learning, dialogue, posttest, development, admin |
| Registrasi/reset/disable guru/siswa | Hanya A | `/api/admin/accounts[/id]`; `accountAdmin`, recheck Admin aktif saat write, SQL target hanya STUDENT/TEACHER, normalisasi username | admin-accounts, admin |
| Membuat Admin/Peneliti di formulir, signup publik | Tidak tersedia bagi semua role | schema registrasi strict hanya guru/siswa; bootstrap hanya trusted CLI; provisioning DEVELOPMENT tidak menerima ADMIN | admin, admin-accounts |

UI menggunakan komponen penelitian bersama (`RolePage`, workspace, kelas, readiness, monitoring) dan menu Admin mengarah ke `/peneliti/*`. Unit UI memverifikasi navigasi/kontrak. Catatan privasi: detail kelas guru masih dapat menampilkan username; larangan roster/pemetaan identitas monitoring bukan jaminan seluruh UI guru anonim.

## Hasil pemeriksaan akhir

Setiap suite integrasi dijalankan pada **database baru berbeda**, APP_MODE DEVELOPMENT, host loopback, bukan database aplikasi. Nama `flubot_test_*` dan pemeriksaan database kosong pada suite melindungi target. Semua kegagalan awal dianalisis dan hasil di bawah adalah eksekusi akhir setelah perbaikan yang relevan, bukan klaim seluruh percobaan pertama berhasil.

| Perintah | Hasil akhir |
| --- | --- |
| `pnpm lint` | Exit 0; 0 error, 3 warning `no-unused-expressions` pada skrip browser yang sudah ada: `browser-fast-save.js`, `chat-ui.js`, `class-schedules.js`. |
| `FLUBOT_VERIFY=1 pnpm typecheck` | Exit 0; route type generation dan TypeScript lulus. |
| `pnpm test --maxWorkers=2` | 32 file, 179 tes lulus. Worker dibatasi untuk kestabilan resource lokal. |
| `FLUBOT_VERIFY=1 pnpm build` | Gagal: loader CSS Turbopack gagal bind port (`Operation not permitted`). Percobaan izin tambahan memberi kegagalan yang sama. |
| `FLUBOT_VERIFY=1 pnpm build --webpack` | Exit 0; compile, TypeScript dan 45 halaman berhasil, termasuk pengulangan akhir sesudah perubahan readiness. Ini bukti Webpack, bukan kelulusan Turbopack. |
| `pnpm test:integration` | 6 lulus: migrasi/replay, fixture idempotent, constraint, koneksi gagal dan readiness view. |
| `pnpm test:auth` | 15 lulus. |
| `pnpm test:assessment` | 13 lulus. |
| `pnpm test:research-protocol` | 4 lulus. |
| `pnpm test:development` | 18 lulus. |
| `pnpm test:learning` | 10 lulus. |
| `pnpm test:materials` | 8 lulus. |
| `pnpm test:dialogue` | 8 lulus. |
| `pnpm test:posttest` | 5 lulus. |
| `pnpm test:monitoring` | 5 lulus. |
| `pnpm test:material-management` | 11 lulus. |
| `pnpm test:classes` | 7 lulus. |
| `pnpm test:activities` | 8 lulus. |
| `pnpm test:admin` | 9 lulus, termasuk alur lintas tahap baru. |
| `pnpm test:admin-accounts` | 12 lulus. |
| `pnpm test:class-schedules` | 11 lulus. |
| Backup/restore sintetis | `pg_dump -Fc` lalu `pg_restore --exit-on-error --no-owner` ke DB kosong berhasil; jumlah akun 17, jadwal 10, attempt 6, journal migrasi 17 sama. |
| `git diff --check` | Lulus. |

Untuk mengulang, siapkan PostgreSQL 16 + pgvector, buat database kosong baru per script, lalu berikan `APP_MODE=DEVELOPMENT` dan `DATABASE_URL` target uji secara eksplisit. Jangan menjalankan seluruh suite berurutan pada satu database yang sudah terisi; suite menolak kondisi tersebut. Script `test` tidak menjalankan integrasi secara otomatis. Build memakai `.next-verification` agar tidak mencampur output server development.

## Migrasi dengan data lama

- Suite Admin menerapkan migrasi sebelum role Admin, mengisi akun role STUDENT/TEACHER/RESEARCHER lama, lalu menjalankan migrasi sesungguhnya dan memeriksa identitas/role tetap serta enum baru tersedia. Replay tidak menggandakan data.
- Suite jadwal menerapkan skema sampai 0015, mengisi konfigurasi/jadwal/release/attempt lama sintetis, lalu menjalankan 0016 melalui migrator Drizzle. Tidak sekadar membuat skema final kosong.
- Kasus mencakup kelas lama kosong, PRE aktif, learning aktif, cutoff POST, konfigurasi parsial, overlap legacy dan transisi waktu. Timestamp, meeting windows, hasil/ID/deadline attempt dipertahankan. Kelas baru tidak memperoleh jadwal otomatis. Worker penutupan tes dan konteks worker dialog membaca batas yang konsisten.
- Backup/restore yang diuji adalah salinan database sintetis **sesudah** migrasi. Ini membuktikan alat dump/restore bekerja pada skema/pgvector tersebut; bukan bukti rollback versi aplikasi atau pemulihan snapshot sebelum migrasi.
- Tidak ada migrasi baru atau down migration ditambahkan. Migrasi 0014–0016 memerlukan backup untuk kembali; penjelasan lengkap terdapat pada panduan operasi.

## Risiko tersisa, tidak dijalankan, dan tindak lanjut

1. **Build default Turbopack terblokir environment.** Jalankan ulang pada host yang mengizinkan port loader sebelum menyatakan bundler default siap. Webpack lulus sebagai alternatif yang diuji. Kandidat feedback Next.js: panic saat bind port ditolak; hanya draft untuk review pengguna, bukan pengiriman otomatis.
2. **Browser/HTTP server nyata tidak diuji ulang pada tahap 6.** Tidak ada server Next.js uji yang dioperasikan untuk suite browser atau `pnpm test:auth:http`; bukti tahap 4–5 bersifat historis, tidak dihitung sebagai kelulusan browser tahap ini. Jalankan smoke browser terhadap build akhir pada database sintetis: bootstrap CLI interaktif, login, form guru/kelas/siswa/jadwal, reset/disable, keyboard dan 390 px. Tes unit UI serta handler HTTP tidak menggantikan pemeriksaan routing/hydration browser ini.
3. **Provider model live, load/soak dan recovery seluruh worker tidak dijalankan.** Suite memakai provider deterministik sintetis; tidak ada klaim tentang mutu konten ilmiah, inferensi Ollama live, latency produksi atau throughput mutex global. Uji operasional provider/worker dengan environment yang disetujui tetap diperlukan.
4. **RESEARCH belum dapat diaktifkan.** Gate DEVELOPMENT/DRAFT, evaluator/konten yang belum siap, dan protokol tidak dilonggarkan. Bootstrap RESEARCH tidak membuat seluruh runtime siap produksi. Runner migrasi produksi dan prosedur pemulihan Admin tambahan belum tersedia.
5. **Rollback langsung tidak didukung.** Rehearsal cutover app/worker/storage dari backup sebelum migrasi belum dijalankan. Jadwal kelas yang berbeda tidak dapat digabung balik secara aman; lindungi backup dan rencanakan rekonsiliasi write setelah backup sebelum perubahan operasional.
6. **Batas produk yang tetap:** tidak ada wajib ganti password pertama, re-enable, pemindahan anggota otomatis atau pembuatan Admin/Peneliti melalui UI. Nonaktifkan guru dengan mempertimbangkan akses semua siswa kelasnya. Kelas kosong/tanpa jadwal dapat mempertahankan pelaksanaan sebagai belum selesai.

Perubahan dalam cakupan sudah diverifikasi pada lapisan layanan/API dan database. Penerimaan browser serta build Turbopack tetap dicatat terbuka; laporan ini tidak menyatakan seluruh jalur produksi lulus.
