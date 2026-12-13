# Tahap 10B.1 — Audit dan kontrak pembelajaran non-fixture

Tanggal audit: 13 Desember 2026 (Asia/Jakarta). **Status: rancangan untuk review; tidak mengubah runtime.**

## 1. Dasar, hasil audit, dan batas bukti

Acuan normatif: [PRD](../AGENTS/PRD.md), [DECISIONS](../AGENTS/DECISIONS.md), [BRD](../AGENTS/BRD.md), dan [DEVELOPMENT_PLAYBOOK](../AGENTS/DEVELOPMENT_PLAYBOOK.MD). Adendum R01/R06 (5 Desember) dan perluasan impor materi kepada RESEARCHER (12 Desember) berlaku. [REVISION_REVIEW](REVISION_REVIEW.md) adalah daftar usulan: R02 tentang beberapa pertemuan dan R03 tentang eksperimen saja **belum menggantikan** jadwal satu hari/K03. K01–K07 terbuka; M04 sementara.

Audit dilakukan terhadap source working tree, skema Drizzle, SQL 0000–0010, CLI, DTO/UI, dan pengujian existing. Tidak membaca database aplikasi atau memastikan bahan aktual tersedia. Tidak menjalankan migrasi, seed, provisioning, worker, build atau tes runtime. Bukti tes terdahulu dalam [IMPLEMENTATION_STATUS](IMPLEMENTATION_STATUS.md) merupakan riwayat, bukan hasil verifikasi baru 10B.1. Perubahan lokal pengguna pada `src/server/dialogue/worker.ts` dipertahankan; rujukan worker di sini mengikuti working tree, bukan klaim atas commit tertentu.

**Baseline sudah melampaui rencana awal 10B:** `auth/provision.ts`, `learning/development.ts`, `learning/admin.ts`, assessment, dan migrasi 0010 sudah mendukung sebagian non-fixture. Jangan mengulang implementasi atau membuat migrasi duplikat. Catatan historis 10A yang menyebut seluruh learning fixture-only tidak lagi menggambarkan baseline terbaru. Panduan [DEVELOPMENT_NON_FIXTURE](DEVELOPMENT_NON_FIXTURE.md) menjelaskan jalur yang sudah ada.

| Area | Fakta baseline | Celah/kontrak berikutnya |
| --- | --- | --- |
| Auth/akun | Better Auth, provisioning CLI, role domain, akun aktif, signup publik tertutup; `fixture:false` tersedia | Tidak ada UI/endpoint provisioning, reset operator, atau enrollment tambahan bagi akun yang sudah terprovision |
| Run/kelas/enrollment | CLI membuat run DRAFT + kelas non-fixture; siswa dapat dibuat beserta enrollment | Tidak ada aktivasi run; tidak ada alur pindah kelas/penggantian pemilik; jangan menganggap CRUD itu tersedia |
| PRE/POST | Instrumen asli DRAFT opt-in atau VALIDATED; jadwal/durasi eksplisit; POST lewat release kelas | Pasangan PRE/POST baru diperiksa penuh saat mulai POST; kesiapan lintas-konfigurasi perlu diperiksa sebelum digunakan |
| Learning | Pemetaan PRE, enam prompt awal, sesi sesuai diagnosis, save/submit evidence | Non-fixture hanya pencatatan UNASSESSABLE pada orientasi/refleksi awal; bukan delapan tahap selesai |
| Materi/dialog | Materi non-fixture dapat dipublikasi/diindeks/diikat; dialog memakai naskah bersumber | Indeks terikat tidak membuktikan cakupan seluruh tahap; dialog tidak menyediakan evaluator semantik |
| Media/evaluator | Evaluator kata sintetis dan media demo tersedia untuk fixture | Belum ada evaluator/media non-fixture yang sah; tetap diblokir, tidak dipasang fallback lulus |
| Jadwal/release | Guru kelas sendiri/peneliti membuka POST; snapshot perlakuan | Penulisan learning berhenti pada `assessment_configs.POST.opens_at`, bukan menunggu release; keputusan perubahan semantik belum ada |
| Pascaposttest | Hasil dan tindak lanjut terpisah; sumber konten diperiksa | `importPosttestContent` masih mensyaratkan run fixture; paket non-fixture tidak boleh dianggap tersedia |

## 2. Matriks kewenangan

**Operator adalah pengelola teknis dengan akses CLI, bukan role database/aplikasi.** Enum hanya STUDENT, TEACHER, RESEARCHER. Akses mesin/database tidak diterjemahkan menjadi hak bisnis membaca seluruh identitas atau mengubah hasil. “Peneliti semua data” berarti cakupan penelitian pada database yang diizinkan, bukan hak admin generik. Guru yang juga peneliti memerlukan penetapan eksplisit, bukan eskalasi dari UI.

