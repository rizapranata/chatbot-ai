# Audit dan rancangan implementasi Admin

Tanggal: 27 Desember 2026 (Asia/Jakarta). Status: **tahap 1, audit kode dan rancangan; belum implementasi**.

## 1. Ruang lingkup dan sumber

Audit membaca `AGENTS.md`, rencana `prompt-plan-admin.md`, dan implementasi aktual dalam `src/`, `scripts/`, `drizzle/`, serta pengujian terkait. Rencana dibaca dari `docs/prompt-plan-admin.md` pada awal audit; pada pemeriksaan akhir file pengguna tersebut berada di `doct/prompt-plan-admin.md` dan tidak diubah atau dipindahkan oleh audit ini. Sesuai koreksi pengguna, hasil audit dan dokumen pendukung tahap berikutnya disimpan di `docs/`, bukan `doct/`.

Panduan lokal Next.js yang diperiksa: `node_modules/next/dist/docs/01-app/02-guides/authentication.md` (khususnya authorization, DAL, layout, Route Handlers) dan `data-security.md`. Otorisasi harus dekat dengan sumber data; layout/menu bukan batas keamanan. Tidak ada kode Next.js atau kode aplikasi yang ditulis pada tahap ini. Audit tidak membaca file akun nyata, environment rahasia, ataupun isi database operasional.

**Keputusan dasar: Admin mewarisi seluruh kemampuan Peneliti; Peneliti mempertahankan akses lamanya.** Pewarisan berlaku pada halaman, endpoint, layanan, SQL, ekspor, dan worker. Identitas Admin tetap `ADMIN`, tidak disamarkan menjadi `RESEARCHER`. Hak tersebut tidak melewati kepemilikan pekerjaan, protokol, fixture, kesiapan instrumen, atau aturan waktu.

## 2. Temuan utama implementasi aktual

1. `ADMIN` belum ada pada tipe `Role`, `roleHome`, maupun enum PostgreSQL `account_role`. Menambah menu saja tidak cukup: SQL kelas, monitoring, kesiapan, pembukaan POST, dan worker materi masih mengenali `RESEARCHER` secara literal.
2. Pembuatan akun hanya tersedia lewat trusted operator CLI, `auth/provision.ts`; dibatasi database DEVELOPMENT lokal. Tidak ditemukan layanan administrasi penonaktifan/reset password. `enabled` sudah diperiksa saat resolusi identitas, tetapi belum ada operasi atomik penonaktifan dan pencabutan seluruh sesi target.
3. Kelas sudah berada dalam suatu `research_run`, mempunyai satu guru, dan enrollment menyimpan kelompok penelitian. Tidak diperlukan tabel kelas sekolah atau snapshot peserta baru.
4. `assessment_configs` menyatukan instrumen/durasi dengan waktu PRE/POST per run; `learning_configs` menyatukan paket dengan rentang/pertemuan per run. `posttest_releases` menambahkan jendela POST per kelas, harus berada dalam jendela POST run.
5. `addParticipants` memakai transaksi dan unique constraint, tetapi tidak memeriksa waktu mulai maupun riwayat aktivitas. Lock kelasnya `FOR SHARE`, sedangkan mulai tes mengunci enrollment; keduanya belum menjadi mutex bersama untuk pembekuan anggota.
6. Runtime penelitian belum aktif: constraint run hanya menerima `DRAFT`; beberapa layanan dan worker masih DEVELOPMENT-only. Admin tidak menjadi cara membuka runtime RESEARCH yang belum siap.
7. Jadwal/config/release lama dilindungi trigger immutable. Pemisahan waktu memerlukan migrasi terencana, bukan UPDATE biasa terhadap konfigurasi lama.

## 3. Matriks kemampuan

Tabel berikut adalah target. Kolom Peneliti/Guru/Siswa mempertahankan perilaku yang sudah ada beserta pembatasannya; kolom Admin adalah tambahan yang belum tersedia. “Seluruh” berarti cakupan Peneliti saat ini, tetap dengan validasi domain. Batas DEVELOPMENT yang sekarang berlaku tetap berlaku sampai ada keputusan aktivasi terpisah.

| Kemampuan | Admin | Peneliti | Guru | Siswa |
| --- | --- | --- | --- | --- |
| Login, sesi sendiri, logout | Ya | Ya | Ya | Ya |
| Dashboard penelitian, daftar run/kelas | Seluruh | Seluruh | Kelas yang ditugaskan | Keanggotaan sendiri |
| Membuat kelas/run persiapan, memilih guru, menambah siswa tersedia | Ya | Tetap ya | Tidak | Tidak |
| Mengatur PRE, pertemuan, POST | Ya, per kelas | Tetap ya, memakai layanan kelas yang sama | Tidak untuk jadwal dasar | Baca jadwal sendiri |
| Membuka POST dalam rentang yang disetujui | Seluruh kelas | Seluruh kelas | Kelas yang ditugaskan | Tidak |
| Katalog, konfigurasi/paket/protokol, kesiapan, salin kegiatan | Sama dengan Peneliti | Tetap tersedia sesuai jalur aktual | Baca kesiapan terkait | Tidak |
| Unggah/review/publikasi materi, indeks, binding, job | Sama dengan Peneliti | Tetap tersedia | Tidak | Tidak |
| Pencarian materi | Scope Peneliti | Scope Peneliti | Run dengan kelas sendiri | Tahap/konsep/sesi sendiri yang diizinkan |
| Monitoring, hasil, ringkasan, ekspor CSV dan audit JSON | Seluruh | Seluruh | Kelas sendiri, pseudonim | Hasil/progres/riwayat sendiri |
| Roster username, pemetaan identitas peserta | Ya | Ya | Tidak melalui API roster/identitas monitoring | Tidak |
| Catatan teknis/observasi | Ya | Ya | Kelas sendiri | Tidak |
| Catatan bantuan konseptual sebelum POST final | Ya | Ya | Tidak; sesudah POST final diperbolehkan | Tidak |
| Mengerjakan PRE/POST, belajar/investigasi/dialog, follow-up | Tidak menyamar sebagai siswa | Tidak | Tidak | Hanya milik sendiri dan memenuhi gate |
| Membuat akun guru/siswa, reset password, menonaktifkan | Ya, target hanya guru/siswa | Tidak | Tidak | Tidak |
| Membuat Admin/Peneliti dari formulir akun | Tidak | Tidak | Tidak | Tidak |
| Registrasi publik | Ditutup | Ditutup | Ditutup | Ditutup |

