# Rencana teknis FluBot — Tahap 0

Tanggal audit: 1 Desember 2026 (Asia/Jakarta). Status: siap ditinjau sebelum Tahap 1.
Dokumen ini menetapkan rencana implementasi, bukan mengubah metode penelitian atau
menyatakan aplikasi siap penelitian. Tidak ada fitur/dependency yang ditambahkan pada tahap ini.

## 1. Dasar dan batas audit

Repository: `/Users/rizapranata/Public/Projects/nextjs/chatbot-ai`.
Spesifikasi aktif yang dibaca: `AGENTS/BRD.md`, `AGENTS/PRD.md` (v0.3),
`AGENTS/DECISIONS.md`, `AGENTS/IMPLEMENTATION_PROMPTS.md`,
`AGENTS/DEVELOPMENT_PLAYBOOK.MD`, `AGENTS/README.md`, dan `AGENTS/CHANGELOG.md`.
README root, manifest, importer lockfile, konfigurasi dan semua kode aplikasi juga diperiksa.
Tidak ditemukan AGENTS.md di repository atau direktori induk yang diperiksa.
Tidak memakai docs/archive atau salinan dokumen lain sebagai spesifikasi aktif.

Folder `AGENTS/` diabaikan Git. Ini risiko reproduksibilitas: clone baru tidak membawa
spesifikasi lokal. Rencana sebelum implementasi bersama: sepakati pelacakan dokumen aktif
atau sumber versi yang dapat diakses tim; audit ini tidak mengubah `.gitignore`.
README root masih dokumentasi starter, belum petunjuk operasional FluBot.

Wireframe online: https://flubot-wireframe-tesis-281126.vernallatte8.chatgpt.site/#/.
Akses online gagal (browser host tidak tersedia, curl gagal DNS, pembaca web tidak
mendapat halaman). Pengguna kemudian memberikan salinan HTML lokal yang dinyatakan sama:
`/Users/rizapranata/Documents/ChatGPT/chatbot-ai/flubot-demo/FluBot-Demo.html`.
File berhasil dibaca secara statis, tanpa diubah atau disalin ke aplikasi.
Ukuran 119999 byte; SHA-256:
`3fa2fdf88698024156e98c88ad7ce2916f1359f79187a2afe5423954981d5533`.
Kesamaan dengan versi online mengikuti keterangan pengguna, belum dibandingkan langsung.

Temuan dari HTML/CSS/JavaScript lokal:

- Judul “FluBot · Ruang belajar fluida”, bahasa Indonesia; body DM Sans dan heading
  Manrope melalui Google Fonts. Warna utama `#166b60`, gelap `#123e40`, teks `#19383e`,
  latar `#f4f7f7`, mint `#e9f3ee`, garis `#dce5e4`. Ini referensi desain, bukan dependency wajib.
- Shell desktop: sidebar 232 px, topbar 84 px, konten maksimum 1250 px; kartu radius
  16 px, tombol utama tinggi minimum 46 px. Layout chat dan tes memakai panel samping.
- CSS memiliki breakpoint 1100/800 px; dongkrak tambahan 550 px. Pada layar kecil,
  sidebar menjadi navigasi atas, grid satu kolom, navigator tes berpindah ke atas.
  Ada focus-visible, label, live status dan reduced-motion CSS; keberhasilannya belum diuji browser.
- Route siswa mencakup `/masuk`, `/daftar`, `/orientasi`, `/siswa`, `/tes/pre/petunjuk`,
  `/tes/pre`, `/diagnosis`, `/belajar`, `/chat`, `/riwayat`, `/tes/post/petunjuk`, `/hasil`.
  Layar tes memuat tiga tier, navigator, review dan status kelengkapan.
- Route guru: `/guru`, `/guru/peserta`, `/guru/detail`, `/guru/sesi`, `/guru/materi`,
  `/guru/pelaksanaan`. Ada jalur kontrol, pusat demo, peta layar dan catatan keputusan.
  Belum ditemukan ruang peneliti tersendiri; hak peneliti tetap harus dibangun sesuai PRD.
- Form login meminta kode peserta/nama pengguna dan kata sandi, tanpa email.
  Register demo memakai nama panggilan/kode kelas; ini bukan izin pendaftaran publik.
  Pemilihan peran pada demo tidak boleh menjadi otoritas peran server.
- Skrip v0.2 menimpa perilaku lama: rencana pretest tanpa kategori, urutan konsep,
  release posttest guru, dua butir followup dan pemblokiran restart konflik.
  Skrip v0.3 menambah dongkrak SVG di iframe srcdoc, status PDF read-only guru,
  serta pengamatan sebelum video sebelum analisis. Menyalin fungsi versi awal saja
  akan membawa aturan usang, misalnya posttest mensyaratkan seluruh konsep selesai.
- Dongkrak mengunci F1/A1, merekam tiga A2 numerik unik serta p1/p2/F2, dan mengarsip
  rangkaian. Pengamatan/video aktif direset saat data berubah. Ini implementasi demo
  client-side; perhitungan, validasi dan penyimpanan otoritatif wajib dipindahkan ke server.
- Data disimpan dalam localStorage `flubot-wire-v1`. Bank soal/kunci, contoh jawaban,
  seed, timeout/fallback simulasi dan tombol presenter `demo_simulated` ada dalam HTML.
  Seluruhnya tidak boleh diimpor sebagai instrumen atau kontrol penelitian.
