# Serah terima 10B.6 menuju Tahap 11

Tanggal: 15 Desember 2026 (Asia/Jakarta). Mode tetap **DEVELOPMENT**, run **DRAFT**.
Acuan: playbook aktif `AGENTS/DEVELOPMENT_PLAYBOOK.MD` § Tahap 11, PRD AC01–AC21,
DECISIONS K01–K07/M04, serta kontrak kewenangan 10B.1. Nomor 10B.6 di sini mengikuti
permintaan verifikasi/serah terima terbaru; bukan implementasi evaluator/media penuh.

## Keputusan serah terima

10B.1–10B.5 menyediakan kontrak, bootstrap CLI, kesiapan pengelola, akses siswa
non-fixture terbatas, serta konfigurasi dialog bersumber. 10B.6 memverifikasi
rangkaian tersebut dengan data sintetis dan mencatat celah untuk Tahap 11.

Siap memulai **uji terpadu teknis Tahap 11 secara terbatas di lingkungan terisolasi**.
Belum siap menjalankan keseluruhan protokol penelitian atau menyatakan AC01–AC21
seluruhnya terpenuhi. Pembelajaran delapan tahap non-fixture, evaluasi semantik,
media/rentang ilmiah dan bahan tindak lanjut masih bergantung pada konten serta
keputusan pemilik penelitian. Berkas PDF/video di repository bukan bukti bahwa
versinya telah disetujui dan terikat sebagai bahan penelitian.

Kesiapan Tahap 11 adalah izin memeriksa sistem, bukan izin aktivasi: status DRAFT,
guard DEVELOPMENT, larangan override tahap/hasil, dan pembatasan sumber tetap
berlaku. Aktivasi penelitian memerlukan keputusan/bukti ahli, validasi kualitas,
beban, pemulihan, keamanan dan persetujuan terpisah. Tidak ada deploy, aktivasi
RESEARCH, perubahan konfigurasi/database aplikasi, atau penyediaan bahan ilmiah
oleh agen dalam pekerjaan ini.

## Lingkungan dan keterlacakan bukti

- Data memakai label SYNTHETIC/NASKAH SINTETIS; flag `fixture:false` hanya menguji
  jalur non-fixture. Reviewer/bukti harness **bukan persetujuan ahli penelitian**.
- Container database sementara `flubot-test-10b6`; setiap suite memakai database
  kosong berbeda `flubot_test_10b6_*`. Tidak memakai volume database aplikasi.
- Image aplikasi dibangun dari working tree sebagai `flubot-10b6-verification`,
  lalu sekali lagi sebagai `flubot-10b6-verification-fixed` untuk memverifikasi perbaikan auth;
  perubahan 10B.4/10B.5 yang belum di-commit dipertahankan. Hasil ini terkait working
  tree, bukan klaim bahwa commit HEAD saja telah diuji.
- Docker 26.0.0, Linux x86_64, alokasi 4 CPU / sekitar 3,82 GiB RAM. Ollama 0.40.21
  berjalan terpisah; model existing dibaca dari mount read-only. Tidak mengunduh,
  mengganti atau menghapus model pengguna.
- Log suite dan ringkasan lokal: `/tmp/flubot-10b6-evidence/`. Artefak penyiapan
  browser sintetis: `/tmp/flubot-10b6-browser/`; jangan memakai akun/bukti itu untuk
  penelitian. Direktori sementara bukan arsip audit permanen.
- Model/embedding pada suite domain adalah stub. Hasil layanan Ollama aktual dan
  browser dijelaskan terpisah; keberhasilan stub tidak dihitung sebagai mutu model.

## Hasil verifikasi 10B.6