Catatan: impor instrumen/paket baru dan konfigurasi dialog tertentu masih prosedur operator CLI, bukan kemampuan web Peneliti yang sudah selesai. Pewarisan tidak boleh diklaim sebagai editor instrumen baru atau aktivasi RESEARCH. Guru masih dapat melihat username pada detail kelas melalui layanan kelas saat ini; jangan menyatakan seluruh UI guru sudah anonim. Pseudonimisasi berlaku terutama pada monitoring/ekspor dan larangan pemetaan identitas di layanan terkait.

## 4. Inventaris akses dan perubahan

Semua path di bawah relatif terhadap akar repository. Lokasi yang disebut “pertahankan” tetap perlu verifikasi regresi, bukan penggantian literal role secara massal.

| Lokasi | Implementasi/batas aktual | Kebutuhan tahap berikutnya |
| --- | --- | --- |
| `src/features/auth/contracts.ts`; `src/server/db/schema.ts` | Tiga role, redirect `/siswa`, `/guru`, `/peneliti` | Tambah `ADMIN`, `/admin`, migrasi enum additive; jangan edit migrasi historis |
| `src/server/auth/{factory,runtime,current,identity,http}.ts` | Better Auth; domain role dari accounts; cache cookie mati; sesi 1 jam; `connection()`/headers runtime | Pertahankan session nyata, enabled, fixture, origin, throttle; redirect Admin dan DTO aman |
| `src/features/auth/{login-form,role-page,session-controls}.tsx`; `src/app/{page.tsx,(auth)/login/page.tsx}` | Redirect dan render berbasis role; RolePage membandingkan role persis | Uji login/logout semua role; ubah hanya cabang penelitian agar menerima kemampuan bersama |
| `src/app/(dashboard)/layout.tsx`; `src/features/dashboard/{shell,nav-icon}.tsx` | Shell authenticated; label/menu/href berbasis role | Beranda dan menu administrasi; label Admin eksplisit; tidak menjadikan layout satu-satunya guard |
| `src/features/researcher/workspace-page.tsx` | Guard identitas dan `data.role` persis RESEARCHER | Guard kemampuan penelitian, data tetap menyatakan role asli |
| `src/features/classes/{page,manager,presentation}.tsx` | Page role persis; manager memakai flag researcher/href penelitian | Reuse untuk Admin/Peneliti; kemampuan dan base path sebagai parameter |
| `src/features/run-readiness/{page,panel,teacher-readiness,package-preparation,dialogue-preparation}.tsx` | Role union guru/peneliti; tombol khusus Peneliti | Reuse dan perluas kemampuan tanpa mengubah scope guru |
| `src/app/(dashboard)/peneliti/**` | Kelas, jadwal, hasil, materi, konfigurasi, status-bahan; banyak URL lama hanya redirect | Admin boleh masuk halaman penelitian bersama; URL lama Peneliti tetap bekerja |
| `src/app/(dashboard)/guru/**`, `siswa/**` | Guard role spesifik, kepemilikan aktivitas | Pertahankan; Admin tidak mendapat identitas/attempt siswa |
| `src/server/policies/scope.ts` | Peneliti mendapat scope kelas/akun luas; guru berdasarkan teacher FK; siswa enrollment | Kemampuan penelitian untuk Admin/Peneliti; tetap conceal out-of-scope |
| `src/server/services/{access,dashboard}.ts` | Runs hanya RESEARCHER; guru dibatasi; account DTO aman | Perluas query runs, cek scope eksplisit; pertahankan larangan guru membaca akun peserta lewat account API |
| `src/server/classes/{service,http,current-research}.ts` | Guard mutasi Peneliti; SQL list/detail hanya RESEARCHER atau guru pemilik; jadwal global menentukan expired/current | Perluas guard dan SQL; validasi kelas aktif/fixture/guru; lock anggota; status berbasis kelas |
| `src/server/activities/{service,http}.ts` | `requireResearcher`, DEVELOPMENT lokal, config/run atomik, idempotensi actor/request | Shared capability; pisahkan persiapan konten dari assignment waktu kelas; audit role aktor |
| `src/server/run-readiness/{service,core,policy}.ts` | SQL scope RESEARCHER; instrumen hanya Peneliti; readiness/waktu per run | Pisah readiness konten run dan readiness kelas; aggregate tanpa satu waktu global |
| `src/server/assessment/schedule.ts` | Guard guru/peneliti dan SQL RESEARCHER; lock kelas; release immutable/idempotent | Admin/Peneliti scope penuh, guru tetap scope sendiri; rujuk jadwal POST kelas |
| `src/server/monitoring/{service,http,export}.ts` | Staff menolak siswa, SQL kelas RESEARCHER/guru, roster dan identities khusus Peneliti | Allowlist eksplisit Admin/Peneliti/guru; perluas roster/identities; jadwal kelas pada laporan; tetap pemetaan identitas terpisah |
| `src/features/monitoring/{panel,session-detail,test-summary,download}.tsx` | UI bersama hasil/pantau/catatan/ekspor | Reuse; kemampuan penelitian untuk Admin; jangan menggandakan panel |
| `src/server/materials/{management,management-http,management-worker}.ts` | Guard Peneliti, DEVELOPMENT, SQL worker role RESEARCHER; retry milik actor | Perluas role web DAN worker; pertahankan actor ownership, review/version/fixture; marker audit jangan menyatakan Admin sebagai Peneliti |
| `src/server/materials/retrieval.ts` | Cabang guru/siswa; role selain keduanya implicit staff; gate RESEARCH mensyaratkan ACTIVE | Jadikan izin penelitian eksplisit; jangan longgarkan gate ACTIVE/fixture; waktu siswa lewat learning context |
| `src/server/auth/student-access.ts`; `src/server/services/{student-concepts,learning-history}.ts` | Siswa, akun/guru aktif, enrollment dan session | Pertahankan role/ownership; gunakan resolver jadwal ketika relevan pada ringkasan siswa |
| `src/server/{assessment,learning,dialogue}/*http.ts`; `src/app/api/**/route.ts` | HTTP menuju layanan, origin/readJson/no-store | Pertahankan batas; verifikasi semua endpoint langsung, bukan hanya menu |
| `src/proxy.ts`; `src/server/policies/access.ts`; `src/app/api/[...path]/route.ts` | Proxy kosong dengan matcher dashboard; catch-all menolak endpoint belum ada | Jangan mengandalkan proxy; registrasi publik/catch-all tetap tertutup |
| `src/server/auth/provision.ts`; `src/server/learning/development.ts`; `scripts/{provision,development-configure,prepare-assessment-trial,prepare-chat-trial}.ts` | Jalur CLI/trial provisioning, enrollment, kelas | Tetap DEVELOPMENT-only; gunakan primitive transaksi/lock yang sama jika menulis ke model baru |
| `src/server/db/{auth-schema,schema,assessment-schema,learning-schema,posttest-schema,readiness}.ts`; `drizzle/*.sql` | FK/enum/unique/check dan trigger immutable | Migrasi additive role/jadwal/lock/audit; cek readiness schema; uji trigger SQL, bukan hanya model Drizzle |