- Video aktual dan PDF tidak tersedia dalam demo. Klik presenter menyimulasikan
  selesai menonton; tidak membuktikan playback. Materi fisika demo tidak menjadi sumber AI.

Keputusan porting: ambil tema, susunan layar, label dan pola komponen yang sesuai PRD;
implementasikan kembali izin, waktu, nilai, evidence dan transisi pada server. Gunakan
font lokal/sistem bila diperlukan agar build tidak bergantung jaringan. Jangan membawa
seluruh HTML sebagai halaman produksi atau menyalin patch handler demo berlapis.
HTML sumber tetap di lokasi pengguna, tanpa perubahan.

Empat blok JavaScript inline lulus `node --check` setelah ekstraksi sementara; skrip
bukan dijalankan, dan skrip iframe dalam string srcdoc belum diperiksa secara terpisah.
Audit visual, responsivitas, keyboard, interaksi dan persistensi runtime belum dilakukan
karena browser host tidak tersedia. Review visual tetap diperlukan sebelum Tahap 3/6.
Tidak menambah sumber materi fisika dari internet.

## 2. Inventaris repository dan versi aktual

| Bagian | Kondisi saat audit |
|---|---|
| `src/app/page.tsx` | Halaman starter Next.js, belum layar FluBot |
| `src/app/layout.tsx` | Metadata starter, `lang=en`, font Geist melalui next/font/google |
| `src/app/globals.css` | Tailwind dan tema terang/gelap dasar |
| `src/proxy.ts` | Fungsi kosong, matcher dashboard; tidak memberikan otorisasi |
| Direktori kosong | `src/app/(public)`, `(auth)`, `(dashboard)`, `api`; `src/config`, `features`, `stores`, `schemas`, `components`, `hooks`, `lib` |
| `public/` | Ikon starter; tidak ditemukan PDF, video, instrumen atau simulator |
| Konfigurasi | Next/Turbopack, TypeScript strict, ESLint Next, pnpm workspace |
| Database/auth/AI/tests | Belum ditemukan implementasi atau dependency langsung |
| `docs/` | Status pemeriksaan awal; rencana teknis ini |

| Paket/runtime | Aktual | Keputusan |
|---|---|---|
| Node | 22.23.0 | Pertahankan baseline lokal; memenuhi engines Next >=20.9.0 |
| pnpm | 11.5.0 | Sesuai packageManager; gunakan pnpm dan pnpm-lock.yaml |
| Next.js / eslint-config-next | 16.4.6 / 16.4.6 | Pertahankan |
| React / React DOM | 19.3.0 / 19.3.0 | Pertahankan |
| TypeScript | 5.9.3 | Pertahankan strict mode |
| Tailwind / @tailwindcss/turbopack | 4.3.3 / 4.3.3 | Pertahankan loader existing |
| ESLint | 9.39.5 | Pertahankan konfigurasi Next |
| @types/node | 20.19.43 | Audit selisih tipe Node 20 dengan runtime 22 saat memilih API server |
| @types/react / @types/react-dom | 19.3.3 / 19.3.0 | Pertahankan |
| Docker CLI | 26.0.0 | Tersedia; daemon/container belum diuji |

Versi paket utama dibaca dari node_modules dan sesuai lockfile; tipe dan plugin mengikuti
versi resolved lockfile. Lockfile berformat 9.0. Tidak ada instalasi/upgrade/downgrade.
Label versi bukan bukti audit keamanan atau verifikasi registry terkini.
`psql`, `postgres`, dan `ollama` tidak ditemukan pada PATH sesi; ini bukan bukti bahwa
tidak ada instalasi di lokasi lain/container. Tidak menginspeksi data database pengguna.

## 3. Stack terpilih untuk rencana

| Kebutuhan | Pilihan dan alasan | Waktu penambahan |
|---|---|---|
| Web/backend | Next.js App Router + TypeScript; pertahankan proyek dan satu bahasa domain | Existing |
| UI | Tailwind existing; shadcn/ui hanya komponen yang dibutuhkan | Tahap 2–3 |
| Database | PostgreSQL lokal/persisten, mesin yang sama di DEVELOPMENT dan RESEARCH; transaksi autosave dan pgvector | Tahap 1 |
| ORM | Drizzle ORM + pg, Drizzle Kit untuk migrasi terkontrol; tidak ada ORM existing yang perlu diganti | Tahap 1 |
| Validasi | Zod di server untuk env/input/kontrak; validasi client hanya pelengkap | Tahap 1 |
| Auth | Better Auth + Drizzle + username, kandidat bersyarat hasil pemeriksaan identitas di bagian 4 | Keputusan sebelum schema auth final; implementasi Tahap 2 |
| Form | React Hook Form + resolver Zod ketika form interaktif diperlukan | Tahap 2/4 |
| Data interaktif | TanStack Query untuk autosave/status/invalidation; Server Components untuk pembacaan awal | Tahap 3/4 |
| State UI | React state; Zustand ditunda sampai ada kebutuhan lintas komponen | Sesuai kebutuhan |
| AI | Adapter Ollama lokal melalui fetch server, model generasi dan embedding terpisah | Tahap 7–8 |
| PDF/retrieval | PDF.js (pdfjs-dist), pemeriksaan ekstraksi developer, PostgreSQL + pgvector | Tahap 7 |
| Simulator | React/SVG; perhitungan/bukti disahkan server, grafik sederhana tanpa library tambahan | Tahap 6 |
| Uji | Vitest untuk domain/integrasi, Testing Library sesuai UI, Playwright untuk e2e | Bertahap sejak Tahap 1 |

