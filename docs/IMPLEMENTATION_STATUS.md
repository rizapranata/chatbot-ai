# Status implementasi FluBot

Tanggal pembaruan: 3 Desember 2026 (Asia/Jakarta).

## Penyelarasan visual dashboard dengan wireframe HTML

Desain shell/dashboard siswa mengikuti HTML acuan: logo, navigasi, footer profil,
hero gelap, tabung fluida, timeline, kartu konsep dan font DM Sans/Manrope lokal.
Label data contoh tidak disalin. API dan izin AC07/AC13 tidak berubah. Sembilan tes
unit/markup, TypeScript, lint dan build Next dengan font lokal lulus. Verifikasi visual browser tetap terbuka
karena browser host tidak tersedia. Lihat docs/DASHBOARD.md untuk batas dan cara coba.

## Tahap 3 — shell/dashboard tersedia, dependensi dan verifikasi UI terbuka

Shell responsif dan dashboard tiga peran sudah diimplementasikan. Read model database
memproyeksikan data aman, guru difilter pemilik kelas, siswa hanya enrollment/sesinya,
peneliti seluruh cakupan database yang diizinkan. API GET /api/dashboard ditambahkan.
Tidak ada migrasi, dependency baru, perubahan data pengguna atau deployment.

Pemeriksaan: 9 tes unit/struktur markup, 15 integrasi auth/dashboard PostgreSQL,
production HTTP, build Next, TypeScript, ESLint dan diff check lulus. Test memakai
container flubot-stage3-audit dan database flubot_test_stage3, flubot_test_stage3_http,
flubot_test_stage3_redirect. Server verifikasi dihentikan oleh skrip; container test
dihentikan setelah selesai, volume tidak dihapus. Database Docker pengguna tidak diubah.

**Belum selesai:** rencana setelah pretest dan progres kegiatan membutuhkan entitas tes/
learning yang belum diimplementasikan; dashboard menampilkan status belum tersedia,
bukan nilai tebakan. Browser automation melaporkan host tidak tersedia; pengujian nyata
keyboard, layar kecil, interaksi disclosure dan pemulihan UI error masih terbuka.
AC07 parsial (privacy payload; bukan order tes), AC13 terverifikasi untuk scope dashboard.
Tidak mengklaim semua AC atau Tahap 3 penuh selesai. K01–K07/M04 tidak berubah.

Cara mencoba, kontrak, dan checklist sign-off: docs/DASHBOARD.md, docs/API_CONTRACT.md.
Langkah berikutnya: verifikasi browser dan sambungkan read model pascapretest ketika
Tahap 4/mesin pembelajaran menyediakan data. Tidak melanjutkan implementasi tes otomatis.


## Koreksi penggunaan provisioning stdin

Skrip sekarang menolak argumen filename dan input terminal interaktif dengan pesan
penggunaan redirection, bukan menunggu JSON tanpa penjelasan. Pemanggilan dengan
filename diuji: langsung exit 1 dan pesan yang benar; ESLint dan diff check lulus.
Tidak menjalankan provisioning akun pengguna atau rebuild image pada perubahan ini.
File akun*.json dikecualikan dari Git dan konteks build Docker karena berisi input
provisioning privat. Panduan AUTH.md diperbarui.

## Perbaikan build Docker — SWC

Error unduhan compiler saat next build ditangani melalui cache BuildKit, timeout
unduhan 300 detik dan preflight native SWC versi sama dengan Next. Bila paket opsional
tidak tersedia, skrip Docker memasangnya secara wajib pada direktori terisolasi dengan
retry npm; dependency/lockfile aplikasi tidak diubah. NODE_PATH menyediakan jalur itu
untuk resolusi module Next. Tidak ada perubahan izin database atau keputusan riset.

Verifikasi terbaru: build image final lulus, SWC Linux x64 16.4.6 berhasil dimuat,
TypeScript/build Next lulus, lint/sintaks skrip serta git diff --check lulus. Compose
project flubot-docker-verification dengan database fixture terpisah lulus startup,
migrasi, health/login, penolakan API tanpa sesi, provisioning, cookie sesi dan login
setelah stop/start. Container uji dihentikan tanpa menghapus volume; .env.local dan
.env.docker pengguna tidak dibaca/diubah untuk pengujian ini.