Route penelitian aktual: `/peneliti` → `/peneliti/kelas`; `kegiatan` dan `pelaksanaan` → `jadwal`; `peserta` → `hasil`; `pantau` dan `sesi` → `kelas`. Halaman detail kelas menggabungkan bagian monitoring. Jangan membangun ulang halaman terpisah berdasarkan nama route lama.

Endpoint yang harus masuk matriks uji: `/api/auth/{session,sign-in/username,sign-out}`, `/api/dashboard`, `/api/accounts/[id]`, `/api/classes/[id]`, `/api/class-management` dan `/[id]`, `/api/activities`, `/api/posttest-schedules`, `/api/monitoring` (view/tests/summary/audit/roster/identities/note), `/api/research/materials` (termasuk jobs/pdf), `/api/materials/search`, `/api/assessments`, `/api/learning`, `/api/dialogue`, `/api/posttest-results`, `/api/followups`. API administrasi akun baru harus terpisah, misalnya `/api/admin/accounts`, bukan memperluas sign-up publik.

### Berbagi UI dan layanan

Tambahkan helper kemampuan kecil: `canManageResearch(ADMIN|RESEARCHER)`, `canAdministerAccounts(ADMIN)`, dan staff allowlist. Query memakai nilai kemampuan yang dihitung server atau predicate SQL ekuivalen yang terpusat; jangan menerima flag kemampuan dari body/header. `Identity.role` tetap asli, termasuk audit dan job. Guard layanan tetap diperlukan walaupun route memeriksa role.

Pilih perubahan minimum: `/admin` menjadi beranda akun/kelas/jadwal dan menaut ke fitur `/peneliti/*` yang guard-nya menerima kemampuan penelitian. Bila diperlukan route `/admin/kelas` atau `/admin/jadwal`, wrapper tipis memanggil page/manager yang sama dengan parameter navigasi. Tidak ada salinan subtree bisnis Peneliti. Researcher URL/fitur lama tetap tersedia.

Inventaris komponen global saat audit: hanya `src/components/status-panel.tsx`. Reuse status panel jika cocok; reuse `ClassManager`, `ResearchSchedulePage`, `ScheduleDateTime`, `PosttestSchedule`, `MonitoringPanel`, panel kesiapan, manager materi, shell dan ikon fitur yang sudah ada. Belum ada manager akun global; komponen akun baru baru dibutuhkan tahap 4. Periksa ulang inventaris sebelum membuat komponen, karena implementasi dapat berubah.

## 5. Akun, kredensial, transaksi dan audit

### Kondisi sekarang

`accounts` menyimpan UUID domain, username unik ternormalisasi, role, enabled, fixture, dan `auth_user_id` unik nullable. `auth_user.name` sudah tersedia; provisioning sekarang mengisinya dengan username. Kredensial dan sesi berada pada `auth_credential` dan `auth_session`, bukan accounts. Nama akun untuk registrasi disimpan pada `auth_user.name`; `participant_identities` tetap pemetaan identitas penelitian per enrollment, bukan profil akun universal. Jangan otomatis menyalin nama akun ke ekspor pseudonim.

`provisionAccount` melakukan transaksi Drizzle, advisory lock `872110`, domain account, enrollment, Better Auth `createAuth(tx, ..., true).api.signUpEmail`, mapping auth, dan audit sukses. `autoSignIn:false` sudah tepat. Student membutuhkan assignment; akun lama tanpa kredensial bisa di-upgrade tetapi akun berkredensial tidak ditimpa. `requireDevelopmentDatabase` mensyaratkan mode DEVELOPMENT, host loopback, dan nama DB development/test; `verifyDatabase` mencocokkan mode database. Tidak boleh sekadar menghapus guard ini untuk route Admin.

Auth HTTP hanya mengizinkan login/logout/session. Hook library juga membatasi request HTTP login/logout. Normalisasi username trim/lowercase plus regex dan unique index; password tidak dinormalisasi. Detail rahasia tidak masuk DTO. `provisioning_audits` append-only, channel default CLI, subject/action/fixture/details/time; audit UI saat ini membawa actorId di details. Belum ada actor FK khusus pada audit tersebut.

### Rancangan registrasi server khusus Admin