PostgreSQL menggantikan usulan SQLite di PRD bagian 9 pada level rencana teknis,
sesuai rekomendasi playbook; tidak ada database SQLite existing yang dimigrasikan.
Proposal Python perlu diselaraskan oleh pemilik tesis jika menerima TypeScript backend.
Tidak menambah backend Python atau dua ORM hanya untuk menyamakan redaksi proposal.

Versi dependency baru belum dipilih atau diklaim kompatibel. Saat tahap terkait dimulai,
periksa versi stabil, peer dependencies, engines, adapter dan uji integrasi pada versi
terpasang; simpan versi resolved di lockfile. Jangan menginstal seluruh daftar sekarang.
Tidak memilih layanan berbayar, hosting, atau model AI berdasarkan tebakan hardware.

## 4. Identitas dan auth: keputusan bersyarat yang dapat direview

Kebutuhan yang pasti: siswa login menggunakan kode/username dan rahasia autentikasi;
tidak membutuhkan email pribadi. Kode peserta bukan password. Role/kelas/kelompok
ditetapkan pengelola di server, nama–kode dipisahkan dan akses pemetaan hanya peneliti.
Usulan operasional: provisioning akun oleh pengelola, pendaftaran publik nonaktif;
undangan hanya jika kebijakan disetujui kemudian. Ini belum keputusan metodologi baru.

Playbook menyebut plugin username Better Auth tetapi sign-up standar memerlukan email.
Better Auth tidak terpasang, sehingga API provisioning, schema adapter, serta login
tanpa email pribadi belum diuji secara runtime. Rekomendasi belum menjadi auth final.
Tidak membuat email siswa, menebak email, atau menulis sesi/kriptografi sendiri.

Sebelum schema auth final Tahap 1, lakukan pemeriksaan kompatibilitas terisolasi dengan
fixture DEVELOPMENT pada versi library yang akan dipasang:

1. Pastikan kode/username dinormalisasi konsisten, unik, dan tidak dapat bertabrakan
   setelah perubahan huruf besar/kecil; ID internal terpisah dari nama dan kode tampilan.
2. Verifikasi API provisioning resmi dan kebutuhan kolom email. Jika library memerlukan
   email internal, ajukan desain identifier teknis nonpribadi secara eksplisit untuk review;
   jangan diam-diam mengaktifkan email palsu, verifikasi email atau pengiriman email.
3. Buktikan login username+password, logout, sesi kedaluwarsa/revokasi dan penyimpanan
   hash ditangani library; sesi server dan cookie HttpOnly/Secure sesuai lingkungan.
4. Buktikan endpoint bawaan sign-up/provisioning tidak dapat dipakai publik, client tidak
   bisa menentukan role/kelas, dan seluruh API bisnis memeriksa sesi serta cakupan kelas.
5. Uji rate limit login, respons gagal tanpa enumerasi akun, duplikasi username,
   eskalasi role, akses lintas kelas dan recovery lewat pengelola tanpa email pribadi.

Kriteria menerima Better Auth: seluruh kebutuhan tersebut terlayani tanpa memaksa email
pribadi atau melewati pembatasan provisioning. Jika tidak terpenuhi, catat bukti dan
review library auth matang lain; jangan memaksakan schema auth yang mengunci proyek.
Fondasi DB, health, error, request ID dan validasi env tetap dapat dikerjakan independen.
Relasi domain dapat memakai ID akun stabil, tetapi migrasi tabel library menunggu keputusan.

## 5. Temuan kompatibilitas dan perbaikan terjadwal

| Temuan | Implikasi dan tindakan |
|---|---|
| Alias `@/*` menunjuk `./*` | Bukan `src/*`; sebelum modul baru, pilih konsisten `@/src/...` atau ubah alias ke src dan audit seluruh import pada Tahap 1 |
| Proxy kosong | Bukan perlindungan dashboard/API; izin wajib di policy/service server Tahap 2 |
| `cacheComponents` / `partialPrefetching` aktif | Dikenali tipe Next terpasang; hindari cache lintas pengguna untuk data peserta, sesi, deadline atau izin |
| `experimental.agentFeedback` aktif | Konfigurasi existing valid secara tipe; review kebutuhan sebelum penggunaan penelitian |
| Font Google pada layout | Build dapat memerlukan jaringan; uji baseline dan rencanakan font lokal/sistem jika akses offline wajib |
| Tipe route generated di `.next/dev` | Typecheck berhasil pada workspace ini, belum membuktikan clone bersih; jalankan generate types sebelum typecheck CI |
| `allowBuilds` sharp/unrs-resolver=false | Pertahankan; belum dibuktikan seluruh fungsi native/image pada clean install |
| `.env*` diabaikan Git | Tahap 1 perlu pengecualian khusus `.env.example` tanpa credential |
| Tidak ada scripts test/typecheck | Tambahkan saat infrastruktur uji tahap terkait; audit memakai perintah tsc langsung |
| Belum ada backend/storage persisten | Local storage atau state client tidak boleh menjadi otoritas penelitian |