Belum diuji: instalasi cadangan npm (pnpm sudah menyediakan SWC pada build ini), arm64,
PC Windows pemilik tesis dan backup/restore. Status berhasil ini menggantikan batas
verifikasi Docker sebelumnya di bawah. Cara mencoba ulang ada di DOCKER_SETUP.md.

## Pilihan terbaru: menjalankan seluruh aplikasi melalui Docker

Arahan terbaru pengguna menggantikan pilihan native sebelumnya. Dockerfile dan
compose.yaml menjalankan Next + PostgreSQL dengan migrasi sebelum startup, volume
persisten dan port aplikasi loopback. .env.docker.example tidak memuat credential;
.env.local pengguna tidak diubah. DOCKER_SETUP.md adalah panduan utama; panduan native
menjadi alternatif. Tidak ada perubahan AC fitur atau keputusan riset (AC13/AC21 tetap
pada capaian Tahap 2). Konfigurasi Compose (`docker compose config --quiet`) dan git diff --check lulus.
Build Docker benar-benar dicoba: image Node berhasil diunduh dan pemeriksaan lockfile
lulus, tetapi pnpm install gagal karena timeout unduhan @next/swc-linux-x64-gnu dan
TypeScript dari npm setelah retry. Build aplikasi, startup Compose, migrasi/login dalam
container belum terverifikasi. Tidak menjalankan smoke test seolah build berhasil.
Uji Windows/PC pemilik tesis dan backup/restore belum dilakukan. Langkah berikutnya:
ulangi build pada koneksi registry yang berfungsi, lalu verifikasi health, provisioning,
login dan persistensi stop/start. Tidak ada container aplikasi baru yang dijalankan.

## Riwayat pilihan sebelumnya: instalasi native

PostgreSQL native menjadi alur standar sesuai arahan pengguna; Docker tidak diperlukan.
README, .env.example dan LOCAL_SETUP.md diperbarui; compose.development.yaml dihapus.
Tidak mengubah .env.local pengguna, dependency, schema atau data. Skrip koneksi/migrasi
memakai DATABASE_URL sehingga tidak terikat Docker. Instalasi PostgreSQL pada komputer
pemilik tesis serta koneksi native belum diuji. Pemeriksaan perubahan ini: referensi
konfigurasi dan git diff --check, tanpa mengulang tes auth untuk perubahan dokumentasi.

## Tahap 2 — autentikasi

Implementasi auth development selesai. Tahap 0 direview dan identifier internal Better
Auth disetujui pengguna. Tahap berikutnya belum dimulai; penelitian belum boleh aktif.
Catatan Tahap 1 di bawah bersifat historis; pernyataan auth belum tersedia di catatan itu
sudah digantikan status Tahap 2 ini.

### Perubahan

- Better Auth 1.7.29, migrasi tabel library, relasi akun domain, enabled dan throttle DB.
- Username/kode tanpa email pribadi; alias UUID@accounts.flubot.invalid hanya internal.
- Sesi cookie aman, expiry absolut, logout, pesan gagal, redirect per peran dan pengecekan
  akses server. Role/kelas tidak dapat ditetapkan client; signup library juga tertutup.
- CLI provisioning development melalui stdin, data fixture berlabel, transaksi dan
  enrollment wajib untuk siswa. Tidak ada endpoint provisioning publik.
- Halaman masuk di `src/app/(auth)/login/page.tsx`, URL `/login`; ruang peran minimal.
- Kontrak API, panduan auth, environment example dan README diperbarui.

URL login diperbarui dari `/masuk` menjadi `/login` sesuai permintaan pengguna.
Redirect awal, sesi berakhir, logout, dokumentasi operasional dan skrip uji HTTP
sudah mengikuti URL baru. Regenerasi route types, TypeScript, ESLint sumber terkait
dan git diff --check lulus setelah perubahan. Uji HTTP/browser belum diulang untuk URL
baru; bukti HTTP di bawah berasal dari sebelum penggantian URL.

### Bukti pemeriksaan