1. Resolusi sesi dan kemampuan Admin dari database; origin tepat, input strict dan size bound. Role target allowlist `TEACHER|STUDENT`; siswa wajib `classId`; nama/username/password awal wajib. Jangan percaya group, fixture, runId atau role admin yang dikirim klien.
2. Satu transaksi dan satu koneksi untuk seluruh operasi. Reuse mekanisme Better Auth yang menerima transaction-bound adapter; jangan memanggil auth runtime global atau pool lain di dalam transaksi. Hashing melalui library autentikasi yang sudah dipakai, bukan algoritme baru.
3. Kunci target kelas/guru dan username sesuai urutan lock yang konsisten; periksa ulang Admin masih aktif, kelas/run valid, guru aktif dan berkredensial, fixture kompatibel, serta predicate anggota belum terkunci. Group diturunkan dari protokol. Per run hanya satu enrollment siswa.
4. Tulis accounts, auth user/name, credential, auth mapping, enrollment siswa, audit aktor/aksi/target/waktu, kemudian commit. Unique domain username dan auth username menjadi pertahanan terhadap request bersamaan. Kesalahan mana pun rollback semuanya, termasuk audit sukses.
5. Response hanya DTO aman. Tidak memanggil handler HTTP sign-up, tidak meneruskan cookie baru, tidak mengubah sesi Admin. Idempotency receipt bila dipakai hanya menyimpan actor/request/target dan metadata aman; jangan menyimpan request atau fingerprint password.

Layanan registrasi operasional baru boleh memakai environment yang sah setelah memeriksa schema/mode dan kebijakan fixture; ia bukan wrapper CLI DEVELOPMENT. Ini tidak memberi izin menjalankan tes/pembelajaran pada mode RESEARCH yang masih diblokir.

Reset password dan disable: target hanya siswa/guru; kunci account, perbarui hash lewat fasilitas library atau `enabled=false`, hapus semua `auth_session` target dalam transaksi yang sama, catat audit aman. Pertahankan enrollment/hasil. Tidak ada hard delete atau promosi role. Serialisasikan login/penerbitan sesi dengan reset/disable agar login yang sedang berjalan tidak meninggalkan sesi pasca-reset; periksa kembali enabled/versi kredensial atau gunakan lock penerbitan sesi yang sama. Uji juga worker dialog yang sedang berjalan dan siswa yang memegang identitas lama. Menonaktifkan akun merupakan pencabutan akses keamanan, bukan penghapusan keanggotaan historis.

Password awal/reset ditetapkan Admin melalui field rahasia dan disampaikan langsung lewat kanal privat yang disepakati pengguna operasional; tidak dikembalikan lagi lewat daftar/detail atau disimpan plaintext. Hilangkan dari state form setelah sukses; jangan log body, hash, token, cookie, atau error library mentah. Audit cukup actorId/actorRole, action, targetId, class/run bila relevan, waktu, request receipt nonrahasia. Pemilihan kanal penyerahan operasional perlu disepakati sebelum fitur digunakan; jangan otomatis mengirim pesan.

Bootstrap Admin pertama: command khusus operator, input rahasia interaktif tanpa echo/argumen shell, bukan form siswa/guru; periksa mode/schema, transaksi dan lock global, tolak jika Admin sudah pernah dibootstrap (termasuk Admin nonaktif). Buat non-fixture sesuai lingkungan sah, tanpa kredensial default, tanpa sesi otomatis, audit tanpa rahasia. Akses operator DB adalah prasyarat; pemulihan Admin nonaktif bukan alasan menjalankan ulang bootstrap. Uji rollback dan dua bootstrap paralel. Tidak ada bootstrap yang dijalankan pada audit ini.

## 6. Model data dan constraint yang dipertahankan

| Relasi | Fakta dan implikasi |
| --- | --- |
| `research_runs → classes` | Satu run banyak kelas; code kelas unik per run; status run hanya DRAFT; protocol version dipin oleh trigger |
| `accounts(TEACHER) → classes.teacher_account_id` | Satu guru per kelas; FK accounts tidak membuktikan role/enabled/kredensial, sehingga server tetap harus mengecek |
| `accounts(STUDENT) → enrollments → classes` | Unik `(account_id,research_run_id)`; FK komposit `(class_id,research_run_id)` mencegah kelas lintas run; group ada di enrollment |
| `enrollments → participation_sessions` | Maksimum satu per enrollment, FK komposit run; timestamp boleh null; bukan bukti PRE/learning selesai |
| `enrollments → assessment_attempts` | Maksimum satu PRE dan satu POST; origin, deadline, scoring/protocol/order dan hasil final dilindungi trigger |
| `enrollments → learning_sessions → learning_events/dialogue_turns` | Satu learning session; referensi PRE/config; plan/origin immutable; aktivitas investigasi disimpan dalam state/events, bukan tabel peserta lain |
| `assessment_attempts(POST) → followup_attempts` | Satu follow-up per konsep; deadline dan final result immutable |
| `enrollments → monitoring_notes/participant_identities` | Audit/pemetaan berdasarkan enrollment; mutasi enrollment setelah aktivitas dapat mengubah arti laporan historis |

`drizzle/0000_smiling_shriek.sql` menetapkan enum/constraint dasar; `0002_empty_imperial_guard.sql` menjaga instrumen/config/attempt; `0003_medical_obadiah_stane.sql` menjaga scoring version; `0004_married_umar.sql` menjaga learning config/event/origin; `0005_next_vertigo.sql` menjaga materi/index/binding/audit; `0006_icy_cassandra_nova.sql` menjaga config/turn dialog; `0007_strange_longshot.sql` menjaga release/package/treatment snapshot/follow-up; `0011_noisy_sinister_six.sql` menjaga provisioning audit; `0012_ancient_mystique.sql` menjaga protocol/order dan hanya menerima enrollment non-fixture EXPERIMENTAL untuk protokol yang disahkan. Jangan mengedit snapshot/migrasi historis untuk menambahkan role.