| Tindakan | Operator teknis | Peneliti / RESEARCHER | Guru / TEACHER | Siswa / STUDENT | Dasar/batas |
| --- | --- | --- | --- | --- | --- |
| Membuat akun, menetapkan role, run, kelas, enrollment | CLI DEVELOPMENT | Tidak melalui role aplikasi | Tidak | Tidak | Playbook Tahap 2; existing provisioning. Peneliti dapat menyediakan daftar, operator mengeksekusi |
| Reset sandi, pindah kelas, ganti role/pemilik | Belum ada alur; bukan bagian kontrak dasar | Tidak | Tidak | Tidak | Memerlukan kontrak terpisah; jangan memakai reprovision/SQL bypass |
| Impor instrumen, konfigurasi PRE/POST, learning, model/naskah | CLI; bahan/keputusan disediakan pihak berwenang | Menyusun bahan sesuai D19/D27, belum hak mutasi konfigurasi via aplikasi | Tidak | Tidak | Hak unggah materi tidak memperluas hak konfigurasi fitur lain |
| Unggah, review, publish PDF, bangun indeks, bind run | CLI developer | Ya, sesi autentikasi + DEVELOPMENT lokal | Tidak | Tidak | M03/AC17 revisi 12 Desember; publikasi tetap butuh bukti ahli |
| Melihat status materi | Sesuai tugas teknis | Ya | Kelas sendiri, read-only | Status aman terkait kegiatan | PDF internal tidak dibuka siswa; preview privat hanya jalur pengelola |
| Monitoring, diagnosis, percakapan, ekspor pseudonim | Tidak ada hak aplikasi otomatis | Semua cakupan yang diizinkan | Kelas sendiri | Hanya DTO miliknya; bukan ekspor staf | PRD §2, D36; label SC/MSC/LK/kunci tidak bocor setelah PRE |
| Peta nama–kode | Tidak ada hak bisnis otomatis | Ya, terpisah dari ekspor default | Tidak | Tidak | `monitoring/service.ts:identities`, D36 |
| Catatan teknis/insiden | Bukan melalui CLI provisioning | Ya | Kelas sendiri | Tidak | `addNote`; observer konseptual sebelum POST dipetakan ke RESEARCHER existing |
| Catatan bantuan konsep darurat sebelum POST | Tidak | Mencatat sebagai observer | Tidak melalui API existing sebelum POST final | Tidak | D30: pencatatan bukan izin memberikan intervensi bebas; tidak otomatis mengeluarkan peserta |
| Bantuan/tindak lanjut sesudah POST | Tidak ada override | Sesuai protokol/bahan | Kelas sendiri sesuai protokol | Mengikuti miliknya | Tidak mengubah hasil PRE/POST |
| Release POST dalam jendela konfigurasi | Tidak sebagai operator CLI | Ya | Kelas sendiri | Tidak | D24; penyelesaian remediasi bukan syarat |
| Submit tes/evidence/dialog | Tidak menyamar siswa | Tidak menyamar siswa | Tidak menyamar siswa | Miliknya, fase/jadwal sah | Identitas, enrollment, revision, waktu server menentukan akses |
| Override tahap, nilai, bantuan, ulang jalur/restart | Tidak | Tidak | Tidak | Tidak | D23/D30, K01/K02; resume bukan restart |
| Aktivasi RESEARCH/deploy/penghapusan data | Tidak pada 10B | Tidak pada 10B | Tidak | Tidak | DRAFT-only; persetujuan dan kesiapan penelitian terpisah |

Endpoint baru untuk pengelolaan akun/kelas/run oleh RESEARCHER atau TEACHER **tidak direncanakan secara implisit**. Jika diminta kelak, pengguna harus menetapkan kewenangan dan scope terlebih dahulu. Semua pemeriksaan dilakukan di service/HTTP, bukan hanya menyembunyikan tombol.

## 3. Inventaris guard fixture dan DEVELOPMENT

Path di bawah relatif root repository; nama fungsi membantu penelusuran tanpa bergantung nomor baris. T = tetap; V = perlu validasi non-fixture eksplisit sebelum fitur diperluas; L = legacy/label yang perlu dijaga kompatibilitasnya. Sebuah baris dapat memuat T dan V: guard lama tetap aktif sampai penggantinya lengkap. Penanda data/teks UI dibedakan dari guard otorisasi.