| Pemeriksaan | Hasil |
| --- | --- |
| Unit Vitest | 7/7 lulus |
| Integrasi fondasi PostgreSQL | 5/5 lulus pada verifikasi Tahap 2 sebelumnya |
| Integrasi Better Auth/PostgreSQL | 11/11 lulus pada verifikasi Tahap 2 sebelumnya |
| ESLint | Lulus |
| TypeScript | Lulus setelah regenerasi types untuk lokasi halaman baru |
| Production build FLUBOT_VERIFY=1 | Lulus, route /masuk tetap terdaftar |
| Production HTTP setelah pemindahan route | Lulus pada database kosong flubot_test_stage2_routegroup |
| git diff --check | Lulus |

HTTP mencakup migrasi + fixture + provisioning CLI, halaman login/ruang tiga peran,
akses API langsung, penolakan spoof role dan signup, logout serta expiry. Pengujian
menggunakan container lokal flubot-stage2-route-audit, hanya data sintetis. Server HTTP
verifikasi dihentikan oleh skrip. Container dihentikan setelah verifikasi tanpa menghapus
datanya. Server development pengguna tidak dihentikan.

Integrasi auth mencakup cookie HTTPS, input eskalasi role/kelas, sesi palsu, akses lintas
kelas, role/akun nonaktif dibaca ulang, signup bawaan, CSRF, throttle paralel dan rollback
provisioning. Tidak mengklaim seluruh AC lulus hanya dari tes auth.

### AC terkait dan batas

**AC13 sebagian:** izin guru kelas sendiri, peneliti dan siswa sudah diuji pada scope
akun/kelas. Larangan override tahap guru menunggu implementasi kegiatan/posttest.
**AC21 fondasi:** tidak ada kontrol presenter/seed di mode penelitian; fixture ditolak.
**AC14 prasyarat:** persistence/sesi tersedia, belum autosave kegiatan atau dua tab.

Belum diuji: browser visual/mobile/keyboard, clean install mesin lain, beban 35 siswa,
backup/restore, deployment dan fitur penelitian. Pendaftaran undangan, reset password
operator dan provisioning RESEARCH belum tersedia. K01–K07 tetap terbuka; M04 sementara.
Bahan/config wajib belum lengkap, run tetap DRAFT; tidak ada nilai tebakan.

Jalankan sesuai README dan docs/AUTH.md: konfigurasi env, db:migrate, db:fixtures,
auth:provision melalui stdin, pnpm dev, lalu /login. Lanjut Tahap 3 hanya setelah
instruksi pengguna sesuai DEVELOPMENT_PLAYBOOK; tidak membuat dashboard kegiatan dahulu.

---

# Catatan verifikasi Tahap 1

Tanggal: 1 Desember 2026 (Asia/Jakarta).

## Status tahap

**Tahap 1 selesai untuk lingkup fondasi yang dapat dicoba dan diverifikasi.**
Tahap 0 telah direview pengguna. Tahap 2–11 belum dikerjakan; aplikasi belum siap penelitian.
Schema autentikasi library tetap ditunda sesuai keputusan bersyarat Tahap 0.

## Perubahan

- `src/config/env.ts`: Zod, mode eksplisit, URL PostgreSQL, batas koneksi dan guard CLI
  DEVELOPMENT lokal; error hanya nama field tanpa nilai rahasia.
- `src/server/db/`: pool pg/Drizzle, readiness schema/marker, schema akun domain,
  research run, kelas, enrollment dan sesi partisipasi. Satu database terikat satu mode.
- `drizzle/`, `drizzle.config.ts`, `scripts/migrate.ts`: SQL/snapshot awal dan migrasi
  development berledger, transaksi, advisory lock, pengecekan DB awal kosong.
- `fixtures/development/`, `scripts/fixtures.ts`: data sintetis berlabel, transaksi dan
  replay idempotent; menolak RESEARCH, DB remote, marker lain dan record non-fixture.
- `src/server/http/`, `policies/`, `services/`, `src/app/api/`: wrapper request ID,
  error aman, policy selalu menolak akses bisnis, health minimal dan catch-all 401.
- `next.config.ts` dan `src/instrumentation.ts`: validasi environment runtime; build
  tidak membutuhkan credential. FLUBOT_VERIFY memilih direktori verifikasi terpisah.