Belum ditemukan constraint database yang mengunci keanggotaan berdasarkan aktivitas atau waktu. Fixture harus konsisten pada account, guru, kelas, enrollment, run dan bahan. Jangan menambah pengecualian Admin terhadap trigger kelompok. Snapshot treatment yang **sudah ada** pada attempt POST tetap dipertahankan; itu bukan alasan memperkenalkan snapshot roster baru.

## 7. Jadwal aktual dan seluruh kelompok konsumen

| Konsumen | Waktu/gate saat ini | Perubahan yang diperlukan |
| --- | --- | --- |
| `assessment/service.ts`: start/list | Config run PRE/POST, POST harus memiliki release kelas, PRE final sebelum POST; deadline = minimum mulai + durasi dan tutup efektif | Join enrollment→kelas→jadwal; satu resolver waktu; jangan mengubah deadline attempt lama |
| `assessment/service.ts`: access/commands/expire/closeDueAttempts | Ownership/session dan deadline attempt; worker menyelesaikan OPEN yang deadline lewat | Tetap deadline tersimpan, bukan hitung ulang berdasarkan jadwal yang baru |
| `assessment/schedule.ts`, `posttest-schema.ts` | Release kelas subset POST run, immutable, retry sama sukses; release berbeda konflik | Subset POST kelas, actor/guru scope sama, resolver tunggal |
| `learning/service.ts`: context/start/access/commands/dialogueContext | PRE final/plan, EXPERIMENTAL, rentang learning, `insideMeeting`, cutoff pembukaan POST config meski release lebih lambat | Waktu per kelas untuk semua jalur termasuk investigasi/lanjutan sesi |
| `learning/service.ts`: listLearning | Ringkasan awal menggunakan rentang learning/global POST; query tidak mengambil meeting_windows | Satukan semantik list dan aksi, khususnya jeda antarpertemuan; daftar tidak boleh menjadi otoritas akses |
| `dialogue/service.ts`, `dialogue/worker.ts` | Learning context pada enqueue dan sebelum commit worker; validitas sesi, revision, lease/queue expiry | Resolver kelas digunakan pada kedua pemeriksaan; response terlambat tidak menulis setelah tutup |
| `materials/retrieval.ts` | Siswa melalui learning context/stage; guru via run kelas | Pewarisan waktu kelas lewat context, pertahankan scope dan tahap |
| `assessment/posttest.ts` | POST final milik siswa, kategori MSC, paket/sumber; follow-up memakai durasi paket sendiri | Pertahankan follow-up di luar jendela POST; jangan menambah cutoff baru tanpa keputusan protokol |
| `scripts/assessment-worker.ts` | Memanggil closeDueAttempts dan closeDueFollowups tiap tick; tidak memakai satu jadwal run langsung | Uji deadline lama/baru tetap identik; tidak perlu replika resolver global |
| `scripts/dialogue-worker.ts`; `src/server/dialogue/worker.ts` | Worker memakai learning context secara tidak langsung | Uji dua kelas berbeda waktu serta sesi dicabut saat job berlangsung |
| `scripts/materials-worker.ts`; `materials/management-worker.ts` | Bukan konsumen waktu kelas; guard role actor job relevan | Uji Admin dan Peneliti diterima, enabled/ownership tetap |
| `activities/service.ts`; `features/{activities,researcher}/*` | Membuat config dan waktu bersama; currentResearchSchedule satu PRE/POST/meetings; status per run | Konfigurasi konten bersama + daftar jadwal per kelas; hilangkan asumsi satu waktu dari kontrak/manager/defaults |
| `classes/{current-research,service}.ts` | Run terbaru belum POST expired, scheduled jika config ada; opsi/create kelas ditolak jika ada config expired | Gunakan status kelas; jangan satu kelas selesai membuat kelas lain hilang; kelas baru tanpa jadwal |
| `run-readiness/{core,policy,service}.ts`; UI readiness | Readiness konten dan ordered windows tercampur per run | Pisah pemeriksaan konten dan waktu kelas; readiness per kelas dan ringkasan jumlah kelas siap |
| `monitoring/service.ts` | Ekspor/metadata membaca rentang learning run dan release kelas, payload konfigurasi | Sertakan classId, runId, PRE/meetings/POST rencana dan akses efektif; payload bukan otoritas jadwal |
| `monitoring/export.ts`; UI monitoring/teacher results | Ekspor hasil/deadline serta ringkasan sumber monitoring | Konsistensi metadata kelas, hasil historis tidak dihitung ulang |
| `services/{dashboard,student-concepts,learning-history}.ts` | Konsumen turunan list assessment/learning dan riwayat | Uji jadwal/reason/detail dan akses historis konsisten |
| `assessment/admin.ts`, `learning/admin.ts`, `dialogue/{admin,configuration}.ts`, `assessment/posttest-content.ts` | Jalur konfigurasi/CLI dan dependensi config run | Pemisahan instrumen/paket dari waktu; tetap validasi konten/reference; jangan fallback ke waktu lama |
| `scripts/{assessment,development-configure,prepare-assessment-trial,prepare-chat-trial,dialogue-configure}.ts`; fixture/verify terkait | Jalur pembuat konfigurasi/kelas atau konsumen konfigurasi lewat helper | Adaptasi input eksplisit kelas bila menjadwalkan; fixture sintetis dan upgrade test disesuaikan |

Clock otoritatif aktivitas berasal dari PostgreSQL `clock_timestamp()`; bandingkan setelah lock, memakai interval `[opens_at, closes_at)`. Session/worker juga memakai expiry, lease dan `Date.now()` untuk timeout teknis; jangan menggantinya dengan waktu kalender kegiatan. UI menggunakan Asia/Jakarta/WIB, API ISO datetime dengan offset, penyimpanan `timestamptz`. Tidak boleh mengandalkan timezone browser/host.

## 8. Rancangan jadwal kelas

### Struktur dan satu otoritas waktu