| Pemeriksaan | Hasil dan bukti |
| --- | --- |
| Domain/unit/UI | **88 tes / 16 file lulus**; `pnpm test` |
| Integrasi non-fixture | **18 lulus**; provisioning → enrollment → pasangan instrumen/paket → PDF → indeks/binding → naskah → siswa → evidence/retrieval/dialog → POST/release/cutoff, memakai stub |
| Pengelolaan materi | **11 lulus**; role/scope, upload ganda, revision conflict, publikasi, gagal/retry, rekonsiliasi job, pin immutable |
| Regresi fixture | Learning **10**, dialogue **8**, assessment **13**, posttest **5**, materials **8**, monitoring **5**, auth **15** lulus; total seluruh integrasi **93** |
| HTTP production Docker | `scripts/verify-material-management-http.ts` lulus: sesi/CSRF/scope, upload/replay/conflict, review reload, publikasi, kegagalan embedding/retry, **SIGKILL worker saat request lalu proses baru memulihkan job**, indeks/binding/retrieval dan PDF privat ditolak; protokol model sintetis |
| Build/runtime | Build Turbopack produksi di Docker lulus; image perbaikan `sha256:4e685f6265ed8e7c75734086ae3e21f5f8be9ffd0d88d59241413025030f2938`; runtime user `node`, health/login dan request autentikasi berjalan |
| Pemeriksaan kode | `pnpm typecheck`, `pnpm lint`, pemeriksaan tambahan TypeScript/ESLint untuk harness, serta `git diff --check` lulus. Setelah koreksi teks dependensi, 6 tes readiness/UI lulus |
| Desktop Chromium | 1280×720: login Tab/Enter, klik ganda mulai menghasilkan **satu** sesi, autosave/save, submit evidence UNASSESSABLE, reload, dialog katalog (stub), restart container aplikasi → cookie/sesi/evidence/riwayat tetap pulih; tahap tetap REFLECTION, klarifikasi 1/2 |
| Mobile Chromium | Emulasi 360×732: login CONTROL, remediasi disabled; POST disabled sebelum release, tersedia sesudah release, 15 butir melalui UI → konfirmasi keyboard → SUBMITTED → reload hasil. Tidak ada overflow horizontal pada layar yang diukur; bukan perangkat fisik |
| Guru/peneliti di browser | Guru menetapkan release dengan Enter, editor naskah tidak ada. Prasyarat run kosong ditampilkan. Peneliti upload JSON lokal → label SCRIPT PREVIEW/bukan retrieval/model → unduh `dialogue-config.json`; query DB memastikan **0** konfigurasi dialog pada run pratinjau |
| Invariant akhir browser | Empat run tetap DRAFT; POST tersimpan dengan `treatment_complete:false`; preview tidak mengimpor. Tidak ada status ACTIVE atau mode RESEARCH |
| Ollama aktual | Service 0.40.21 dan daftar model aktual tersedia (`embeddinggemma:latest`, `qwen3:0.6b`). Dua percobaan embedding melalui batas waktu aplikasi 30 detik **timeout**; percobaan kedua sesudah kompilasi, ketika ekspor image masih berlangsung. Tidak diulang lagi. Indeks/retrieval/dialog aktual **belum berhasil diuji**; chat Qwen aktual belum dipanggil |

Ringkasan eksekusi: [integration-results.json](evidence/10b6/integration-results.json).
Bukti visual sintetis yang diperiksa: [resume desktop](evidence/10b6/desktop-resume.png),
[POST mobile](evidence/10b6/mobile-post-submitted.png),
[pratinjau peneliti](evidence/10b6/researcher-script-preview.png).
PRE browser penuh belum dijalankan; PRE pada rangkaian browser diselesaikan melalui
service harness dan PRE HTTP/domain tercakup integrasi. Browser lintas engine,
perangkat fisik, audit WCAG lengkap, chaos jaringan dan beban kelas belum diuji.

### Kegagalan awal, perbaikan dan alasan pengulangan

- Startup image awal melaporkan random value pada inisialisasi auth saat prerender,
  walaupun pembacaan headers sudah di-await dan build lulus. `currentIdentity`
  kini menunggu `connection()` sebelum membuat layanan auth. Image baru dan login/
  resume browser tidak lagi memunculkan diagnostik tersebut; batas otorisasi tetap.
- Harness HTTP berhenti pada socket keep-alive yang sudah ditutup server setelah
  harness menjalankan CLI sinkron. Permintaan harness kini memakai `Connection:
  close`; ini perubahan alat verifikasi, bukan mematikan keep-alive aplikasi.
  Hanya harness ini diulang pada DB baru setelah perbaikan, lalu lulus penuh.