- `.env.example`, `compose.development.yaml`, README dan `docs/API_CONTRACT.md`:
  konfigurasi tanpa credential, PostgreSQL loopback persisten dan kontrak API.
- `tests/`, konfigurasi Vitest dan scripts package: uji unit/integrasi, typecheck,
  migrasi dan fixture. Alias `@/*` kini menuju src.
- Font sistem menggantikan Google Fonts agar build tidak perlu mengunduh font.
  ESLint/Git mengabaikan direktori build verifikasi dan pnpm store lokal.
- Next dev otomatis menghasilkan `AGENTS.md` root; instruksinya dibaca. Folder
  spesifikasi aktif `AGENTS/` tidak diubah dan tetap diabaikan Git seperti sebelumnya.

Tidak ada login, CRUD bisnis, instrumen, konten AI, aktivasi RESEARCH atau deployment.
Tidak mengubah data penelitian. Semua database yang dimutasi adalah database fixture
baru pada container khusus tugas ini. Sesi awal adalah partisipasi, **bukan sesi login**;
akun tidak menyimpan password, token, email atau nama asli.

## Versi aktual

Existing dipertahankan: Next/eslint-config-next 16.4.6, React/React DOM 19.3.0,
Tailwind dan loader Turbopack 4.3.3, TypeScript 5.9.3, ESLint 9.39.5.
Node 22.23.0, pnpm 11.5.0; PostgreSQL uji 16.14 (image postgres:16-alpine).

Dependency baru dipin: drizzle-orm 0.45.4, pg 8.23.1, Zod 4.6.7, server-only 0.0.1,
@next/env 16.4.6, drizzle-kit 0.31.11, @types/pg 8.23.1, tsx 4.23.15, Vitest 5.1.2.
@types/node diselaraskan dari seri 20 ke 22.20.7 untuk runtime dan peer Vitest.
`esbuild` diizinkan menjalankan install script untuk tooling; kebijakan sharp dan
unrs-resolver existing tetap false. Tidak ada peer dependency issue pada pemeriksaan akhir.
Registry memperingatkan ESLint existing tidak lagi didukung dan dua dependency transitif
Drizzle deprecated; tidak mengganti stack/linter di luar lingkup Tahap 1.

## Bukti pemeriksaan aktual

| Pemeriksaan | Hasil akhir |
|---|---|
| ESLint (`node_modules/.bin/eslint .`) | Lulus, exit 0 |
| Typegen + tsc (`next typegen && tsc --noEmit`) | Lulus, exit 0 |
| Vitest unit | 5/5 lulus |
| Vitest PostgreSQL integrasi | 5/5 lulus pada database kosong; diulang pada DB test baru setelah perbaikan CLI |
| Peer dependency (`pnpm peers check`) | Tidak ada issue |
| Build (`FLUBOT_VERIFY=1 node node_modules/next/dist/bin/next build`) | Lulus termasuk TypeScript/prerender; health/catch-all dinamis |
| Startup production dengan konfigurasi invalid | Exit nonzero; nama field dilaporkan, nilai rahasia tidak tampil |
| Startup production normal | Halaman `/` 200, health 200, GET API bisnis 401 |
| Startup production dengan DB tidak tersedia | Health 503, pesan tersanitasi |
| APP_MODE=RESEARCH pada DB DEVELOPMENT | Health 503; mode tidak dapat dilabel ulang hanya melalui env |
| HTTP development | Health 200; POST accounts/sign-up/seed masing-masing 401, termasuk spoofed role/cookie |
| Request ID/cache | ID buatan server cocok header/body, ID client diabaikan, no-store |
| Database dihentikan lalu dipulihkan | Health 503 saat mati (terukur 164 ms); kembali 200 tanpa restart aplikasi |
| `git diff --check` | Lulus |

Uji integrasi mencakup migrasi awal, replay migrasi, marker mode, fixture berlabel dan
idempotent, larangan CLI RESEARCH, username unik/lowercase, FK lintas run, pencegahan
aktivasi run, urutan timestamp sesi, pembatasan penghapusan akun berelasi, penolakan
fixture pada DB non-fixture dan koneksi ditolak. Semua 10 tes adalah fondasi, bukan
bukti kualitas instrumen/penelitian.