| ID | Lokasi dan pembatasan/tujuan | Keputusan kontrak dan dependensi |
| --- | --- | --- |
| G01 | `src/config/env.ts:requireDevelopmentDatabase`; `scripts/environment.ts` — DEVELOPMENT, loopback, nama `flubot_development`/`flubot_test` dengan suffix terbatas | **T.** CLI lokal bukan aktivasi riset. Jangan menghapus pembatasan agar non-fixture bisa berjalan; false sudah sah di DEVELOPMENT |
| G02 | `src/server/db/readiness.ts:verifyDatabase`, `db/schema.ts:databaseEnvironment`, `scripts/migrate.ts`, SQL 0000 — marker satu mode, skema tersedia, migrasi awal DB kosong/ledger/lock | **T.** APP_MODE tidak merelabel DB. Readiness DB bukan kesiapan run; mode RESEARCH/migrasinya di luar 10B |
| G03 | `scripts/fixtures.ts`, `fixtures/development/{foundation,assessment,learning,pdf}.ts`, `scripts/assessment-fixture.ts` — seed sintetis berlabel; seed fondasi menolak record non-fixture di lima tabel domain | **T.** Tidak diperluas untuk menimpa data asli. Pemeriksaan seed bukan audit seluruh tabel/corpus. Gunakan DB fixture terpisah, bukan jalankan seed setelah provisioning asli |
| G04 | `scripts/{provision,development-configure,assessment,learning-fixture,dialogue-configure,materials}.ts` dan service admin masing-masing — input tepercaya/CLI DEVELOPMENT | **T.** Pertahankan stdin privat, validasi server dan error tanpa credential. CLI bukan endpoint admin publik. `assessment.ts` masih menyebut “fixture run” di pesan error: **L**, perbaikan teks kelak tanpa mengendurkan guard |
| G05 | `auth/{factory,http,identity,provision}.ts`; `config/auth-env.ts` — signup/update auth tertutup, mapping akun aktif, fixture ditolak di RESEARCH, HTTPS RESEARCH; provisioning default fixture=true | **T/L.** `fixture:false` wajib eksplisit pada jalur non-fixture. Pertahankan default legacy; jangan menebak asal data dari env/nama. Akun terprovision tidak ditimpa |
| G06 | `auth/provision.ts` — role/flag akun existing harus cocok, kelas/run/enrollment cocok, run DRAFT, siswa wajib enrollment, satu akun/run | **T.** Sudah validasi non-fixture. Role/group/classId bukan otoritas client. Enrollment existing tidak dapat ditambahkan melalui reprovision akun berkredensial |
| G07 | `learning/development.ts:provisionDevelopmentClass` — literal false, guru aktif non-fixture, run DRAFT, kode/pemilik immutable saat replay | **T.** Guru harus benar-benar terprovision/login-ready sebagai prasyarat operasional; query existing baru mengecek role/enabled/flag, bukan keberadaan credential |
| G08 | `db/schema.ts:researchRuns`, SQL 0000 `research_runs_draft_only`; FK/unique classes/enrollments/sessions | **T.** Status DRAFT tetap. Konsistensi role/flag lintas tabel terutama dijaga service, bukan seluruhnya CHECK/FK; SQL manual bukan jalur provisioning |
| G09 | `assessment/instrument.ts` — VALIDATED tidak boleh fixture, butuh validation; owner draft non-fixture dengan form sesuai fase | **T.** Status/asal/validasi terpisah. Rujukan bukti harus nyata; lolos schema bukan verifikasi keabsahan penelitian |
| G10 | `assessment/admin.ts:developmentInstrumentAllowed`, `configureAssessment`; `assessment/service.ts:startAttempt,listAssessments` — instrumen cocok run, draft opt-in, mode DEVELOPMENT | **T/V.** Non-fixture hanya instrumen false. Pengecualian owner draft asli pada run fixture adalah kompatibilitas lama; jangan relabel instrumen atau menjadikannya sesi non-fixture. Periksa pasangan PRE/POST lebih awal pada readiness |
| G11 | `assessment/service.ts:mode`, `posttest.ts`, `schedule.ts`; `scripts/assessment-worker.ts` — mode DB cocok dan assessment DEVELOPMENT; deadline/release terikat jadwal | **T.** Worker mengikuti guard layanan. Jangan mengaktifkan tes/release RESEARCH dengan menghapus satu kondisi |
| G12 | `learning/admin.ts:configureLearningFixture` dan `scripts/learning-fixture.ts` — literal true, run fixture, paket sintetis | **T.** Jalur terpisah; tidak digunakan untuk membuat pembelajaran asli |
| G13 | `learning/admin.ts:configureLearning`, `learning/plan.ts:packageSchema` — run/PRE false, enam prompt, mapping lengkap, versi bukan `stage5-synthetic-v1`, evaluator UNAVAILABLE, review, rentang/jumlah eksplisit | **T/V.** Sudah cukup untuk pencatatan awal; belum paket lengkap/rubrik semantik. Jangan hanya mengganti literal evaluator untuk membuka semua tahap |
| G14 | SQL 0004 `learning_fixture_only`, SQL 0010 dan `db/learning-schema.ts:learning_fixture_matches_payload` | Guard fixture-only **sudah diganti** oleh 0010. **T** kecocokan kolom/payload + parse service; jangan membuat migrasi yang sama. CHECK JSON ini tidak menggantikan pemeriksaan field wajib di schema aplikasi |
| G15 | `learning/service.ts:actor,context,startLearning,listLearning` — STUDENT, DEVELOPMENT, flag akun/enrollment/kelas/run/config/PRE cocok, EXPERIMENTAL, PRE final, waktu tulis sah | **T.** Tidak membuka remediasi CONTROL; legacy hasil INCOMPLETE tetap perlu review. `listLearning`/DTO dan mutasi harus konsisten; readiness tidak memberikan izin permanen |
| G16 | `learning/service.ts:view,accessLearning` — prompt/evaluator/media bergantung fixture; false menyimpan UNASSESSABLE, menolak media, tidak memanggil transition | **T/V.** Pertahankan fail-closed sampai paket/evaluator/media disetujui. Kelak ganti seleksi kemampuan berbasis flag dengan kapabilitas konfigurasi eksplisit, tetap cek provenance |
| G17 | `learning/evaluator.ts:evaluateFixture`, `learning/machine.ts` — hanya DEVELOPMENT + fixture, kata sintetis dan teks petunjuk/penjelasan fixture | **T/V.** Evaluator fixture tetap terisolasi selamanya. Mesin tidak boleh dipakai untuk non-fixture dengan petunjuk sintetis; perlu evaluator/naskah versi nyata, tidak cukup evidence terisi |
| G18 | `investigation/{config,machine}.ts`, `features/investigation/contracts.ts`, `features/investigation/components/workspace.tsx` — `manualFixture`, batas numerik dongkrak, `fixture:true`, fallbackAvailable=false; `learning/service.ts` juga memakai batas demo 500 | **T/V.** Seluruh asumsi demo tetap hanya fixture. Non-fixture perlu rentang per subkonsep/variabel, kontrol, satuan, konfigurasi alat, tabel cadangan, video dan bukti playback yang disetujui (K05/M04/M05) |
| G19 | `materials/admin.ts` — guard lokal; dokumen/index harus sama flag, dimensi/digest/manifest; binding run/index sama flag; SQL 0005 chunk guard | **T.** Versi immutable, PUBLISHED MATERIAL, sumber privat. Tidak merelabel materi asli agar cocok fixture |
| G20 | `materials/management.ts`, `management-worker.ts`, `management-http.ts` — RESEARCHER, DEVELOPMENT lokal, worker cek actor aktif, dokumen/index/run false | **T.** Jalur materi asli sudah eksplisit; larangan bind fixture disengaja. Guru/siswa ditolak, `ASSESSMENT_PRIVATE` bukan corpus. Validasi ahli tetap dependensi manusia |
| G21 | `materials/retrieval.ts` — RESEARCH mensyaratkan run ACTIVE non-fixture; index/doc flag sama, filter concept/stage, scope kelas/sesi | **T.** Saat ini ACTIVE mustahil oleh constraint. PDF/kunci tidak dibuka ke siswa; tidak ada sumber berarti jawaban terbatas |
| G22 | `dialogue/admin.ts`, `dialogue/policy.ts` — flag run/index/config sama, rubrik cocok learning false, unit/naskah berkutipan dan scope tahap | **T/V.** Readiness harus membedakan ada config dengan cakupan unit per pertanyaan; sumber/model tersedia bukan bukti evaluator tersedia |
| G23 | `learning/service.ts:dialogueReadiness` — fixture langsung dianggap siap; false perlu indeks dan config kompatibel | **L/V.** Shortcut hanya demo. Pada non-fixture periksa sumber/naskah yang diperlukan dan beri alasan jika belum lengkap; jangan menyalin shortcut fixture |
| G24 | `dialogue/{service,worker,evaluation}.ts`, `scripts/dialogue-worker.ts` — context learning, worker DEVELOPMENT, flag pin konsisten, output divalidasi, evaluasi selalu UNASSESSABLE | **T.** Output dialog tidak mengubah nilai/tahap. `audit.fixture ?? true` pada DTO/worker adalah fallback legacy; event baru harus menyimpan false eksplisit. Jangan mengubah event lama diam-diam |
| G25 | `assessment/posttest-content.ts:importPosttestContent` — `!row.is_fixture` menolak run non-fixture; flag paket/instrumen dan sumber juga diperiksa | **V, ditunda.** Jika paket pembahasan/followup non-fixture kelak masuk lingkup, ganti syarat run-true dengan run/paket/instrumen/index false yang kompatibel, POST sesuai, validasi/paket alternatif sah dan binding immutable. Saat ini konten tetap unavailable, bukan kunci dibuat AI |
| G26 | `assessment/schedule.ts` — kelas/run sama flag, guru pemilik atau RESEARCHER, jendela release subset konfigurasi, replay identik | **T.** Bukan lagi fixture-only. Tidak menambah hak konfigurasi durasi kepada guru; release bukan aktivasi ResearchRun |
| G27 | `services/dashboard.ts` — daftar assessment hanya DEVELOPMENT; `app/(dashboard)/siswa/belajar/page.tsx` gate DEVELOPMENT; layout/shell label DEVELOPMENT | **T.** Bukan pengganti guard server. Kelak label membedakan lingkungan, provenance, validasi dan kemampuan, tidak menyebut semua DEVELOPMENT sebagai data sintetis |
| G28 | `features/{learning,dialogue,assessment,investigation,materials,monitoring,auth}` dan contracts/DTO terkait — badge fixture, filter dokumen/index/run dan tombol; `learning/components/workspace.tsx` label pengamatan fixture | **L/T.** Filter UI tetap dicocokkan service. Label fixture hanya sesuai objek; media/petunjuk demo tidak bocor ke false. `monitoring/{service,export}.ts` membawa flag asli; tidak memfilter keluar peserta belum selesai |
| G29 | `scripts/verify-*.ts`, `tests/*integration*`, `fixtures/development/*` — data/adapter sintetis dan guard DB pengujian | **T.** Flag false dalam harness hanya menguji cabang non-fixture pada DB terisolasi, bukan bukti bahan asli/validasi ahli. Jangan salin setup SQL harness ke prosedur operasional |