Pertahankan config instrumen `assessment_configs` unik run/fase (instrumen, durasi, draft consent) dan `learning_configs` unik run (paket), beserta referensi existing attempt/session. Waktu pelaksanaan dipindah secara logis ke struktur baru **`class_schedules`**, satu row per kelas: classId PK/FK, runId dengan FK komposit ke classes, preOpens/preCloses, learningOpens/learningCloses, meetingWindows, postOpens/postCloses, revision, created/updatedBy dan timestamps. Rentang learning diperlukan untuk kompatibilitas legacy dengan meetingWindows null; untuk jadwal baru rentang diturunkan dari pertemuan pertama/terakhir. Ini tabel waktu kelas penelitian yang sudah ada, bukan kelas sekolah baru.

Jadwal parsial legacy dapat direpresentasikan sebagai pasangan waktu nullable; pasangan harus sama-sama terisi atau null. Kesiapan tetap false bila komponen wajib hilang. Jadwal baru melalui UI harus lengkap. Check waktu tutup > buka; validasi pertemuan/protokol di layanan dan perlindungan DB yang sesuai. Seluruh join tetap membuktikan kelas dan config berasal dari run yang sama.

`posttest_releases` tetap merupakan **otorisasi pembukaan dalam jadwal**, bukan jadwal dasar alternatif. Tautkan release ke POST kelas/config run yang cocok. Waktu rencana POST dan cutoff learning hanya dari `class_schedules.postOpens`; waktu akses POST berasal dari release yang merupakan subset jadwal kelas. Resolver tunggal menghasilkan `plannedPost`, `effectivePost` (null bila belum released), `learningCutoff`, dan reason. Semua aksi/list/worker/laporan menggunakan definisi ini. Tidak ada fallback ke `assessment_configs.opens_at`/`learning_configs.opens_at` setelah cutover.

Pembedaan rencana dan release diperlukan untuk mempertahankan perilaku lama: menunda release tidak boleh memperpanjang learning. Release baru harus berada dalam POST kelas dan belum berakhir; setelah ada release, perubahan jadwal terkait ditolak. Guru tetap boleh membuka kelasnya setelah anggota terkunci—penguncian anggota bukan larangan release pertama. Retry release identik sukses, perubahan release konflik sesuai perilaku lama. Tidak otomatis release saat Admin mengisi jadwal.

### Form beberapa kelas dan transaksi

Pilih run dan satu/beberapa kelas dari server; tampilkan nama kelas, guru, jumlah anggota aktif dan ringkasan peserta dari enrollment. Tidak meminta username satu per satu. Payload berisi classIds unik, waktu, expected revision per kelas, requestId; group/anggota bukan input jadwal. Semua kelas harus satu run, scope sah, fixture konsisten, guru siap, konten siap, dan mempunyai peserta aktif. Kelas kosong boleh dibuat/disiapkan tetapi ditolak untuk penerapan jadwal baru dengan pesan jelas. Jangan menghapus jadwal kelas kosong legacy saat migrasi.

Terapkan jadwal ke kelas terpilih dalam satu transaksi, kunci kelas berurutan, periksa ulang seluruh syarat, lalu tulis semua jadwal dan audit. Satu kelas tidak valid berarti tidak ada kelas yang berubah. Idempotensi actor/request; revision mencegah tab lama menimpa perubahan. Kelas tidak dipilih tidak tersentuh. Kelas tanpa jadwal ditolak untuk mulai kegiatan meski config run lengkap.

Perubahan waktu hanya sebelum kelas terkunci dan sebelum release tercatat. Jadwal baru harus berada di masa depan. Kelas baru yang ditambahkan ke run setelah migrasi selalu tanpa jadwal; penggunaan template hanya menyalin konten, bukan otomatis mewariskan waktu.

### Transisi data lama

1. Dry-run di DB uji/backup terkontrol: inventaris konfigurasi parsial, overlap legacy, release di luar config, fixture tidak konsisten, kegiatan yang sudah berlangsung. Jangan mencetak identitas/kredensial atau payload akun pada laporan migrasi.
2. Migrasi additive role dan jadwal; isi satu jadwal **hanya untuk kelas yang sudah ada saat migrasi**, menyalin waktu PRE/POST/learning dan meeting_windows tanpa mengubah timestamp. Run tanpa config tidak diberi waktu rekaan. Pertahankan ID config/attempt/session, protocol/scoring/order, treatment snapshot, deadline, dan hasil.
3. Release existing tetap interval, actor, dan waktu aslinya; kaitan kelas/run/config diverifikasi. Tidak memperluas rentang release. Data tidak konsisten menghentikan migrasi untuk koreksi terotorisasi, bukan diperbaiki diam-diam.
4. Untuk config lama yang overlap namun sah menurut validator lama, pertahankan akses lama; simpan provenance/versi aturan jadwal bila perlu untuk membedakan validasi legacy dari jadwal baru. Perbandingan sebelum/sesudah dilakukan pada waktu buka, tepat tutup, jeda pertemuan, cutoff POST, release, serta attempt aktif.
5. Hentikan penulis web/CLI/worker selama cutover terkontrol. Alihkan semua reader dan writer secara bersamaan ke resolver kelas, lalu hidupkan kembali. Tidak ada dual-write atau fallback global. Kolom waktu config lama boleh tinggal sementara sebagai arsip immutable yang tidak dibaca untuk akses; pembersihan kolom/trigger dilakukan migrasi terpisah setelah semua konsumen terbukti pindah.
6. Backfill lock anggota untuk kelas yang waktu mulainya terlewati atau punya aktivitas, termasuk jadwal yang sudah selesai. Tidak merekonstruksi peserta atau memindahkan enrollment historis.

Rollback: sebelum cutover/penulisan jadwal kelas berbeda, aplikasi lama masih dapat memakai schema lamanya. Setelah jadwal kelas divergen, rollback aplikasi lama akan memberi waktu salah; perlu backup/restore terkoordinasi dengan kehilangan data yang dinilai, atau perbaikan maju. Jangan menjanjikan down migration yang menggabungkan berbagai waktu kelas. Penghapusan enum Admin juga bukan rollback sederhana setelah ada data Admin.