- Suite dialogue gagal di hook migrasi 30 detik (8 tes belum berjalan); assessment
  awal 12/13 lulus dengan satu timeout startup worker CLI. Keduanya diulang masing-
  masing sekali pada DB kosong tanpa build/model bersamaan dan lulus. Timeout
  aplikasi maupun konfigurasi tes tidak diperpanjang. Tidak semua suite diulang.
- Automasi POST awal bergerak sebelum ack navigasi; sesudah menunggu heading butir
  berikutnya, UI dapat diselesaikan. Ini koreksi harness, bukan bypass guard siswa.
- Persetujuan tool sempat tertahan batas penggunaan/timeout. Aksi yang belum
  dieksekusi tidak dihitung lulus; setelah pengguna melanjutkan, aksi dituntaskan.
- Build mencatat dua warning tracing filesystem dinamis pada storage privat. Tidak
  ada bypass symlink/path guard untuk menghilangkan warning. Evaluasi ukuran/
  tracing artifact dan distribusi deployment masuk pemeriksaan Tahap 11.
- Teks UI lama yang menyebut “menunggu 10B.6” untuk evaluator/media diganti menjadi
  menunggu bahan/persetujuan pengelola. Image browser dibangun sebelum koreksi teks
  ini; perubahan teks akhir diperiksa oleh typecheck dan tes readiness/UI, tanpa
  mengulang build berat hanya untuk copy.

## Matriks acceptance criteria

“Lulus terbatas” berarti pemeriksaan teknis yang disebutkan, bukan seluruh protokol.
Bukti suite merujuk file dalam `tests/`, kecuali disebut skrip/browser.

| AC | Bukti teknis dan cakupan | Batas untuk Tahap 11 |
| --- | --- | --- |
| AC01 | `learning.integration`, `development.integration`: mesin fixture, pencatatan awal non-fixture dan tahap terlindungi | Delapan tahap non-fixture belum tersedia; butuh paket/evaluator/media sah |
| AC02 | `learning.test`, `investigation.test`: kelengkapan, observasi unik, satuan/kontrol/rentang sintetis | Rentang dan instrumen observasi nyata belum divalidasi |
| AC03 | `dialogue.integration`: dua klarifikasi terpisah, counter persisten, tidak ada transisi | Review kualitas pertanyaan dan tiga petunjuk nyata masih diperlukan |
| AC04 | `posttest.integration`, `development.integration`: POST tidak mensyaratkan ketuntasan, snapshot tetap tidak lengkap | Mastery/evaluasi non-fixture tetap tidak tersedia |
| AC05 | `assessment.test`, `assessment.integration`: kombinasi tier, diagnosis dan UNANSWERED | Validitas empiris instrumen asli tidak dibuktikan suite |
| AC06 | `assessment.integration`: navigasi/submit/deadline dan jawaban parsial | Durasi/pause/randomisasi penelitian memerlukan K04 |
| AC07 | `assessment.integration`, `development.integration`: pasangan, urutan, DTO tanpa kunci/kategori PRE | Kesetaraan empiris PRE/POST belum dinilai |
| AC08 | `learning.integration`, `posttest.integration`: urutan dan gate release | Urutan non-fixture lanjutan masih diblokir |
| AC09 | `development.integration`, `posttest.integration`: pin dan hasil immutable | Tidak ada migrasi/perhitungan ulang data penelitian |
| AC10 | Tes mesin/dialog: tidak menebak keyakinan atau membuka restart jalur | K01/K02 tetap terbuka; restart worker berbeda dari restart jalur siswa |
| AC11 | `posttest.integration`: hasil followup terpisah pada fixture | Konten followup non-fixture belum disediakan/disetujui |
| AC12 | `monitoring.integration`: ekspor cocok record, pseudonim, sumber/mode AI, peserta tidak lengkap | Kebijakan retensi serta audit operasional K07 belum ditetapkan |
| AC13 | `auth.integration`, `monitoring.integration`, `development.integration`: role, kelas/run, CONTROL dan larangan override | Tidak ada hak konfigurasi baru untuk guru/peneliti di luar kontrak |
| AC14 | Domain: replay/conflict, resume, late/cancel, lease; HTTP worker dan browser dicatat di bawah | Uji multi-tab/beban, crash aplikasi dan pemulihan lengkap diperluas di Tahap 11 |
| AC15 | Belum dilakukan benchmark 35 pengguna/90 menit, review ahli atau backup/restore | **Terblokir untuk klaim kesiapan penelitian**, perlu hardware/protokol/bahan dan K06/K07 |
| AC16 | `materials.integration`, `dialogue.integration`, `development.integration`: sumber terikat, privat ditolak, no-source fail-closed | Entailment/bahasa dan kualitas retrieval/model aktual perlu penilaian ahli |
| AC17 | `material-management.integration`: publikasi eksplisit, gagal/retry, immutable, guru/siswa ditolak | Bukti ahli sintetis bukan persetujuan dokumen aktual |
| AC18 | `investigation.test`: aturan Pascal sintetis dan nilai invalid ditolak | M04 sementara; rentang/model nyata K05 masih diperlukan |
| AC19 | Fixture menguji persistensi/rangkaian; non-fixture menjaga evidence saat reload | Media non-fixture belum aktif, pemulihan alat nyata belum diuji |
| AC20 | Fixture menguji gate video/pengamatan; non-fixture media ditolak | Pemutar, URL sah, bukti menonton dan fallback tervalidasi diperlukan |
| AC21 | POST tetap sesuai jadwal/release meski kegiatan/video belum tuntas; guard fixture/RESEARCH tetap | Audit menyeluruh mode penelitian dilakukan tanpa mengaktifkannya di Tahap 11 |