Guard lain yang **tetap berlaku terlepas dari fixture/mode**: autentikasi server dan origin/CSRF, scope kepemilikan, revision/command hash/idempotency, waktu server, immutable versions/results/history, privasi tes, larangan override, larangan inferensi keyakinan, sumber PDF eksklusif, protected stages, batas bantuan, antrean/lease/output validation. Rujukan: `auth/`, `policies/scope.ts`, HTTP per fitur, `assessment/`, `learning/`, `dialogue/` serta trigger SQL 0002–0008. `policies/access.ts` adalah deny stub fondasi, bukan izin admin baru.

## 4. Identitas fixture terpisah dari APP_MODE

| Lingkungan | Provenance | Kontrak |
| --- | --- | --- |
| DEVELOPMENT | fixture=true | Hanya data sintetis berlabel dan evaluator/media demo |
| DEVELOPMENT | fixture=false | Akun/bahan asli atau draf pemilik; tetap bukan pelaksanaan penelitian; fitur tersedia menurut prasyaratnya |
| RESEARCH | fixture=true | Ditolak; tidak ada seed/presenter/evaluator fixture |
| RESEARCH | fixture=false | Belum diaktifkan oleh 10B; membutuhkan readiness penelitian, kebijakan aktivasi dan persetujuan terpisah |

Flag adalah provenance, bukan status validasi, role, status run, atau ketersediaan evaluator. Kombinasi sah non-fixture DEVELOPMENT tetap DRAFT. Jangan menurunkan flag dari APP_MODE, username, kode run, model ataupun keberhasilan chat. Akun, run, kelas, enrollment, konfigurasi dan bahan dibuat dengan provenance eksplisit; tidak mengubah data true menjadi false. DB mode tetap cocok marker. Fixture dan non-fixture boleh ada dalam DEVELOPMENT menurut service existing, tetapi seed ulang tidak aman/diizinkan saat domain non-fixture sudah ada.

Pada jalur baru non-fixture, semua relasi peserta/run/config/bahan harus false. Pengecualian legacy instrumen draf asli pada run fixture tidak memberi izin menyeberangkan enrollment, learning atau corpus. Identitas `participation_sessions` bukan sesi login maupun learning; jika record partisipasi dibuat kelak, provenance mengikuti enrollment, bukan default env.

## 5. Kontrak provisioning non-fixture

Gunakan CLI existing melalui stdin privat, bukan endpoint baru atau SQL manual. Berikut **rancangan prosedur**, tidak dijalankan pada audit ini.

1. Pastikan DB DEVELOPMENT lokal dengan ledger existing sampai 0010 dan marker cocok. Siapkan daftar akun berkode, penetapan guru/kelas/kelompok dari pengelola; nama asli tetap di penyimpanan identitas terpisah. Jangan menjalankan `db:fixtures` untuk prasyarat akun asli.
2. `pnpm auth:provision`: `{fixture:false, username, password, role:"TEACHER"}`; RESEARCHER juga dapat dibuat tanpa kelas. Gunakan akun baru; role server enum, username normalized/unik, password 12–128 karakter, alias internal UUID seperti existing (bukan email pribadi). Hasil hanya identitas nonrahasia.
3. `pnpm development:configure class`: `{fixture:false, runCode, classCode, teacherAccountId}`. Transaksi membuat/memakai run DRAFT false dan kelas false milik guru aktif false. Replay identik mengembalikan ID sama; kode collision, flag/pemilik berbeda harus ditolak tanpa perubahan parsial.
4. `pnpm auth:provision`: `{fixture:false, username, password, role:"STUDENT", classId, group}` membuat akun + enrollment + credential secara atomik. Group eksplisit; EXPERIMENTAL untuk remediasi. CONTROL masih enum yang didukung tes DEVELOPMENT, bukan penyelesaian K03 atau persetujuan R03. Siswa tanpa enrollment ditolak.
5. Periksa hasil lewat login dan scope dashboard, bukan menulis session/role dari client. Jangan mencatat password di argv/log/dokumen Git. Kegagalan credential/enrollment harus rollback seluruh transaksi.