## 9. Aturan anggota dan perlindungan request bersamaan

“Anggota aktif” untuk penjadwalan berarti enrollment kelas dengan akun siswa enabled dan kompatibel fixture/role, bukan row snapshot. Saat sebelum mulai, penambahan/perpindahan yang sah langsung mengikuti jadwal kelas. Penghitungan peserta aktif harus dibedakan dari jumlah enrollment historis; summary sekarang menghitung semua enrollment.

Kelas terkunci permanen jika salah satu kondisi berikut benar; berlaku untuk **seluruh kelas**, bukan hanya siswa yang sudah mulai:

| Pemicu | Bukti aktual yang diperiksa |
| --- | --- |
| Waktu kegiatan kelas sudah mulai | Clock DB telah mencapai waktu pembukaan paling awal dari PRE, learning/pertemuan, atau POST yang terisi; tetap terkunci walau belum ada peserta hadir atau kesiapan kemudian gagal |
| Attempt tes tercatat | Ada `assessment_attempts` PRE/POST pada enrollment kelas, status apa pun termasuk OPEN |
| Pembelajaran/investigasi tercatat | Ada `learning_sessions`; events dan investigasi dalam state/events mengikuti session, tidak menunggu tahap DONE |
| Dialog tercatat | `dialogue_turns` melalui learning session, termasuk QUEUED/RUNNING/FAILED/final; jangan menunggu hasil worker |
| Tindak lanjut tercatat | `followup_attempts` melalui attempt POST/enrollment, semua status |
| Partisipasi tercatat | Ada row `participation_sessions`, **termasuk timestamp null**; row sendiri merupakan pencatatan partisipasi sesuai kebijakan tahap awal |

Catatan teknis/pemetaan nama bukan bukti otomatis mulai kegiatan. Namun perpindahan tidak boleh mengubah class scope catatan atau identitas yang sudah ada: tahap awal tolak perpindahan enrollment yang sudah direferensikan `monitoring_notes`/`participant_identities`, meskipun predicate waktu belum terkunci. Tidak menghapus lalu membuat ulang enrollment untuk menghindari riwayat. Pembatasan ini tidak melarang menambah siswa lain sebelum mulai.

Tambahkan `classes.membership_locked_at` dan alasan minimal sebagai latch monotonik, bukan snapshot peserta. Predicate selalu mengecek waktu/eksistensi aktivitas selain latch; latch boleh diisi saat request pertama setelah buka, sehingga tidak bergantung pada scheduler yang tepat waktu. Reset waktu ke masa depan tidak membuka latch. Existing participation placeholder fixture mungkin mengunci kelas fixture: sesuaikan fixture pengujian, jangan membuat pengecualian pada data nyata.

Lock bersama yang disarankan:

1. Seluruh writer memakai mutex kelas yang sama (row `classes FOR UPDATE`, kelas diurutkan ID), kemudian lock akun yang relevan/enrollment/jadwal/attempt dalam urutan baku. Writer yang juga mengunci run harus selalu mengambil run lebih dahulu. Dokumentasikan urutan termasuk actor dan target account agar tidak deadlock dengan disable/registrasi.
2. StartAttempt, startLearning, follow-up, enqueue/commit dialog, pencatatan participation, tambah/pindah/hapus enrollment, ganti group, perubahan jadwal, release, serta provisioning CLI harus mengikuti protokol lock. Resolve classId awal hanya petunjuk; setelah lock, baca ulang enrollment dan pastikan classId tidak berubah. Pindah kelas mengunci sumber dan tujuan, keduanya harus belum terkunci.
3. Setelah lock diperoleh, lakukan query baru dan ambil clock DB baru sebelum validasi/tulis. Jangan mengandalkan hasil joined SELECT yang dibaca sebelum menunggu lock. Predicate anti-race harus dijalankan dalam transaksi yang sama dengan mutasi.
4. Pertahankan unique `(account_id,run_id)` sebagai penjaga assignment; optimistic revision bukan pengganti lock. Request tambah anggota menang sebelum mulai boleh berhasil; request mulai kemudian melihat anggota yang sudah commit. Jika mulai menang, perubahan anggota berikutnya gagal 409. Jadwal lewat tidak boleh digeser untuk membuka kembali keanggotaan.
5. Tambahkan guard DB untuk mutasi enrollment dan latch ketika aktivitas dimasukkan agar penulis SQL/CLI yang terlewat tidak menembus aturan. Trigger harus menggunakan mutex yang sama, memeriksa kelas OLD/NEW untuk move, dan tidak mengunci dengan urutan terbalik. Uji transaksi paralel dan deadlock; jangan hanya mengandalkan trigger setelah layanan mengunci enrollment lebih dahulu.

Disable/reset merupakan tindakan keamanan: tetap boleh setelah kegiatan mulai, tidak menghapus/memindahkan enrollment dan tidak mengubah hasil. Jika kemudian ada fitur re-enable, itu memulihkan akun pada enrollment yang sama, bukan memasukkan peserta baru; kebijakan re-enable setelah mulai perlu diputuskan sebelum ditambahkan. Pergantian guru/run kelas setelah mulai juga ditolak pada tahap awal karena memengaruhi scope laporan dan akses siswa.

## 10. Konflik dan keputusan yang perlu dikonfirmasi