## Pekerjaan dan dependensi Tahap 11

1. Bekukan versi aplikasi, instrumen, paket, indeks, naskah, rubrik dan model untuk
   kandidat uji; arsipkan bukti tes terhadap commit/image digest yang tepat.
2. Pemilik penelitian menutup K01/K02 (ulang jalur/keyakinan), K03 (kontrol), K04
   (durasi/pause/randomisasi), K05 (soal/rubrik/petunjuk/rentang/media), K06
   (hardware/hosting/kapasitas) dan K07 (retensi/backup/evaluator fallback).
   Jangan menyimpulkan keputusan dari contoh atau default harness.
3. Ahli meninjau PDF/ekstraksi/formula dan setiap naskah Indonesia terhadap sumber,
   termasuk sumber Inggris, pertanyaan, fallback, instrumen paralel dan rubrik.
   Siapkan bukti review nyata; tidak ada terjemahan atau pengesahan otomatis.
4. Lengkapi kontrak dan implementasi pembelajaran/media non-fixture yang masih
   diblokir, lalu uji delapan tahap dan followup dengan bahan yang disetujui.
5. Jalankan e2e kandidat final pada browser/perangkat sasaran, aksesibilitas keyboard,
   dua tab, jaringan putus, sesi kedaluwarsa, reload dan recovery. Emulasi viewport
   bukan uji perangkat fisik atau audit WCAG lengkap.
6. Benchmark 35 pengguna dengan login/autosave/chat/media/submit realistis. Pisahkan
   web/DB dari Ollama, catat hardware/digest, p50/p95, error, antrean dan timeout.
   Jangan menggunakan durasi suite atau satu respons model sebagai benchmark.
7. Uji restart aplikasi/worker/database, backup dan restore **ke database terpisah**;
   bandingkan pin, data, audit, enrollment, revision dan hasil. Volume persisten
   bukan bukti backup/restore berhasil.
8. Audit AC01–AC21, ekspor/identitas, akses PDF/kunci, kontrol fixture/presenter,
   konfigurasi mode dan prosedur insiden; minta keputusan kesiapan penelitian
   terpisah. Tahap 11 tidak menjalankan aktivasi/deploy otomatis.


## Reproduksi dan prosedur operasional

Gunakan database kosong baru untuk **setiap** suite. Guard `flubot_test_*` dan
penolakan schema terisi jangan dilewati. Suite menjalankan migrasi ke DB pengujian,
bukan DB aplikasi. Jalankan build lebih dahulu; hindari build, model cold-start dan
harness ber-timeout pendek bersamaan pada mesin 4 GiB. Simpan log, periksa exit code,
dan hanya ulangi tahap gagal bila penyebab/keadaan berubah. Jangan menghapus volume
pengguna untuk memperbaiki tes.