**Replay tidak seragam:** pembuatan kelas identik idempotent; akun yang sudah memiliki `authUserId` ditolak walaupun input sama. Jangan menjanjikan batch replay akun atau reset password. Penambahan enrollment pada akun login existing adalah celah use-case: kontrak dasar 10B memakai peserta baru. Bila dibutuhkan, sediakan perintah enrollment terpisah setelah scope disetujui, memeriksa siswa aktif, kelas/run/provenance, unique akun/run, dan tidak mengubah credential. Tidak boleh “memperbaiki” dengan mengosongkan `authUserId`.

## 6. Kontrak konfigurasi dan kesiapan run

### 6.1 Konfigurasi berurutan

| Konfigurasi | Input/relasi wajib | Aturan penerimaan |
| --- | --- | --- |
| PRE dan POST | `runId`, `phase`, `instrumentId`, `durationSeconds`, `opensAt`, `closesAt`, `allowOwnerDraft` | Run false DRAFT; instrumen false. DRAFT pemilik opt-in dan form fase sesuai; VALIDATED dengan bukti sesuai D19. 15 butir, lima/subkonsep; kunci hanya server |
| Pasangan instrumen | Versi PRE/POST berbeda, `form.pairId`, fase, slot item/konsep/nomor sumber kompatibel | R06: paket berbeda, nomor sumber 8→9 berurutan, order PRE/POST berbeda dan tersimpan. Jangan menyatakan paralel empiris dari metadata. Periksa sebelum penggunaan, bukan baru gagal saat siswa mulai POST |
| Learning | `runId`, `opensAt`, `closesAt`, `package` | PRE sudah dikonfigurasi; satu tanggal Asia/Jakarta; akhir > awal; jadwal tidak diberi default |
| Paket learning awal | `fixture:false`, `version`, `evaluator:"UNAVAILABLE"`, `reviewReference`, `targets`, `applicationCount`, `range`, `prompts`, opsional `media` | Seluruh butir PRE tepat sekali pada konsep yang sama; ID target unik; prioritas prerequisite → C4 → nomor sumber; jumlah 1–5 cukup tiap konsep. `reviewReference` bukan bukti ahli |
| Prompt awal | HYDROSTATIC/PASCAL/ARCHIMEDES × `shared:ORIENTATION:0` / `shared:REFLECTION:0` | Enam pertanyaan dari pengelola, bukan fixture/AI. Cukup untuk titik masuk, bukan cakupan seluruh kegiatan |
| Materi/index | PDF privat, checksum/versi, peta halaman–konsep–tahap, review ahli/ekstraksi, PUBLISHED MATERIAL, model/digest/dimensi embedding | Corpus false, tidak ada ASSESSMENT_PRIVATE/kunci tes/video. Run terikat satu indeks immutable; halaman/rumus/tabel direview |
| Dialog | `runId`, `indexId`, `version`, `fixture:false`, `model`, `digest`, `rubricVersion`, `reviewedBy`, `expertEvidence`, `claimsAndQuestionsApproved`, `units` | Rubrik sama versi learning; unit questionId/stage/sumber terikat; kutipan ada dan scope cocok. Protected stages hanya pesan proses; naskah fallback juga harus sah |
| Evaluator/media penuh | Versi rubrik, tujuan bukti tiap tahap, bantuan/penerapan, sumber, kebijakan invalid/ambigu/outage; konfigurasi alat/rentang/video | **Belum tersedia.** Kontrak rinci dan persetujuan sebelum implementasi; field range umum/URL video existing belum cukup untuk membenarkan media non-fixture |
| Release POST | `classId`, `opensAt`, `closesAt`, actor server | Guru pemilik/peneliti; subset jendela POST, akhir belum lewat, replay identik aman; bukan mengubah konfigurasi |

Peneliti menyusun paket, ahli memvalidasi, operator mengimpor konfigurasi yang belum memiliki UI berizin. Kelengkapan JSON bukan pengesahan ilmiah. Model generasi dan embedding dipisah; penggantian model/digest/dimensi memerlukan versi/index baru, bukan pembaruan diam-diam.

### 6.2 Readiness yang harus dibedakan

Usulan read model, **belum endpoint baru**: hasil per kemampuan berisi status `READY/BLOCKED/NOT_CONFIGURED`, kode alasan stabil, dependensi/versi yang diperiksa, waktu server dan tindakan perbaikan bagi peran yang berhak. Jangan mengirim kunci, rubrik privat, credential, path storage, atau diagnosis PRE ke siswa. Tidak menyimpan boolean “ready” sebagai izin permanen; mutasi memeriksa ulang di transaksi.