Lint dan typecheck baseline tidak menemukan error. Itu tidak membuktikan auth,
integritas penelitian, kompatibilitas seluruh dependency mendatang, atau kelayakan 35 pengguna.

## 6. Arsitektur dan pemisahan lingkungan

Alur: browser → Route Handler → validasi sesi/input/policy → service/transaksi →
PostgreSQL atau adapter AI. Server Components boleh memanggil service yang sama.
Route Handler menjadi kontrak utama autosave/chat/ekspor. Proxy hanya UX tambahan.

Rencana struktur menggunakan direktori existing bila sesuai:

- `src/app`: halaman, layout dan handler tipis; `src/features`: UI/schema per fitur.
- `src/server/db`: koneksi, schema dan akses data; `src/server/services`: use-case/transaksi.
- `src/server/policies`: peran, kepemilikan, kelas, fase dan jadwal.
- `src/server/learning`: klasifikasi, evaluator deterministik dan transisi.
- `src/server/ai`: retrieval, adapter, schema keluaran dan validasi keterdukungan sumber.
- `scripts`: provisioning, impor developer, migrasi/backup; `tests`: domain/integrasi/e2e.

Usulan `APP_MODE=DEVELOPMENT|RESEARCH`, berbeda dari NODE_ENV. Nilai invalid ditolak.
Gunakan database, akun koneksi dan storage terpisah untuk kedua mode. Fixture berlabel
hanya dapat dimuat lewat CLI development/test; server RESEARCH menolak konfigurasi fixture
atau evaluator fixture. Tidak ada endpoint seed/presenter, tombol lulus instan atau override
guru sebelum posttest. Build production sendiri tidak berarti RESEARCH siap diaktifkan.

Aktivasi ResearchRun memerlukan manifest kesiapan versi: instrumen, PDF, rubrik/naskah,
media, metode bukti video, durasi/jadwal, rentang simulasi, kebijakan kelompok, evaluator,
retensi dan keputusan relevan. Item wajib hilang menolak aktivasi dengan alasan spesifik.
Health aplikasi boleh hidup ketika penelitian diblokir. Snapshot versi dipasang pada run;
pergantian paket tidak mengubah sesi aktif diam-diam. Tidak mengaktifkan run pada Tahap 0/1.

Setiap API bisnis memeriksa scope pengguna/kelas; ID objek bukan izin. Response siswa
memakai DTO whitelist tanpa kunci/kategori pretest. Mutation memakai revision dan
idempotency, transaksi untuk race submit/autosave/timeout, waktu server untuk deadline.
Simpan audit transisi, actor, request ID, versi dan waktu tanpa password/token.

AI hanya menerima konteks minimum berpseudonim dan mengembalikan struktur tervalidasi;
tidak ada tools atau akses mutasi DB. Pemeriksaan source IDs dan dukungan klaim wajib,
bukan sekadar JSON valid. Retrieval hanya PDF diterbitkan, tervalidasi, dan sesuai snapshot;
video dan kunci tes tidak masuk corpus. Tanpa bukti: keterbatasan, bukan jawaban tambahan.

## 7. Urutan implementasi dan dependensi

| Tahap | Hasil konkret | Dependensi / batas selesai |
|---|---|---|
| 0 | Rencana dan status ini | Review sebelum Tahap 1; batas wireframe/auth tercatat |
| 1 | Env tervalidasi, error/request ID, health, DB/migrasi awal, pola service/policy, kontrak API | Rencana direview; DB development kosong; schema auth sesuai hasil kompatibilitas; API bisnis default tertutup |
| 2 | Provisioning, login/logout, sesi, role/kelas, pembatasan percobaan | Auth dipilih berdasarkan bukti; uji akses ilegal dan sign-up bawaan |
| 3 | Shell/dashboard per peran dengan data nyata dan empty/loading/error | Auth/scope; verifikasi visual HTML lokal; fitur belum tersedia jujur |
| 4 | Impor versi instrumen, pretest, autosave, deadline server, hasil immutable | Auth/DB; fixture draf berlabel; durasi penelitian wajib sebelum aktivasi |
| 5 | Mesin delapan tahap, evidence, counter, target dan resume | Diagnosis/rubrik; evaluator fixture development saja; K01/K02 tetap diblokir |
| 6 | Simulator/pengamatan/reset arsip/video gate | State machine; paket rentang/media penelitian dan bukti menonton masih menunggu |
| 7 | CLI impor PDF privat, metadata, review ekstraksi, chunk/embedding/retrieval | DB/pgvector + Ollama embedding; dapat dikerjakan independen dari UI simulasi |
| 8 | Adapter dialog, validasi sumber/output, antrean, timeout/fallback/audit | Mesin tahap + retrieval + naskah/rubrik tervalidasi; evaluator fallback K07 |
| 9 | Posttest release, hasil/pembahasan, followup terpisah | Mesin tes, policy jadwal, flag perlakuan; paket alternatif wajib |
| 10 | Monitoring/insiden/ekspor dan kelas | Semua record terkait; pseudonim, scope kelas, formula injection |
| 11 | Integrasi, e2e, load, recovery, backup/restore dan checklist penelitian | Bukti hardware/model/konten/keputusan; tidak otomatis deploy/aktifkan penelitian |