| Konflik/batas | Rekomendasi dan bagian yang menunggu keputusan |
| --- | --- |
| “Admin operasional” vs DEVELOPMENT-only dan run DRAFT-only | Implementasi role/admin akun tidak mengaktifkan RESEARCH. Aktivasi runtime produksi merupakan pekerjaan/keputusan tersendiri; jangan menghapus gate mode/validasi demi Admin |
| Urutan waktu tidak seragam | Form `createActivitySchema` menuntut PRE selesai sebelum learning dan learning selesai sebelum POST; `orderedWindows` lama mengizinkan overlap dengan cutoff POST. Pertahankan legacy, gunakan aturan form ketat untuk jadwal baru. Konfirmasi pemilik protokol sebelum memperketat data lama atau melonggarkan jadwal baru |
| POST release lebih lambat dari POST terjadwal | Pertahankan cutoff learning pada POST terjadwal kelas; release hanya membatasi akses tes. Perubahan cutoff mengikuti release akan mengubah perlakuan penelitian, memerlukan persetujuan |
| Kelompok CONTROL masih ada di enum | Protokol disahkan hanya non-fixture EXPERIMENTAL, trigger sudah menegakkan. Form siswa tidak bebas memilih kelompok; run legacy tanpa aturan group deterministik harus ditolak/ditangani lewat prosedur eksplisit, bukan default otomatis |
| “Kegiatan dimulai” vs peserta pertama hadir | Rancangan memilih penguncian saat waktu buka, atau lebih awal bila bukti tercatat. Konfirmasi bila pemilik ingin berbasis kehadiran saja; jangan implementasikan pengecualian tanpa keputusan |
| Partisipasi placeholder dan riwayat tambahan | Kebijakan konservatif mengunci sejak row participation ada, serta melarang move yang merusak referensi monitoring/identitas. Ini dapat membatasi data legacy; review dampak dengan data uji sebelum implementasi migrasi |
| Run selesai/current masih global | Usulan run dianggap selesai untuk pemilihan current hanya bila semua kelas yang dijadwalkan selesai dan tidak ada kelas persiapan yang belum dijadwalkan; tampilkan kelas tanpa jadwal secara eksplisit. Konfirmasi kebijakan menutup run dengan kelas persiapan kosong agar run tidak menggantung tanpa batas |
| Jadwal/config immutable | Jadwal kelas boleh diedit sebelum lock/release; konten penelitian tetap immutable. Persetujuan diperlukan sebelum mengganti konten pada run yang sudah digunakan; bukan bagian tahap awal |
| Follow-up tidak terikat kalender POST | Pertahankan durasi paket dan gate hasil/sumber. Jadwal follow-up baru membutuhkan keputusan protokol tersendiri |
| Privasi nama guru/siswa | Nama akun tidak otomatis menjadi participant identity ekspor; perlu keputusan eksplisit jika ingin mengubah pemetaan/paparan identitas guru yang sekarang |

Keputusan di atas didokumentasikan; tidak ada pertanyaan persetujuan yang menghalangi penyelesaian audit. Implementasi bagian yang mengubah protokol/aktivasi harus menunggu konfirmasi pada tahap terkait.

## 11. Verifikasi tahap audit dan rencana uji implementasi

Pemeriksaan aktual:

- Membaca instruksi/rencana, mencari seluruh literal role pada source/SQL/scripts, memeriksa guard halaman/API/query/worker dan trigger migrasi; menelusuri konsumen konfigurasi waktu dan insertion aktivitas.
- Menjalankan `pnpm exec vitest run tests/auth-policy.test.ts tests/activities.test.ts tests/run-readiness.test.ts tests/research-protocol.test.ts tests/posttest.test.ts`: **5 file, 17 pengujian lulus**, data sintetis/fixture pengujian. Ini memverifikasi perilaku baseline validator, bukan fitur Admin yang belum ada.
- Tidak menjalankan integrasi database, browser, migrasi, bootstrap, deploy, build atau typecheck aplikasi: perubahan hanya dokumen dan tahap ini tidak menguji implementasi baru. Tidak mengklaim race/rollback/kompatibilitas data lama sudah terbukti pada database.
- Tidak ditemukan kandidat feedback Next.js yang memenuhi kriteria; mismatch path dokumen dan temuan aplikasi bukan masalah Next.js. Reporting pass selesai tanpa perlu memanggil CLI feedback.

Kriteria uji tahap implementasi:

| Area | Bukti yang wajib diperoleh dengan data sintetis |
| --- | --- |
| Kesetaraan role | Admin/Peneliti memperoleh fitur penelitian yang sama pada halaman/API/SQL/job; siswa/guru/anonim ditolak untuk administrasi; ownership retry materi tetap berlaku |
| Akun dan sesi | Rollback setelah setiap langkah domain/auth/enrollment/audit; dua username ternormalisasi sama; bootstrap paralel; role injection; origin salah; sesi Admin tidak berganti; sesi target dicabut termasuk login/job in-flight |
| Scope dan fixture | Guru hanya kelas sendiri; kelas lintas run ditolak; guru nonaktif/tanpa credential ditolak; fixture mismatch dan CONTROL protokol disahkan ditolak |
| Waktu kelas | Dua kelas waktu berbeda, batch waktu sama atomik, kelas tidak dipilih tetap, tanpa jadwal, kelas kosong, awal/tutup/jeda WIB, cutoff POST vs release; list dan start/commands konsisten |
| Penguncian | Sebelum/sesudah waktu buka; masing-masing jenis aktivitas sebagai pemicu; participation null; move sumber/tujuan; latch tidak terbuka karena reschedule/disable; request bersamaan add/move/schedule/start/release/CLI |
| Migrasi | Database uji role lama, config parsial/overlap, release existing, attempt OPEN/final; waktu/deadline/hasil identik sebelum-sesudah; kelas baru tidak inherit; trigger immutable tetap melindungi |
| UI reuse | Navigasi Admin dan Peneliti, keyboard/mobile, loading/empty/error, konfirmasi reset/disable, tidak ada komponen paralel yang menyalin fitur penelitian |
| Operasional | Lint/typecheck/build dan suite integrasi terkait sesuai tahap; catat hasil nyata dan blocker; jangan uji pada produksi |

Dokumen ini menyelesaikan rancangan tahap 1, tidak menyatakan tahap 2–6 selesai. Perubahan aplikasi, komponen, skema, migrasi dan provisioning belum dilakukan.