| Kemampuan | Prasyarat minimal | Dampak bila belum siap |
| --- | --- | --- |
| Provisioned | DB sesuai, akun login-ready aktif, guru/kelas/run/enrollment konsisten | Login/operasi terkait ditolak; bedakan akun ada dari credential siap |
| PRE dapat dimulai | Instrumen/konfigurasi PRE sah, enrollment sendiri, waktu server dalam jendela | Tes belum dibuka; jangan memakai instrumen fixture/default durasi |
| Rencana dan pencatatan awal | PRE final kompatibel, paket/mapping/prompts sah, EXPERIMENTAL, jendela learning, belum cutoff POST | Boleh menyimpan evidence bila siap; jangan mensyaratkan evaluator agar sekadar save tersedia |
| Dialog | Konteks tahap/pertanyaan sah, indeks/config cocok, naskah/sumber relevan, antrean/model atau naskah fallback tersedia | Status terbatas/menunggu; pesan proses untuk tahap terlindungi. `dialogueReady` bukan `evaluatorReady` |
| Pembelajaran penuh | Seluruh target/tahap/prompt/bantuan/soal, evaluator disetujui, rentang/media/video/bukti/cadangan sesuai paket | Tetap BLOCKED; baseline hanya UNASSESSABLE tanpa transisi. Tidak boleh menandai 10B penuh selesai |
| POST dapat dibuka/mulai | Konfigurasi/pasangan PRE–POST sah, release kelas oleh staf berhak, jendela valid; saat mulai siswa PRE final | Siswa belum tuntas tetap ikut; treatment snapshot dicatat saat mulai POST. Kelengkapan learning/evaluator bukan syarat POST |
| Pembahasan/followup | POST final, paket sesuai instrumen, sumber alternatif/dua butir/subkonsep tervalidasi dan jalur impor non-fixture tersedia | Hasil tes tetap dapat tersedia sesuai DTO; pembahasan/followup menunggu, tidak digenerasikan |
| Siap penelitian | Seluruh gate relevan, keputusan/paket sah, bukti Tahap 11 dan persetujuan terpisah | Selalu belum dinyatakan siap oleh 10B; run tetap DRAFT |

Readiness setup run lengkap juga memeriksa urutan PRE → learning → POST, keselarasan jendela dan pasangan instrumen sebelum peserta mulai. Ini **validasi lintas-konfigurasi yang direncanakan**, belum jaminan existing. Jangan menjadikannya alasan menolak POST bagi peserta perlakuan tidak lengkap.

### 6.3 Waktu, release, dan evaluator

- Semua waktu input ber-offset, disimpan timestamptz; validasi satu hari learning memakai Asia/Jakarta dan otoritas `clock_timestamp()`. Durasi PRE/POST harus diberikan; 90 menit bukan default setiap tes. Deadline attempt mengikuti durasi dan batas jendela yang berlaku.
- Existing learning dapat ditulis hanya pada `[learning.opens_at, learning.closes_at)` dan sebelum `assessment_configs.POST.opens_at`. Release kelas boleh membuka lebih lambat di dalam jendela POST, tetapi tidak memperpanjang learning. Pertahankan ini pada 10B; perubahan cutoff ke release memerlukan keputusan eksplisit dan audit race.
- Release POST sekali per kelas/config, serentak untuk kelas itu, bukan otomatis seluruh run. Guru/peneliti dapat menjadwalkan; hanya waktu release yang menentukan kapan mulai. Tidak mengubah instrument/durasi, tidak mensyaratkan tiga subkonsep tuntas. Pembacaan ulang setelah lock pada existing `schedule.ts` harus dipertahankan.
- Evaluasi tes deterministik berbeda dari evaluator jawaban bebas dan generator dialog. `evaluateFixture` tidak boleh menilai non-fixture. Pengiriman bukti non-fixture merekam UNASSESSABLE/needsReview tanpa perubahan tahap, mastery, prediksi atau kuota bantuan; percakapan memiliki counter klarifikasi tersendiri menurut existing.
- Kontrak evaluator kelak harus memetakan keluaran PRD (`assessment`, evidence present/missing, concept correctness, needs review, source IDs, feedback) ke transisi server. Schema `evaluationSchema` existing baru `assessment/missing/sourceIds/needsReview`, bukan implementasi penuh PRD. Output invalid, sumber kurang, ambigu atau outage tidak meluluskan; orientasi/prediksi dinilai kelengkapan tanpa koreksi konsep. Kebijakan fallback K07 belum diputuskan.

## 7. Perubahan konfigurasi setelah digunakan

Kontrak konservatif: **immutable sejak konfigurasi disimpan/diikat**, lebih ketat daripada hanya sesudah siswa memakainya. Tidak perlu workflow edit draf konfigurasi baru untuk membuka jalur dasar.

| Objek | Perubahan yang sah | Sesudah tersimpan/dipakai |
| --- | --- | --- |
| Akun/kelas/enrollment/provenance | Pembuatan baru; replay kelas identik | Jangan ganti role, guru, group, relasi atau flag lewat provisioning. Belum ada alur perubahan; aturan bukan klaim semua kolom dikunci trigger DB |
| Instrumen | Impor code/version baru; replay checksum sama | Versi lama immutable; hasil/attempt v1 tetap v1, v2 tidak menghitung ulang lama |
| Assessment config/durasi/jadwal | Insert sekali per run/fase | UPDATE/DELETE ditolak trigger 0002 bahkan sebelum attempt; pilih run baru. Replay configure existing belum idempotent, jangan mengklaim sebaliknya |
| Learning config | Insert sekali/run; replay payload+waktu identik | Trigger 0004 immutable; versi/peta/prompt/rentang baru → run baru. Rencana sesi/prediksi/history tidak dibuat ulang |
| Material draft | Revisi melalui revision sebelum publikasi | Setelah publish, versi/index/chunk/binding immutable (0005); draft baru untuk perubahan. Reindex tidak merebind run existing |
| Dialogue config | Insert sekali/run | Payload immutable (0006); `unavailable_since` boleh berubah sebagai status operasional, bukan penggantian model/naskah/rubrik. Versi baru → run baru |
| Release/paket pascaposttest | Release identik idempotent; paket checksum sama replay | Trigger 0007 immutable. Jangan memindah jadwal release yang sudah tersimpan atau mengubah paket di bawah peserta |
| Attempt/evidence/dialog | Autosave revision; event baru; finalisasi server | Hasil final, identity/order/deadline/scoring version dan treatment snapshot dilindungi. Event learning append-only; dialog final immutable |