Tidak perlu menunggu semua K selesai untuk fondasi dan pengujian development. Kontrak
API awal Tahap 1 mencakup `GET /api/health` dengan status minimal tanpa rahasia; endpoint
bisnis ditambahkan saat fitur siap auth. Kontrak berikutnya harus menyebut method/path,
role/scope, input/output, revision/idempotency, kode error dan audit. Submit menerima
attempt ID, bukan nilai browser; transisi menerima evidence, bukan `passed=true`.

## 8. Pemetaan AC01–AC21 ke rencana verifikasi

Seluruh AC berikut berstatus **belum diverifikasi sebagai fitur**. Pemetaan bukan klaim lulus.

| AC | Tahap | Bukti uji yang wajib disediakan |
|---|---|---|
| AC01 | 5, 8 | Matriks delapan tahap; prediksi salah lengkap diterima tanpa koreksi; validasi feedback AI |
| AC02 | 5, 6 | Masalah tanpa pertanyaan ditolak; tiga nilai unik, satuan, kontrol dan rentang tervalidasi |
| AC03 | 5 | Dua klarifikasi per pertanyaan terpisah dari tiga petunjuk; resume tidak reset counter |
| AC04 | 5, 9 | Assisted bukan mastery; gagal penerapan tetap dapat posttest saat release |
| AC05 | 4 | Delapan kombinasi tier, FP/FN/lucky guess, UNANSWERED dan agregasi campuran |
| AC06 | 4 | Butir parsial menahan navigator; submit manual lengkap; timeout menyimpan kosong |
| AC07 | 3, 4, 9 | Order pre/post berbeda tersimpan; UI dan payload siswa tidak bocor kategori/kunci pretest |
| AC08 | 5, 9 | Hidrostatis→Pascal→Archimedes; release guru mengizinkan posttest walau belum selesai |
| AC09 | 4, 5, 9 | Hasil tes immutable; pengecualian teknis tidak menghapus MSC target lain |
| AC10 | 5 | Endpoint restart/ulang konflik ditolak; tidak ada field/inferensi keyakinan chat |
| AC11 | 9 | Dua butir followup per subkonsep relevan, paket alternatif valid, hasil terpisah, cegah followup ganda |
| AC12 | 8, 10 | Ekspor source_data dan ai_mode setiap giliran konsisten dengan DB |
| AC13 | 2, 3, 10 | Akses langsung API lintas kelas ditolak; peneliti sesuai scope; guru tidak override tahap |
| AC14 | 4, 5, 6, 8, 11 | Reload/resume/retry/dua tab, timeout vs autosave, respons AI terlambat; tidak hilang ack/duplikasi |
| AC15 | 11 | Beban 35 pengguna/90 menit, hardware/model/p50/p95/error/antrean; kualitas dinilai ahli; restore DB terpisah |
| AC16 | 7, 8 | Tanpa corpus/sumber cukup tidak mengarang; versi/halaman/source IDs benar; injection dan kebocoran kunci ditolak |
| AC17 | 7, 10 | Impor developer saja; PDF gagal tetap nonaktif; snapshot stabil; siswa tak dapat file, guru tak dapat upload |
| AC18 | 6 | F1/A1 terkunci, cm²→m² dan Pa benar; tiga A2 numerik unik; kosong/NaN/infinity ditolak server |
| AC19 | 6 | Reload pulih; reset arsipkan batch dan reset evidence aktif tanpa menghapus prediksi/bantuan; cadangan terpisah |
| AC20 | 6 | Video sesudah pengamatan, analisis sesudah video; membuka link/seek akhir tidak cukup; gagal media mempertahankan data |
| AC21 | 6, 9, 11 | Fixture/presenter ditolak RESEARCH; SC langsung refleksi; posttest release tidak tertahan video |

## 9. Hambatan penelitian dan keputusan terbuka

| Register | Yang masih diperlukan | Perilaku sementara yang aman |
|---|---|---|
| K01 | Prioritas dan batas ulang jalur/restart terhadap satu lintasan | Blokir transisi konflik; resume utuh tetap didukung |
| K02 | Kriteria yakin A14 tanpa melanggar A15 | Tidak ukur/inferensikan keyakinan chat |
| K03 | Peran kelompok kontrol pada modul tes | Modelkan konfigurasi; belum sah untuk RESEARCH; remediasi kontrol sebelum posttest tertutup |
| K04 | Durasi pre/post, pause, pengacakan opsi/antar siswa | Config wajib; jangan memakai 90 menit sebagai durasi tiap tes |
| K05 | Instrumen paralel, rubrik, petunjuk, prioritas, rentang, media dan tabel cadangan tervalidasi | Paket hilang memblokir fitur terkait/aktivasi; tidak membuat soal/sumber pengganti |
| K06 | Hardware, model, hosting/jaringan dan benchmark tanpa layanan berbayar | Adapter lokal; belum memilih hosting/model atau menjanjikan throughput |
| K07 | Retensi, hapus, backup dan evaluator fallback | Tidak otomatis meluluskan jawaban saat fallback; penelitian menunggu kebijakan |