Untuk browser, `scripts/verify-10b-handoff.ts` menyiapkan akun, dua run/kelas,
enrollment, PRE/POST, paket, PRE final bagi peserta tertentu, PDF sintetis,
indeks/binding dan naskah. Script menolak database terisi dan hanya menerima
`flubot_test_10b6_*`. Waktu adalah jendela sintetis hari Jakarta, POST learning
30 menit sesudah setup; run POST terpisah sudah dalam jendela namun **belum
release**. Jangan mengubah pin atau jam database untuk memperpanjangnya; gunakan
DB/run pengujian baru jika jendela habis. Run pratinjau tambahan pada verifikasi ini
menggunakan service konfigurasi yang sama, dengan indeks terikat dan tanpa impor
dialog; bukan SQL bypass.

Sediakan environment eksplisit (rahasia lokal tidak dimasukkan Git):
`APP_MODE=DEVELOPMENT`, `DATABASE_URL` ke DB tes kosong, `AUTH_BASE_URL` origin
browser, `AUTH_SECRET`, `HANDOFF_TEST_PASSWORD`,
`HANDOFF_ARTIFACT_DIR=/tmp/flubot-10b6-browser`,
`MATERIAL_STORAGE_DIR=/tmp/flubot-10b6-browser/storage`, `OLLAMA_BASE_URL`,
`HANDOFF_PROVIDER=actual|stub`, `HANDOFF_EMBEDDING_MODEL`, `HANDOFF_DIALOGUE_MODEL`.
Lalu jalankan `node --import tsx scripts/verify-10b-handoff.ts`.

- **Actual**: gunakan service Ollama lokal dan nama/digest yang benar. Script tidak
  mengganti provider ketika gagal. Timeout tetap dicatat sebagai kegagalan.
- **Stub eksplisit**: jalankan `node scripts/verify-10b-provider.mjs` pada loopback
  11487, pilih kedua model `synthetic-10b6` dan `HANDOFF_PROVIDER=stub`. Provider
  mengembalikan vektor sintetis dan memilih unit pertama, tanpa inferensi. Konfigurasi
  serta laporan harus tetap menyatakan stub. Jangan menjalankannya untuk penelitian.
- Checkpoint `pending-model.json` memungkinkan `--resume-model` setelah kegagalan
  provider **sebelum binding**. Script memeriksa DB/run/dokumen sintetis yang sama
  dan menolak jika sudah terikat; tidak mengganti indeks/config existing.
- Aplikasi/worker dalam Docker memakai DB loopback pada network namespace container
  DB tes. Provider host test dapat diakses lewat `host.docker.internal`; secret dan
  origin harus sama dengan provisioning. Jangan menjalankan Compose produksi dengan
  environment tes atau memakai volume database/material aplikasi.
- Login akun `handoff-student` untuk refleksi, `handoff-control` untuk guard kelompok,
  `handoff-pre` untuk PRE belum selesai, `handoff-post` untuk POST, serta
  `handoff-teacher`/`handoff-researcher` untuk pengelola. Akun ini hanya ada dalam
  harness sementara; tidak ada akun/sandi bawaan aplikasi.
- Muat ulang sesudah ack, periksa revision dan counter, lalu restart **container
  aplikasi tes**. Untuk worker gunakan job/idempotency key yang sama saat retry;
  worker materi merekonsiliasi RUNNING setelah proses mati. Dialog yang lease-nya
  habis menjadi EXPIRED, bukan otomatis menghasilkan jawaban/kuota baru.
- Setelah selesai, hentikan hanya browser/proses/container tes yang dibuat, simpan
  ringkasan bukti tanpa credential, dan hapus database sementara bersama container
  tanpa menyentuh volume aplikasi. Image verifikasi boleh disimpan untuk reproduksi;
  itu bukan deployment atau aktivasi penelitian.


Pembersihan akhir terverifikasi: container aplikasi/database/Ollama/harness tes
sudah berhenti, kedua sesi browser tes ditutup, dan provider loopback tes tidak
lagi mendengarkan. Container `--rm` beserta database sementara dibersihkan;
volume aplikasi/model pengguna tidak dihapus. Image verifikasi dan artefak
sintetis lokal dipertahankan untuk keterlacakan; ringkasan serta screenshot yang
aman ada dalam `docs/evidence/10b6`.