“Digunakan” mencakup binding corpus, konfigurasi tersimpan, attempt/sesi, release dan job dialog yang merujuknya. Untuk perubahan yang memerlukan run baru, enrollment/akun existing tidak otomatis dapat disalin oleh CLI saat ini. Selesaikan kebutuhan enrollment tambahan secara eksplisit, bukan membuat identitas ganda untuk menyiasati penelitian. Status model unavailable, lease/retry worker, dan revisi material draft bukan perubahan versi ilmiah.

## 8. Skema dan urutan migrasi

**Tidak diperlukan migrasi baru untuk 10B.1 maupun kontrak pencatatan non-fixture terbatas.** Flag akun/run/kelas/enrollment, konfigurasi JSON, versi/pin, revision, event dan release sudah tersedia. SQL 0010 sudah mengganti `learning_fixture_only` dengan kecocokan payload; tidak perlu menambah role ADMIN/OPERATOR atau mengubah DRAFT-only.

Jika instalasi tertinggal, urutan operasional implementasi kelak adalah: identifikasi ledger tanpa mutasi → backup/salinan terisolasi → uji upgrade migrasi existing berurutan 0000–0010 sesuai ledger → pastikan config/event/hasil lama tidak berubah dan replay aman → baru ajukan penerapan pada DB tujuan yang diizinkan. Jangan mengedit SQL lama, `drizzle-kit push`, mengubah marker mode, atau mereset DB berisi data. Audit ini tidak menerapkan urutan tersebut.

Kontrak evaluator/media lengkap mungkin memerlukan struktur tambahan setelah paket/keputusan tersedia; belum ada alasan untuk membuat migrasi spekulatif. Dahulukan validasi payload versi baru pada skema existing bila memadai. Bila ada kebutuhan constraint/tabel baru yang terbukti, susun migrasi additive berikutnya, uji DB kosong **dan upgrade berisi data**, cek nullable/backfill eksplisit serta preservasi pin/hasil. Aktivasi RESEARCH dan migrasi mode bukan bagian 10B.

## 9. Sub-tahap, dependensi, dan acceptance criteria

Nomor berikut adalah kontrak pekerjaan berikutnya, bukan klaim implementasi baru. Gunakan kembali baseline yang sudah tersedia; tiap tahap menunjukkan gap, tes baru yang relevan, dan bukti aktual. Bagian yang tergantung bahan tetap berstatus blocked tanpa menghambat bagian independen.

| Sub-tahap | Lingkup/dependensi | Acceptance criteria dan bukti wajib |
| --- | --- | --- |
| **10B.1 audit/kontrak** | Dokumen ini; tanpa perubahan runtime | Semua area dan guard G01–G29 tercatat; hak tidak diperluas; existing vs usulan jelas; kebutuhan skema/keputusan/batas 11 tertulis; diff hanya dokumentasi, perubahan pengguna utuh |
| **10B.2 provisioning dan konsistensi akses** | Reuse CLI akun/run/kelas/enrollment; perbaiki gap yang disetujui saja | Guru/siswa/peneliti false baru bisa login; role/flag/class/run mismatch dan akun nonaktif ditolak; rollback tidak meninggalkan credential/enrollment parsial; kelas replay/concurrent aman; akun existing tidak ditimpa; signup/CSRF/spoof/lintas kelas ditolak; CONTROL remediasi ditolak; run tetap DRAFT |
| **10B.3 konfigurasi dan readiness** | 10B.2, paket PRE/POST/peta/jadwal eksplisit | Draft tanpa opt-in/fase salah, fixture di run false, pasangan PRE/POST tidak cocok, mapping hilang/duplikat/konsep salah, jendela invalid ditolak; enam prompt wajib; prasyarat per kemampuan/alasan konsisten di DTO dan mutasi; missing bahan tidak diisi otomatis; konfigurasi lama/hasil immutable; no new migration jika schema cukup |
| **10B.4 materi, dialog, dan pencatatan siswa** | 10B.3; sumber/naskah sah untuk dialog | PRE final → sesi sesuai rencana → save/submit/reload/resume ack; false tetap UNASSESSABLE tanpa transisi/kuota bantuan akibat submit; evaluator fixture/media ditolak; corpus false terikat + rubrik cocok; protected stages tanpa koreksi; output invalid/sumber tidak cukup/timeout/late/stale tidak lolos; versi/audit false benar; kunci/kategori PRE tidak bocor |
| **10B.5 jadwal/release dan regresi kontrak** | 10B.2–4, POST kompatibel | Guru kelas sendiri/peneliti release; asing/siswa ditolak; subset waktu valid; replay/concurrent sama aman dan konflik berbeda ditolak; PRE belum final tidak mulai POST; learning cutoff server dipertahankan; peserta belum tuntas/video belum lengkap tetap POST dengan snapshot false; followup unavailable tidak menghalangi hasil utama |
| **10B.6 pembelajaran penuh — bersyarat** | Paket semua tahap, rubrik/evaluator utama/fallback, media dan keputusan terkait disetujui | Delapan tahap MSC/LK dan refleksi/penerapan SC memakai bahan sah; prioritas penilaian/counter/prediksi/technical exception sesuai PRD; tidak memakai kata/rentang/petunjuk fixture; media tiga nilai/satuan/kontrol/video tervalidasi; kasus jawaban salah/ambigu/output invalid/outage tidak false-pass; K01/K02 tetap diblokir kecuali keputusan resmi. Tidak boleh dianggap selesai dari 10B.4 |

Uji implementasi dilakukan pada DB kosong/salinan upgrade terisolasi, bukan DB aplikasi. Suites relevan existing: `test:auth`, `test:assessment`, `test:development`, `test:learning`, `test:materials`, `test:material-management`, `test:dialogue`, `test:posttest`, `test:monitoring`; tambah kasus gap pada suite yang sesuai. Jalankan typecheck/lint/build ketika kode berubah; tes HTTP sesi nyata serta browser keyboard/mobile/reload/double-submit pada alur terdampak. Mock model/data sintetis hanya bukti kontrak teknis. Uji mutu bahan/model aktual dicatat terpisah.