M04 hanya izin sementara pengguna untuk memilih lalu mengunci F1/A1, membandingkan
minimal tiga A2. Tidak menetapkan rentang/model penelitian. PDF tervalidasi aktual,
tautan video per subkonsep, mekanisme bukti menonton dan paket alternatif belum tersedia
di repository yang diperiksa. Ketersediaan dokumen di luar repository belum diaudit.
Video wajib sesudah pengamatan; tidak dapat melewati gate dengan klik tautan.

Gerbang penelitian tambahan: validasi ahli/instrumen sesuai D19, persetujuan pembimbing,
penyelarasan proposal, bukti akses/integritas/kualitas AI dan recovery. Target 35 pengguna
dan respons rata-rata ≤10 detik adalah target, bukan hasil audit ini.

## 10. Cara mencoba dan memeriksa hasil Tahap 0

Review dokumen ini dan `IMPLEMENTATION_STATUS.md`. Aplikasi existing dapat dicoba dengan
`pnpm dev`, lalu `http://localhost:3000`; yang tersedia masih halaman starter.
Audit ini tidak menjalankan dev server atau mengklaim pengalaman browser sudah diuji.

Perintah baseline: `pnpm lint`, `pnpm exec tsc --noEmit --incremental false`, `pnpm build`.
Hasil aktual dan batas build dicatat di status implementasi. Pada clone bersih, gunakan
`pnpm install --frozen-lockfile` lalu generation types sesuai CLI Next terpasang sebelum
typecheck; clean install/generation types belum dijalankan pada audit ini.

Review sebelum Tahap 1 berfokus pada PostgreSQL/Drizzle, identitas tanpa email pribadi,
lokasi dokumen aktif, pemisahan mode dan urutan dependensi. Setelah rencana diterima,
mulai hanya Tahap 1; jangan sekaligus membangun login, tes atau chat.

## 11. Realisasi Tahap 1 — 1 Desember 2026

Rencana Tahap 0 telah direview pengguna dan fondasi diminta pada percakapan berikutnya.
Bagian inventaris Tahap 0 di atas adalah snapshot historis; status terkini ada di
`IMPLEMENTATION_STATUS.md`.

- PostgreSQL/Drizzle/pg dan Zod diterapkan; versi baru dipin di manifest/lockfile.
  Tipe Node diselaraskan ke seri 22 agar sesuai runtime dan peer dependency Vitest.