Database test: `flubot_test_stage1` dan `flubot_test_stage1_final`, dibuat baru pada
container `flubot-stage1-audit`, hanya fixture. Server HTTP verifikasi telah dihentikan;
container uji dihentikan setelah pengujian, datanya tidak dihapus. Server dev pengguna
yang sudah berjalan tidak dihentikan oleh agent.

## Temuan selama verifikasi dan penyelesaiannya

- Export runtime pada route tidak kompatibel dengan Cache Components; memakai default
  Node dan `connection()` sebelum wrapper, sesuai dokumentasi Next lokal.
- Build awal pada direktori default mengalami panic port internal Turbopack meski
  diulang dengan izin proses tambahan. Build pada direktori verifikasi terpisah berhasil.
  Penyebab internal belum dibuktikan; tidak menghapus cache/server dev pengguna.
- Pemeriksaan NEXT_PHASE dalam instrumentation terlipat saat build sehingga melewati
  validasi runtime. Guard itu dihapus; validasi juga dijalankan saat Next config dimuat
  untuk fase dev/start. Smoke test menegaskan konfigurasi invalid kini ditolak.
- ESLint sempat membaca kode generated direktori verifikasi. Direktori generated kini
  dikecualikan secara eksplisit; lint sumber akhir lulus.
- Satu upaya menghentikan container sempat tidak dieksekusi karena limit layanan review
  otomatis. Sesudah pengguna meminta lanjut, tindakan berhasil dan pengujian selesai.

## AC PRD terkait

- **AC13 sebagian/fondasi:** API bisnis menolak semua akses tanpa auth. Login, peran,
  scope kelas, dan akses peneliti sebenarnya baru diuji setelah Tahap 2; belum lulus penuh.
- **AC14 prasyarat:** storage persisten, transaksi migrasi/fixture dan constraint tersedia.
  Autosave, retry, dua tab dan deadline belum diimplementasikan/diuji.
- **AC21 sebagian/fondasi:** tidak ada API seed/presenter, fixture ditolak pada RESEARCH,
  run tidak bisa aktif. Jalur SC dan posttest/video masih tahap berikutnya.
- AC lainnya tetap belum diimplementasikan atau belum diverifikasi sebagai fitur.
  Build dan 10 tes fondasi tidak berarti AC01–AC21 lulus keseluruhan.

## Keputusan dan hambatan tetap terbuka

K01–K07 tetap terbuka; M04 sementara. PDF/instrumen/media/rubrik/rentang/config wajib
belum lengkap. Semua ResearchRun dibatasi DRAFT oleh constraint, tanpa durasi tebakan.
Schema versi konten dan manifest aktivasi akan ditambahkan pada tahap terkait.

Better Auth belum dipasang atau diuji end-to-end. Dokumentasi resminya masih mensyaratkan
email saat sign-up username. Tidak dibuat email pribadi/palsu atau sesi kriptografi
sendiri. Tahap 2 perlu memutuskan provisioning/identifier teknis yang disetujui, lalu
menghasilkan schema library dan membuktikan semua endpoint bawaan tertutup sesuai policy.

Belum diuji: clean install pada mesin lain, browser visual/mobile/keyboard, auth,
RBAC lintas kelas nyata, RAG/AI/media, beban 35 siswa, backup/restore dan deployment.
HTML wireframe lokal sudah diperiksa statis pada Tahap 0; belum uji interaksi browser.

## Cara menjalankan dan langkah berikutnya

Ikuti README: `pnpm install --frozen-lockfile`, salin `.env.example` ke `.env.local`,
isi credential development lokal, jalankan compose, `pnpm db:migrate`, opsional
`pnpm db:fixtures`, lalu `pnpm dev`. Health di `/api/health`; API bisnis tetap 401.
Jangan gunakan URL database penelitian. Detail format/error: `docs/API_CONTRACT.md`.

Berikutnya hanya setelah instruksi Tahap 2: finalisasi identitas/provisioning auth,
login/logout/sesi dan pengujian izin. Tidak meneruskan ke fitur tes/chat atau menutup
keputusan penelitian sebagai bagian Tahap 1.