**Kriteria keluaran 10B terbatas:** jalur DEVELOPMENT non-fixture, kemampuan/ketidaktersediaan jujur, kontrol akses dan integritas terbukti; tidak menyebut pembelajaran penuh selesai. Jika pengguna bermaksud 10B mencakup seluruh remediasi, 10B.6 wajib dan status tetap belum selesai selama dependensinya belum tersedia. Impor pembahasan/followup non-fixture G25 adalah perluasan terpisah yang perlu disepakati, tidak wajib untuk POST atau pencatatan awal.

## 10. Batas 10B terhadap Tahap 11

10B menyiapkan dan menguji kontrak fitur DEVELOPMENT non-fixture beserta regresinya. Tahap 11 menguji sistem terpadu/kesiapan penelitian: seluruh AC01–AC21, alur nyata lintas peran/perangkat, kualitas sumber/dialog/evaluator oleh penilai yang ditetapkan, model/hardware aktual, beban sekitar 35 pengguna (web/database terpisah dari Ollama), p50/p95/error/timeout/antrean, restart/pemulihan, backup/restore terisolasi, audit privasi dan tidak ada fixture/presenter pada RESEARCH, serta daftar bahan/keputusan/sign-off.

Tes build, health, indeks READY atau sukses chat bukan bukti kesiapan penelitian. Tahap 11 tidak boleh dipakai untuk menutupi belum adanya evaluator/paket inti; bawa dependensi yang belum selesai sebagai blocker. Tahap 11 juga tidak otomatis memberikan izin aktivasi/deploy. Rancangan mekanisme aktivasi mode, penghapusan/retensi dan perubahan constraint DRAFT-only memerlukan tugas/persetujuan terpisah. Tidak ada Tahap 10C yang otomatis dianggap selesai oleh dokumen ini.

## 11. Keputusan/bahan yang masih memerlukan pengguna

| ID | Yang perlu dipastikan/disediakan | Default aman sampai ada jawaban | Memblokir |
| --- | --- | --- | --- |
| U01 | Apakah perlu akun existing ditambahkan enrollment, pindah kelas, reset sandi, atau UI provisioning; siapa yang boleh mengeksekusi | CLI akun baru + kelas existing contract; tidak memberi RESEARCHER/guru kewenangan baru | Use-case tambahan 10B.2, bukan audit/jalur akun baru |
| U02 | Daftar peserta berkode, guru pemilik, kelas/run/group dan paket PRE/POST aktual serta status/izin draf | Tidak membuat akun/bahan aktual dari contoh; DRAFT tidak menjadi VALIDATED | Pengoperasian non-fixture nyata |
| U03 | Durasi/jadwal PRE, learning, POST; pause/pengacakan (K04); apakah cutoff learning harus mengikuti config atau release; R02 beberapa pertemuan | Jadwal eksplisit, satu hari; cutoff POST config existing; tidak pause/extend/acak opsi baru | Jadwal aktual/perubahan semantik waktu |
| U04 | Peta indikator/target/prioritas, enam prompt awal, paket seluruh tahap, rubrik/bantuan/soal penerapan, bukti ahli (K05/D27) | Pencatatan awal saja bila paket awal tersedia; tidak menghasilkan materi pengganti | 10B.3–4 sesuai kemampuan; 10B.6 penuh |
| U05 | Evaluator semantik, kriteria penerimaan oleh penilai, penanganan ambigu dan evaluator fallback K07 | UNASSESSABLE, tidak meloloskan/override guru | 10B.6 dan penelitian |
| U06 | PDF sah/naskah dialog bersumber, model lokal/digest; perangkat/hosting tanpa biaya dan benchmark (K06) | Dialog terbatas bila sumber/config/model belum siap; tidak memilih layanan berbayar | Dialog nyata dan kesiapan 11 |
| U07 | Rentang/model Pascal final, parameter per konsep, tabel cadangan, video dan mekanisme bukti menonton (K05/M04/M05) | Media false diblokir; klik link bukan selesai; tidak mengadopsi rentang demo | Penyelidikan non-fixture penuh |
| U08 | Penyelesaian konflik ulang jalur/restart dan keyakinan (K01/K02); cakupan CONTROL/R03 (K03) | Tidak restart/turun jalur/inferensi yakin; CONTROL tidak remediasi; enum/data lama utuh | Perilaku konflik dan penelitian, bukan semua pekerjaan independen |
| U09 | Perluasan pembahasan/followup non-fixture beserta paket alternatif tervalidasi | G25 tetap menolak; fitur menunggu konten, hasil POST tidak diubah | Perluasan pascaposttest, bukan release POST |
| U10 | Retensi/hapus/backup, penanggung jawab data dan penerimaan penelitian (K07) | Tidak hapus/konversi data/aktifkan RESEARCH/deploy | Kesiapan penelitian dan operasi produksi |

Tidak ada pertanyaan di atas yang harus dijawab untuk menyelesaikan audit 10B.1. Keputusan baru harus dicatat dengan sumber/pemberi/tanggal, dampak spesifikasi dan tes; dokumen rencana ini tidak menutup K01–K07 atau mengesahkan M04.

## 12. Verifikasi 10B.1

Pemeriksaan statis: penelusuran `fixture`, `isFixture`, `is_fixture`, `APP_MODE`, `DEVELOPMENT`, `RESEARCH`, `requireDevelopmentDatabase`, literal versi/payload demo, guard service/worker/UI, serta trigger immutable pada migrasi. Rujukan file lokal dan whitespace dokumen diperiksa. Tidak ada tes runtime baru; tidak ada perubahan schema, dependency, konfigurasi aplikasi atau data. Audit ini tidak menemukan isu Next.js baru yang terverifikasi untuk dikirim melalui agent feedback; temuan historis tidak dilaporkan ulang sebagai temuan sesi ini.