- Akun domain tanpa email/password/token; sesi awal berupa partisipasi per enrollment.
  Schema auth library belum dipaksakan. Dokumentasi resmi
  [Better Auth username](https://better-auth.com/docs/plugins/username) yang diperiksa
  masih menggunakan email wajib pada sign-up, meskipun sign-in dapat memakai username.
  Karena keputusan identifier internal belum ada, provisioning auth tetap pekerjaan Tahap 2.
- Koneksi memakai pool pg, batas timeout dan adapter Drizzle sesuai
  [dokumentasi Drizzle PostgreSQL](https://orm.drizzle.team/docs/get-started-postgresql)
  dan [node-postgres Pool](https://node-postgres.com/apis/pool). Versi stabil dipilih dari
  registry; contoh dokumentasi yang menyebut versi RC tidak diikuti.
- Database memiliki marker mode. CLI migrasi/fixture hanya DEVELOPMENT lokal;
  ResearchRun terbatas DRAFT di DB. Ini blokir sementara sampai gerbang penelitian
  diimplementasikan, bukan penetapan bahan/config penelitian.
- Alias `@/*` kini menuju src. Font sistem menggantikan unduhan Google Fonts.
  Cache Components tetap dipertahankan; route memakai `connection()` di luar wrapper
  error dan runtime Node default, sesuai dokumentasi paket Next terpasang.
- `FLUBOT_VERIFY=1` memilih `.next-verification` agar build/start pemeriksaan dapat
  berjalan terpisah dari server development pengguna. Direktori generated diabaikan Git/ESLint.
- Next dev menghasilkan `AGENTS.md` root secara otomatis. Instruksi di dalamnya dibaca;
  file ini berbeda dari folder spesifikasi aktif `AGENTS/` yang tetap tidak diubah.

Lihat `API_CONTRACT.md` untuk satu endpoint publik dan penolakan API bisnis;
README untuk start, migrasi dan fixture. Tidak ada library AI/form/auth yang dipasang
sebelum tahap terkait; K01–K07 dan M04 tetap pada status sebelumnya.


## Realisasi Tahap 2 dan persetujuan identitas (2 Desember 2026)

Pengguna menyetujui identifier internal UUID@accounts.flubot.invalid untuk Better Auth;
keputusan bersyarat Tahap 0 tentang identitas kini terpenuhi tanpa email pribadi siswa.
Better Auth 1.7.29 terpasang dengan adapter Drizzle, username plugin dan migrasi kedua.
AUTH.md dan API_CONTRACT.md menjadi kontrak operasional auth saat ini.

Sesi absolut 60 menit, throttle PostgreSQL, role dan scope kelas dari DB, signup publik
ditutup, provisioning operator hanya DEVELOPMENT. Registrasi undangan belum dibuat dan
nonaktif sampai kebijakan disetujui. Ini keputusan implementasi, tidak mengubah tesis.
Halaman masuk menggunakan route group `(auth)/login`, URL `/login` sesuai permintaan pengguna.

Tahap selanjutnya tetap mengikuti urutan playbook; ruang peran belum dashboard kegiatan.
K01–K07 tetap terbuka, M04 sementara, aktivasi run masih diblokir DRAFT. Tidak ada
perubahan data penelitian, deploy, sumber materi atau instrumen dalam tahap auth.


## Revisi operasional: database native lokal

Sesuai arahan pengguna, PostgreSQL dipasang langsung pada komputer pemilik tesis.
Docker bukan prasyarat; konfigurasi compose dihapus. Stack PostgreSQL/Drizzle dan
kontrak DATABASE_URL tetap sama, dengan port native lazim 5432. Panduan operasional
ada di LOCAL_SETUP.md. Bukti uji lama memakai container tetap catatan historis, bukan
bukti instalasi native sudah diuji. Tidak mengubah keputusan penelitian.


## Revisi pilihan pengguna: Docker untuk PC pemilik tesis

Pilihan native sebelumnya digantikan Docker Compose untuk app + PostgreSQL. Dockerfile,
compose.yaml, .dockerignore dan .env.docker.example disediakan; panduan DOCKER_SETUP.md
menjadi jalur utama. Tidak mengubah library, schema atau keputusan penelitian. Compose
memaksa DEVELOPMENT, migrasi sebelum app, fixture/provisioning tetap eksplisit. Guard
loopback dipertahankan lewat shared network namespace internal. Native tetap alternatif.


## Tahap 3 — shell dan read model dashboard

Shell memakai warna, sidebar/topbar, kartu dan breakpoint dari HTML wireframe lokal.
Tidak menyalin seed, statistik, soal atau kontrol presenter. Dashboard di /siswa, /guru,
/peneliti memakai readDashboard dan endpoint GET /api/dashboard dengan scope server.
Siswa hanya enrollment/sesi pribadi; guru kelas sendiri; peneliti seluruh database
yang diizinkan. Statistik dihitung dari DB; tidak ada persentase belajar yang ditebak.

Schema attempt/hasil/rencana belajar belum tersedia, mengikuti Tahap 4 dan mesin belajar.
CTA diagnosis membuka penjelasan belum tersedia; bagian rencana masih empty state.
Integrasi pascapretest merupakan dependensi terbuka, bukan perubahan metode penelitian.
AC07 baru mencakup pencegahan kebocoran payload siswa; order pre/post menunggu tes.
AC13 diuji untuk scope dashboard; override/posttest menunggu fitur terkait.
K01–K07 tetap terbuka; M04 sementara. Browser automation belum tersedia pada lingkungan
ini sehingga keyboard/viewport harus diverifikasi sebelum mengklaim Tahap 3 penuh.

## Pembaruan Tahap 4 (4 Desember 2026)

Assessment memakai folder fitur untuk kontrak/UI dan server/assessment untuk impor,
scoring, service dan HTTP. Snapshot respons JSONB pada satu attempt dipilih karena
15 butir tetap dan atomisitas revision/posisi/jawaban/hasil; transaksi row-lock serta
trigger immutable menjaga race. Worker PostgreSQL SKIP LOCKED setiap 2 detik berjalan
terpisah dari Next/browser. Durasi dan release window adalah konfigurasi eksplisit,
bukan konstanta penelitian. Tidak menambah dependency atau mengganti versi lockfile.
Rincian dan batas AC: ASSESSMENT.md dan IMPLEMENTATION_STATUS.md.

## R01/R06 — 5 Desember 2026

Scoring version dipin pada attempt, bukan konfigurasi global yang dapat mengubah hasil
lama. Migrasi menandai existing v1 dan default baru v2; completeness terpisah dari
kategori analisis. Metadata form paralel dan dependency butir berada pada versi
instrumen immutable. Pengacakan per blok mempertahankan konteks sumber 8→9.
allowOwnerDraft pada konfigurasi immutable adalah opt-in hanya untuk run fixture
DEVELOPMENT; flag instrumen asli tetap false. Tidak menambah dependency/ubah lockfile.

## Implementasi Tahap 5 — 5 Desember 2026

Mesin murni `src/server/learning/machine.ts` memakai matriks delapan tahap dan
snapshot plan dari pretest final. Target tetap berurutan; evaluator terstruktur
berada di luar mesin dan tidak menerima akses DB/tools. Saat ini hanya evaluator
sintetis DEVELOPMENT; tidak ada default pass pada RESEARCH. Paket asli/rubrik
belum boleh memakai mapping fixture. K01–K07/M04 dan persetujuan R01/R06 tetap.

Pilihan penyimpanan tahap ini: learning_configs immutable, learning_sessions dengan
snapshot plan/state JSONB bertipe dan revision, learning_events append-only.
Counter, prediksi, penguasaan dan posisi disimpan atomik dengan event agar resume
dan dua tab konsisten. Tidak membuat tabel/CRUD fitur media/AI sebelum dibutuhkan.
Trigger menjaga origin, prediksi awal dan state final; evaluator/plan/machine
memiliki versi. Endpoint DTO siswa memisahkan diagnosis internal dari kegiatan.

Tidak ada dependency baru; versi stack/lockfile tetap. MediaReady hanya bukti
internal server, bukan field API. HTTP selalu menahan transisi penyelidikan sampai
integrasi bukti video Tahap 6 tersedia. Jalur penguatan dapat diuji selesai dengan
fixture. AC01–04/08–10 terbukti pada mesin/API fixture, belum sertifikasi riset.
Panduan, matriks, batas dan perintah: [LEARNING.md](LEARNING.md).

## Tahap 6 — implementasi 5 Desember 2026

Modul investigation memisahkan kontrak, komponen SVG/UI dan mesin server. Batch
per scope disimpan pada state JSONB sesi dengan arsip dan event existing dalam
transaksi/revision yang sama. Tidak perlu tabel/layanan baru. LearningPackage
menerima konfigurasi media opsional immutable; sesi lama tanpa media tetap blocked
untuk analisis. Draft observasi lama dipertahankan tetapi tidak dianggap bukti batch.
Perhitungan di server, bukan di SVG/browser. Video native memakai coverage berurutan
berbatas waktu server; external hanya pembukaan tautan. Tidak mengaktifkan penelitian,
fallback atau rentang ilmiah tanpa validasi. Lihat INVESTIGATION.md untuk batas.

## Realisasi Tahap 7 — 6 Desember 2026

Parser dipilih pdfjs-dist 5.4.624 (pin lockfile, kompatibel Node 22), tanpa layanan
berbayar atau OCR otomatis. Ollama memakai API embed saja, digest model diperiksa
sebelum/sesudah panggilan dan dimensi divalidasi. pgvector 0.8.0 pada PostgreSQL 16
memakai exact cosine search dengan filter terlebih dahulu; corpus kecil belum
membutuhkan ANN. Versi indeks immutable dan binding ResearchRun mencegah campuran
model/dimensi/versi. Ambang similarity 0.5 adalah konfigurasi teknis indeks, bukan
keputusan penelitian atau jaminan relevansi; perlu evaluasi terhadap sumber aktual.
CLI khusus developer tetap DEVELOPMENT-only; aktivasi penelitian tidak ditambahkan.
Panduan, keterbatasan dan versi image tercantum di [MATERIALS.md](MATERIALS.md).

## Setup Ollama Docker — 7 Desember 2026

Ollama ditambahkan sebagai service Compose berbasis image resmi 0.40.21 dengan
manifest digest tetap. Volume ollama_data menyimpan model; API tidak dipublikasikan
ke port host. Mode CPU dipilih agar tidak mensyaratkan GPU/driver. Model awal untuk
verifikasi teknis: embeddinggemma:latest, dengan digest/dimensi dibaca langsung
melalui scripts/embedding-info.mjs dan dikunci saat pembuatan indeks. Pemilihan ini
bukan penetapan kualitas retrieval penelitian; relevansi Bahasa Indonesia dan rumus
masih perlu evaluasi sumber aktual. Tidak ada generasi jawaban pada tahap ini.
Referensi implementasi: https://docs.ollama.com/docker dan
https://docs.ollama.com/api/embed (diperiksa 7 Desember 2026).

## Realisasi Tahap 8 — 8 Desember 2026

Adapter `/api/chat` lokal dipisahkan dari retrieval dan evaluator bukti. Tanpa rubrik
semantik/fallback yang disetujui, dialog tidak memberikan hasil lulus. Perumusan
memilih wording dari katalog klarifikasi yang direview, dengan source IDs/quote
sesuai retrieval dan tahap; parafrasa bebas tidak diterima. Ini menghindari anggapan
bahwa JSON valid membuktikan kebenaran materi. Tidak ada dependency baru.

Antrean PostgreSQL persisten (maksimum 8, satu aktif global) dipilih agar pembatalan,
lease, restart worker dan dua proses tidak bergantung state memory Next. Worker di
Compose terpisah dari Route Handler. Satu slot CPU merupakan batas awal teknis,
bukan klaim kapasitas kelas. Snapshot model/digest, naskah, prompt/rubrik dan indeks
run dicatat tiap giliran; config dan audit final immutable. UI hanya menerima DTO
tervalidasi, bukan token streaming mentah. Penelitian tetap diblokir oleh gate existing.

## Tahap 9 — reuse tes dan hasil terpisah

Migrasi 0007 menambah release per kelas (guru tidak mengubah konfigurasi run), paket
konten terikat run/instrumen, snapshot perlakuan, serta tabel followup unik per
posttest/subkonsep. Server memisahkan gate jadwal dari aktivitas/mastery. Snapshot
completion diambil saat mulai POST dan tidak direkonstruksi untuk hasil lama.

Mesin save/navigate/submit/timeout dibagi oleh tes 15 butir dan evaluasi followup 2
butir, dengan tabel allowlist server dan validasi jumlah item aktual. Trigger menjaga
hasil utama, hasil followup, versi paket dan release immutable. Shared worker menangani
kedua deadline. Konten developer-only berupa kutipan PDF terbit dengan evidence ahli;
fenomena dan dua butir alternatif tidak dibuat AI. LK menerima penguatan tanpa
promosi status. K03 dan gate RESEARCH tetap terbuka/diblokir seperti sebelumnya.

Batas desain saat ini: satu release kelas dan satu paket per run; revisi percobaan
memerlukan run DEVELOPMENT baru. Ini pembatasan teknis awal, bukan keputusan tesis.
Pengakuan telah mengikuti kegiatan alternatif dicatat melalui start evaluasi, bukan
bukti otomatis penguasaan/pengamatan. Detail operasional: `docs/POSTTEST.md`.
