# Status implementasi FluBot

Tanggal pembaruan: 18 Desember 2026 (Asia/Jakarta).

## Tindak lanjut protokol yang telah disahkan

`JAWABAN_KONFIRMASI.MD` telah disahkan pemilik menggantikan aturan PRD/DECISIONS
yang bertentangan. Persetujuan menuju RESEARCH sudah diberikan. Status implementasi,
keputusan K01–K07/M04, bukti baru dan hambatan ada di
[RESEARCH_PROTOCOL_STATUS.md](RESEARCH_PROTOCOL_STATUS.md). RESEARCH belum aktif:
evaluator/transisi non-fixture dan jalur aktivasi belum selesai. Persetujuan lisan
pembimbing telah dilaporkan pemilik dan diterima; dokumen tertulis tambahan tidak
lagi diminta. Lihat [catatan persetujuan](ORAL_SUPERVISOR_APPROVAL.md). Bagian Tahap 11 di bawah adalah
riwayat pengujian sebelum pengesahan/perubahan protokol, bukan penolakan izin terbaru.

## Tahap 11 — verifikasi terpadu, belum siap penelitian

**Belum layak aktivasi penelitian.** Hasil aktual, matriks AC01–AC21, metrik dan
checklist keputusan tersedia di [STAGE_11_READINESS.md](STAGE_11_READINESS.md).
Tidak ada deploy, aktivasi RESEARCH, perubahan database aplikasi pengguna, atau
pengesahan keputusan/bahan ilmiah. Seluruh run pengujian tetap DRAFT.

Typecheck dan build produksi Docker lulus; build native gagal dua kali karena
sandbox menolak port proses CSS Turbopack. Domain/UI 88/88 lulus. Integrasi putaran
awal 97/98 lulus (termasuk 5 fondasi); assessment 12/13 dan pengulangan pada DB baru
juga 12/13, dengan kegagalan berbeda (worker CLI timeout, lalu query readiness
statement timeout). **Assessment belum lulus penuh**, timeout tidak dilonggarkan.

Browser Chromium: PRE 15 butir, learning save/submit UNASSESSABLE/chat stub/reload,
release guru dan POST mobile 15 butir/submit/reload terverifikasi. Percobaan klik
radio cepat gagal, kemudian harness ack-per-tier lulus; risiko interaksi cepat tetap
tercatat. Ini belum delapan tahap atau video aktual non-fixture.

Uji web/DB ulang 35 akun selesai dalam 117,411 s, 1.925 request; 0 error tak terduga
atau timeout, 35 penolakan media 409 sesuai guard. p95 login 494 ms, autosave lengkap
327 ms, submit 192 ms. Chat memakai stub: queue peak 2, RUNNING peak 1; bukan
throughput Ollama atau soak 90 menit. Percobaan sebelumnya melewati cutoff POST
(28 learning ditolak) disimpan terpisah, tidak dihitung kelulusan kapasitas.

SIGKILL/start app tes: health pulih 5,03 s; 35 sesi/evidence/hasil tetap utuh.
Backup/restore ke DB baru dan storage terpisah: hash 33 tabel dan 1 PDF cocok,
35 sesi HTTP kembali lulus. Belum disaster recovery lintas host/offsite atau
kebijakan backup harian/RPO/RTO penelitian. Hasil probe Ollama terpisah ada dalam
laporan/bukti Tahap 11: embedding cold 24,27 s; chat cold timeout, dua berikutnya
berhasil. Baseline hangat qwen3 35/35 berurutan, p50/p95 1,913/4,585 s, throughput
0,440 respons/s; bukan kapasitas 35 inferensi serentak atau validasi RAG/ahli.

Checklist membedakan bahan yang sudah diterima tetapi belum tervalidasi dari
keputusan belum disahkan. `JAWABAN_KONFIRMASI.MD` menawarkan 45 menit/tes, tiga
pertemuan, video setelah POST, retensi 5 tahun dan target 40; isinya berkonflik
dengan register aktif dan sebagian dengan dirinya sendiri. Belum diperlakukan
sebagai izin mengubah protokol. K01–K07/M04 dan persetujuan ahli tetap gerbang.

## Tahap 10B.6 — verifikasi dan serah terima menuju Tahap 11

**10B teknis terbatas selesai; siap memulai uji terpadu teknis Tahap 11 pada
lingkungan terisolasi, belum siap aktivasi penelitian.** Matriks AC01–AC21,
bukti, perbaikan, prosedur reproduksi dan pekerjaan lanjutan tersedia pada
[STAGE_10B_HANDOFF.md](STAGE_10B_HANDOFF.md).

Pada 15 Desember 2026 dijalankan satu putaran verifikasi dengan data sintetis,
database kosong terpisah dan tanpa volume aplikasi. Unit/UI **88**, integrasi
**93** (development 18, material-management 11, learning 10, dialogue 8,
assessment 13, posttest 5, materials 8, monitoring 5, auth 15) lulus. Typecheck,
lint dan whitespace lulus. Dua suite diulang secara terarah setelah timeout
setup/worker ketika build berbagi sumber daya; kegagalan awal tetap dicatat.
Harness HTTP production Docker lulus termasuk upload/replay/conflict, publikasi,
indeks/binding, retry, SIGKILL/restart worker nyata dan penolakan PDF privat.

Build produksi Docker/Turbopack lulus. Diagnostik random value saat prerender
inisialisasi auth diperbaiki dengan menunggu request nyata melalui `connection()`;
image perbaikan dan login/resume tidak lagi memunculkan diagnostik tersebut.
Harness HTTP diperbaiki agar tidak memakai socket keep-alive kedaluwarsa saat
menjalankan CLI sinkron. Tidak ada perubahan timeout atau guard aplikasi.
Teks dependensi evaluator/media tidak lagi menganggapnya otomatis tersedia pada
10B.6; perubahan copy akhir diverifikasi dengan 6 tes readiness/UI dan TypeScript,
tanpa build berat tambahan.

Browser Chromium desktop 1280×720 dan emulasi mobile 360×732 diuji: login keyboard,
klik ganda mulai → satu sesi, save/submit evidence tanpa evaluasi, reload/resume
setelah restart container, dialog naskah (stub), CONTROL ditolak, POST sebelum
release ditolak, release guru dengan Enter, 15 butir POST mobile dikumpulkan dan
hasil pulih setelah reload. Peneliti mempratinjau/unduh JSON lokal; DB tetap tidak
memiliki konfigurasi dialog pada run preview. POST menyimpan snapshot
`treatment_complete:false`; seluruh run tetap DRAFT. Bukti visual berada di
[docs/evidence/10b6](evidence/10b6/).

Docker 26.0.0/Linux x86_64 aktual dengan 4 CPU dan sekitar 3,82 GiB RAM tersedia.
Ollama 0.40.21 serta model embeddinggemma/qwen3 tersedia, tetapi **dua percobaan
embedding aktual timeout 30 detik**. Tidak ada klaim retrieval atau chat model
aktual berhasil; seluruh kelulusan dialog browser memakai protokol sintetis yang
dinyatakan. Tidak mengunduh/mengubah model pengguna atau memperpanjang timeout.

Masih terblokir: evaluator/paket delapan tahap, media dan rentang ilmiah, naskah/
instrumen/followup dengan bukti ahli nyata, serta K01–K07/M04 relevan. Belum diuji:
35 pengguna/90 menit, kualitas bahasa/model nyata, backup/restore terpisah,
perangkat fisik/lintas engine dan audit aksesibilitas lengkap. PRE browser penuh
belum dijalankan (PRE diverifikasi lewat service/HTTP). Tahap 11 memeriksa dan
menutup dependensi tersebut; bukan persetujuan penelitian, bukan aktivasi
RESEARCH, dan bukan deploy otomatis. Database aplikasi tidak diubah.

## Tahap 10B.5 — penyediaan konfigurasi dialog non-fixture

Peneliti dapat menyiapkan/pratinjau JSON lokal melalui dashboard kesiapan dan
mengunduhnya untuk operator. CLI `dialogue:configure sources` menyediakan katalog
chunk sumber terikat; `validate` memeriksa tanpa menyimpan atau memanggil
retrieval/model; `import` memeriksa ulang dan menyimpan immutable. Impor identik
serentak aman, isi berbeda ditolak dengan alasan. Tidak ada hak mutasi konfigurasi
baru untuk peneliti/guru, endpoint admin baru, atau migrasi skema baru.

Konfigurasi non-fixture mensyaratkan deklarasi naskah bahasa Indonesia dan review
kesesuaian makna terhadap sumber, reviewer/bukti ahli, versi naskah/rubrik,
model/digest, unit unik dan fallback yang diizinkan. questionId harus ada di prompt
paket dan sesuai konsep/target/tahap/indeks mesin. Kutipan harus persis di chunk
indeks terikat yang PUBLISHED MATERIAL dengan provenance/tahap/subkonsep sesuai.
Readiness siswa memeriksa ulang kontrak tersebut. Konfigurasi lama tanpa deklarasi
review bahasa gagal tertutup; payload immutable tidak diedit otomatis.

Arsitektur pemilihan unit disetujui, tahap terlindungi, kelompok, kuota klarifikasi,
cutoff, timeout, retry, validasi keluaran dan audit tetap dipertahankan. PDF Inggris
dapat mendukung naskah Indonesia yang ditinjau manusia. Tidak ada penerjemahan,
verifikasi entailment, pengesahan ahli atau penilaian siswa otomatis. Pratinjau
naskah secara eksplisit dibedakan dari retrieval/model nyata.

Verifikasi 15 Desember 2026: `pnpm test` **88 tes / 16 file**, `pnpm test:development`
**18 tes**, `pnpm test:dialogue` **8 tes**, `pnpm typecheck`, `pnpm lint` dan whitespace
lulus. Integrasi memakai container PostgreSQL/pgvector sementara tanpa volume
aplikasi dan database kosong terpisah. Tambahan mencakup preview tanpa persist,
katalog, sumber indeks terikat run lain, kutipan hilang, sumber privat/tidak terbit,
review/model/fallback/scope invalid, replay impor serentak, penggunaan siswa 10B.4,
provider gagal dua percobaan, tanpa sumber, dan keluaran stale. Percobaan pertama
menemukan kode dokumen sintetis tidak sesuai format; harness diperbaiki dan suite
diulang sampai lulus pada database kosong baru.

PDF/naskah/bukti review, embedding dan model dalam harness semuanya sintetis;
belum mengukur kualitas bahasa, retrieval atau model Ollama nyata. UI diuji melalui
render markup, belum browser interaktif; build produksi tidak diulang pada 10B.5.
Tidak ada konfigurasi/publikasi/migrasi terhadap database aplikasi. Bahan nyata
dan review ahli tetap harus disediakan pengelola. Prosedur serta batas kualitas:
[DIALOGUE.md](DIALOGUE.md#tahap-10b5--penyiapan-non-fixture-oleh-pengelola).

## Tahap 10B.4 — alur siswa non-fixture terbatas

Dukungan DEVELOPMENT sesuai kontrak 10B.1/konfigurasi 10B.3 telah diperketat.
Siswa EXPERIMENTAL dengan PRE final yang cocok dapat membuka satu sesi,
menyimpan/mengirim bukti awal, memuat ulang, dan menggunakan dialog bila indeks,
naskah, rubrik serta sumber untuk pertanyaan aktual terpenuhi. Submit bukti
non-fixture tetap `UNASSESSABLE` tanpa skor, mastery, perpindahan tahap, prediksi
baru atau pemakaian kuota bantuan. Dialog memiliki counter klarifikasi tersendiri.

Audit guard 10B.1 dan hasil implementasi:

| Guard | Hasil 10B.4 |
| --- | --- |
| G05–G11, G15 | Pemeriksaan bersama `studentEnrollment` memvalidasi ulang akun STUDENT aktif, masa berlaku/session login bila tersedia, pemilik enrollment, kelas dalam run, guru aktif, DRAFT dan provenance seluruh relasi. Berlaku saat mulai/resume/akses assessment dan learning. FK kelas/run existing dipertahankan; query menegaskan relasi tersebut. |
| G13–G16 | PRE harus final dan versi instrumennya sama konfigurasi run non-fixture. Resume/save/dialog memeriksa pin PRE, config dan rencana sesi terhadap PRE/paket. Kesiapan 10B.3 tetap diperiksa; prompt tambahan tidak memberi izin tahap di luar kontrak pencatatan awal. |
| G17–G18 | Evaluator kata kunci dan mesin transisi sintetis tetap fixture-only. Mesin menolak paket false meskipun diberi verdict CORRECT. Semua aksi media false ditolak dengan alasan operasional; rentang/media demo tidak digunakan. |
| G19–G24 | Binding indeks immutable, provenance dokumen/index/config, versi rubrik, kutipan dan cakupan tahap tetap diperiksa. Retrieval siswa menggunakan validasi konteks learning yang sama, termasuk kelompok dan cutoff. Protected stage hanya pesan proses; keluaran invalid/terlambat tidak dinilai atau meloloskan tahap. |
| G25–G29 | Impor pembahasan/followup non-fixture tetap ditunda ke tahap berikutnya. Release kelas, scope staf, label provenance, DRAFT-only, DB DEVELOPMENT dan isolasi harness dipertahankan. |

Pesan server membedakan PRE tidak sesuai, paket/tahap tidak sesuai, dan media
belum disetujui tanpa membocorkan kunci atau diagnosis. Autosave, command hash,
revision/konflik tab, satu sesi/enrollment, resume setelah cutoff sebagai read-only,
deadline assessment dan snapshot perlakuan tetap berlaku. CONTROL hanya mengikuti
tes yang dirilis, tanpa akses remediasi. POST tidak menunggu ketuntasan learning.

Verifikasi pada database PostgreSQL/pgvector sementara terpisah, tanpa volume/data
aplikasi: unit/UI **86**, integrasi non-fixture **18**, regresi learning **10**,
dialog **8**, assessment **13**, POST **5**, materi **8** tes lulus. Non-fixture
mencakup HTTP dengan sesi autentikasi, save/replay/conflict/resume, media ditolak,
PRE versi salah, pin PRE siswa lain, identitas nonaktif/kedaluwarsa, lintas kelas/run,
kelompok CONTROL, dialog invalid/stale, release, cutoff dan deadline. Model,
embedding, instrumen dan PDF dalam harness bersifat sintetis; hasil ini bukan
validasi ilmiah atau uji kualitas model nyata. Tidak ada migrasi baru maupun
perubahan database aplikasi. Pembelajaran penuh/evaluator/media resmi tetap
menunggu bahan dan keputusan pengelola (lihat serah terima 10B.6); RESEARCH belum diaktifkan.

Typecheck, lint, whitespace dan build produksi `pnpm build --webpack` lulus.
Tidak ada perubahan UI yang memerlukan verifikasi browser pada tahap ini.

## Tahap 10B.3 — konfigurasi non-fixture dan kesiapan run

Selesai untuk kontrak DEVELOPMENT terbatas 10B.1. Halaman
`/peneliti/konfigurasi` dan `/guru/konfigurasi` menampilkan daftar prasyarat dari
server, alasan, versi/jadwal terkunci, indeks, cakupan pertanyaan dialog dan
referensi validasi. Guru hanya melihat run/kelas miliknya; siswa ditolak.
Peneliti memilih versi PRE/POST dan menyusun berkas konfigurasi, atau memilih
paket JSON asli untuk dilengkapi jadwal dan diserahkan ke operator. Penyusunan
berkas tidak menyimpan konfigurasi ilmiah: impor tetap CLI sesuai kontrak 10B.1.
Materi/binding dan release POST menggunakan alur dashboard existing.

- Pemeriksaan bersama di server menolak mulai PRE/POST baru dan release jika
  kedua konfigurasi/pasangan belum sah. Fase, opt-in DRAFT, provenance, durasi,
  versi/pairId/slot/subkonsep/nomor sumber, perbedaan teks dan grup 8→9 diperiksa.
- Impor assessment/learning diserialkan dengan lock run; pasangan atau urutan
  pembukaan yang tidak cocok ditolak sebelum disimpan. Learning memerlukan
  paket lengkap, enam prompt, mapping tepat dan jendela satu hari Jakarta.
  DTO siswa dan mutasi memakai pemeriksaan yang sama. Jendela boleh tumpang
  tindih; PRE final per peserta serta cutoff konfigurasi POST tetap berlaku.
- Dialog run memeriksa sumber naskah refleksi awal seluruh subkonsep; sesi
  memeriksa pertanyaan/tahap aktual. Konfigurasi bukan jaminan model/antrean
  sedang tersedia; worker tetap memeriksa sumber/keluaran. Evaluator/media penuh
  dan persetujuan penelitian tetap diblokir, sementara POST tidak mensyaratkan
  ketuntasan kegiatan.
- Tidak ada migrasi, data penelitian contoh, aktivasi run, editor instrumen atau
  endpoint konfigurasi ilmiah baru. Trigger immutable existing tetap dipakai;
  percobaan mengganti konfigurasi/binding ditolak dan hasil lama tetap identik.

Bukti verifikasi pada database PostgreSQL/pgvector sementara tanpa volume pengguna:

| Pemeriksaan | Hasil |
| --- | --- |
| Unit/UI | 85 tes lulus |
| Integrasi non-fixture | 13 tes lulus, termasuk HTTP sesi nyata menolak PRE tanpa POST, mismatch pair/jadwal, scope staf, release tidak lengkap, sumber/hasil immutable, dialog dan cutoff |
| Regresi assessment fixture | 13 tes lulus |
| Regresi POST fixture | 5 tes lulus |
| Typecheck, lint, whitespace | Lulus |
| Build produksi | `pnpm build --webpack` lulus di host |
| Browser Chromium | Login nyata, daftar prasyarat, pemilihan versi, opt-in DRAFT, berkas lokal belum diimpor, double-click satu tautan unduh, keyboard/reload, viewport 390×844 tanpa overflow horizontal |

Browser memakai akun dan bahan **sintetis khusus uji**. Database aplikasi tidak
menerima migrasi, provisioning atau konfigurasi. Diagnostik prerender
`Math.random()` pada inisialisasi auth existing kembali terlihat; permintaan
halaman dan login tetap berhasil. Percobaan browser awal mengarah ke proses uji
lama dengan database yang sudah tidak tersedia; hasil lulus di atas memakai
server baru dan database akhir. Tidak ada klaim mutu bahan/model, pengujian beban,
penyelesaian 10B.6 atau penerimaan Tahap 11. Panduan alur dan batas:
[DEVELOPMENT_NON_FIXTURE](DEVELOPMENT_NON_FIXTURE.md#dashboard-konfigurasi-dan-kesiapan--10b3).

## Tahap 10B.2 — provisioning CLI dan pengaitan dashboard

Selesai sesuai keputusan pengguna 13 Desember 2026: provisioning tetap operator
CLI; dashboard hanya materi/bind. Tidak menambah role atau endpoint provisioning.
Bootstrap rinci: [DEVELOPMENT_NON_FIXTURE](DEVELOPMENT_NON_FIXTURE.md#bootstrap-operator-dan-batas-kewenangan-10b2).

- Akun/guru nonaktif, guru belum memiliki kredensial, role/flag/relasi tidak cocok,
  group tanpa kelas dan assignment staf ditolak. Username normalized tetap unik.
  Provisioning akun/kelas memakai lock transaksi bersama; sandi dan assignment
  existing tidak ditimpa. Replay kelas identik mengembalikan ID sama.
- Migrasi additive `0011_noisy_sinister_six` menambah `provisioning_audits`
  append-only untuk aksi berhasil. Tidak menyimpan sandi atau body input. Readiness
  memerlukan migrasi ini; tidak ada backfill atau akun/run otomatis.
- Langkah 5 Kelola Materi mengurutkan run kompatibel lebih dahulu, menampilkan kelas
  dan alasan fixture/bukan DRAFT/sudah terikat. DTO berasal dari DB; server/worker
  memeriksa ulang. Binding tetap immutable dan jalur fixture existing dipertahankan.
- Tidak mengubah evaluator/media, aktivasi RESEARCH, konfigurasi ilmiah, atau hak
  konfigurasi guru/peneliti. Enrollment baru melalui provisioning akun siswa baru;
  penambahan enrollment akun berkredensial/reset/pindah kelas tetap di luar kontrak.

Bukti sesi implementasi, seluruh data sintetis pada PostgreSQL/pgvector sementara
`flubot_test_*` terisolasi (tanpa volume/database pengguna):

| Pemeriksaan | Hasil |
| --- | --- |
| Unit/UI | 79 tes lulus |
| Integrasi DEVELOPMENT non-fixture | 12 tes lulus, termasuk race username/kelas, rollback pada kegagalan credential, audit immutable dan assignment tetap |
| Integrasi auth/akses fixture | 15 tes lulus: login, signup tertutup, CSRF, spoof, lintas peran/kelas dan kredensial |
| Integrasi pengelolaan materi | 11 tes lulus: run/kelas melalui service resmi, daftar kompatibel, bind, retry, fixture dan rebind ditolak |
| Upgrade 0010→0011 + replay | `scripts/verify-provisioning-upgrade.ts` lulus; seluruh baris tabel public existing identik, pin tetap immutable, audit awal kosong |
| HTTP produksi | `scripts/verify-material-management-http.ts` lulus dengan build terbaru: bootstrap CLI guru/run/kelas, auth, antrean, retry/restart worker, publikasi, indeks dan pin |
| Browser Chromium | Login nyata, run kompatibel/fixture, alasan penolakan, double-click menghasilkan satu job bind SUCCEEDED, reload/pin tetap, keyboard, mobile 390×844 tanpa overflow horizontal |
| Typecheck, lint, whitespace | Lulus |
| Build produksi | Lulus dalam container terisolasi; dua warning tracing storage dinamis existing tetap ada |

Build host gagal berulang dengan Turbopack CSS loader saat membuka port lokal
(`Operation not permitted`), termasuk retry berizin; build source yang sama dalam
container berhasil. Artefak disalin untuk tes HTTP/browser, dengan symlink dependensi
`pg` disesuaikan ke instalasi host. Percobaan HTTP dengan artefak lama dan symlink
belum lengkap tidak dihitung lulus; pengujian terakhir memakai DB baru dan lulus.
Pada cek browser tidak ada Ollama aktif: daftar model 503, tetapi bind indeks
existing tetap berfungsi. Log server juga memuat diagnostik prerender `Math.random()`
pada inisialisasi auth; halaman dan pengujian interaksi tetap lulus, akar masalah
di luar perubahan provisioning ini belum diperbaiki. Tidak ada klaim mutu model, bahan, beban penelitian atau
kesiapan seluruh 10B/11. Migrasi tidak diterapkan ke database pengguna.

## Tahap 10B.1 — audit dan kontrak implementasi non-fixture

Audit 13 Desember 2026 disimpan di [STAGE_10B_PLAN.md](STAGE_10B_PLAN.md).
Dokumen membedakan dukungan existing dari pekerjaan lanjutan, menginventarisasi
29 kelompok guard fixture/DEVELOPMENT, matriks hak operator/peneliti/guru/siswa,
provisioning, kesiapan per kemampuan, konfigurasi immutable, acceptance criteria
sub-tahap, keputusan terbuka, dan batas terhadap Tahap 11.

Skema existing sampai migrasi 0010 memadai untuk pencatatan non-fixture terbatas;
tidak dibuat atau dijalankan migrasi baru. Evaluator/media non-fixture penuh tetap
terblokir. Hak kelola materi RESEARCHER tidak diperluas menjadi hak provisioning.
Pemeriksaan hanya source/skema/SQL, referensi dokumen dan whitespace; tidak ada
build, tes runtime, perubahan data, aktivasi RESEARCH, deployment atau commit.
Perubahan lokal pengguna pada `src/server/dialogue/worker.ts` dipertahankan.
Hasil tes pada catatan 10B di bawah adalah riwayat, tidak dijalankan ulang pada audit ini.

## Tahap 10B — dukungan non-fixture DEVELOPMENT; evaluator tetap terblokir

Cakupan dikonfirmasi pengguna 13 Desember 2026: provisioning akun/run/kelas,
konfigurasi instrumen/pembelajaran, dan alur siswa non-fixture dalam DEVELOPMENT.
**Infrastruktur dan jalur pencatatan tersedia; pembelajaran delapan tahap dengan
penilaian non-fixture belum dapat dituntaskan karena evaluator semantik belum
tersedia/disetujui.** Tidak mengklaim kesiapan penelitian atau menyelesaikan 10C/11.

### Implementasi

- CLI akun menerima `fixture: false` secara eksplisit; default legacy tetap true.
  CLI `development:configure class` membuat run DRAFT/kelas non-fixture dengan guru
  aktif non-fixture. Replay kelas identik aman; akun terprovision/pemilik/flag existing
  tidak ditimpa. Enrollment harus sesuai flag akun, kelas dan run.
- PRE/POST menerima instrumen non-fixture kompatibel. Draf pemilik tetap memerlukan
  form sesuai fase dan opt-in `allowOwnerDraft`; VALIDATED memerlukan validasi
  existing. Tidak ada durasi/jadwal default, aktivasi run atau RESEARCH.
- CLI `development:configure learning` memerlukan jadwal satu hari Asia/Jakarta,
  versi, peta seluruh butir PRE sesuai subkonsep, prioritas/rentang/jumlah eksplisit,
  rujukan review, enam prompt awal dari pengelola dan `evaluator: UNAVAILABLE`.
  Konfigurasi immutable dengan replay identik. Tidak memakai paket fixture sebagai
  materi asli. Migrasi 0010 mengganti constraint fixture-only dengan kecocokan
  payload; tidak memperbarui data existing atau menambah dependency.
- Siswa memulai sesi sesuai hasil PRE, menyimpan draf dan mengirim bukti non-fixture.
  Kiriman dicatat UNASSESSABLE; tidak memanggil evaluator sintetis, meloloskan tahap,
  mengubah penguasaan/prediksi atau menambah bantuan. Sesi tetap pada orientasi atau
  refleksi awal. Tindakan alat/media non-fixture ditolak; rentang demo tidak diterapkan.
- Dialog memerlukan indeks non-fixture terikat dan konfigurasi naskah/model/sumber
  dengan versi rubrik yang sesuai. Metadata/DTO/audit tidak lagi selalu berlabel
  fixture. Orientasi hanya pesan proses; refleksi dapat memakai naskah bersumber.
  Output invalid tidak diterima; dialog tetap tidak menilai atau mengubah tahap.
- UI dashboard existing menampilkan prasyarat kelas, proses/ack/error, batas evaluator,
  kesiapan dialog dan alasan tombol dinonaktifkan. Label fixture bersifat kondisional;
  rencana pascapretest mengarahkan pemeriksaan kesiapan ke ruang belajar.
- Guru kelasnya/peneliti dapat release POST untuk kelas non-fixture; remediasi selesai
  tetap bukan syarat. Snapshot perlakuan tidak lengkap disimpan. Regresi menemukan
  race release bersamaan: pembacaan join dapat memakai snapshot sebelum lock.
  Kini release dibaca ulang setelah lock kelas; replay bersamaan lulus tanpa duplikasi.

Panduan operasional: [DEVELOPMENT_NON_FIXTURE.md](DEVELOPMENT_NON_FIXTURE.md).
Kontrak/CLI utama berada di `src/server/learning/development.ts`, `learning/admin.ts`,
`learning/service.ts`, `auth/provision.ts`, `assessment/`, `dialogue/`,
`scripts/development-configure.ts`, migrasi 0010 dan komponen ruang belajar/dialog.
AC terkait: AC07/08/12/13/14/16/21 pada akses, privasi, penyimpanan, sumber, posttest
serta pemisahan mode; bukan klaim seluruh AC atau penilaian ilmiah sudah lulus.

### Pemeriksaan yang benar-benar dijalankan

Semua mutasi tes memakai container baru `flubot-stage10b-test`, image
`pgvector/pgvector:0.8.0-pg16`, database kosong terpisah berawalan `flubot_test_`,
dan storage sementara. Akun, instrumen, PDF, review serta model/embedding semuanya
sintetis. Flag false dibuat sejak awal hanya untuk menguji jalur non-fixture;
tidak ada konversi data aplikasi pengguna. Kredensial tes dibuat dalam memori.
Container pengujian telah dihentikan setelah verifikasi; storage PDF sementara
dibersihkan oleh suite. Tidak ada volume aplikasi pengguna diubah.

| Pemeriksaan | Hasil dan batas |
| --- | --- |
| `pnpm typecheck` | Lulus setelah koreksi nama field hasil buildIndex pada tes baru. |
| `pnpm lint` | Lulus seluruh repository setelah perubahan final kode. |
| `pnpm test` | 78 tes / 13 file lulus. |
| `pnpm test:development` | 8 tes lulus pada database kosong final: provisioning/login Better Auth, flag mismatch/rollback, kontrol ditolak, konfigurasi/pemetaan immutable, seluruh PRE melalui save/navigate/submit, start/retry/resume, bukti UNASSESSABLE, revisi/idempotency, autentikasi HTTP-handler/CSRF/lintas pemilik/verdict palsu, sumber/dialog dan POST bersamaan. |
| Regresi `test:auth` | 15 tes lulus. |
| Regresi `test:assessment` | 13 tes lulus. |
| Regresi `test:learning` | 10 tes lulus, termasuk fixture evaluator/media existing. |
| Regresi `test:dialogue` | 8 tes lulus. |
| Regresi `test:posttest` | 5 tes lulus pada database kosong baru setelah perbaikan konkurensi; percobaan pertama 4 lulus, 1 duplicate release gagal. |
| `FLUBOT_VERIFY=1 pnpm build --webpack` | Lulus pada pengulangan final, termasuk TypeScript, prerender dan route aplikasi. |
| Browser/computer-use | Dicoba: inventory apps/browser kosong, native service gagal startup dan browser access host unavailable. Klik/keyboard/reload/mobile belum diverifikasi. |
| Diff | `git diff --check` untuk perubahan 10B lulus; seluruh working tree masih memiliki trailing whitespace pada perubahan lokal pengguna di `fixtures/development/pdf.ts`, tidak diperbaiki di luar lingkup. |

Percobaan awal integrasi terhalang sandbox localhost, kemudian dijalankan dengan
akses ke container khusus. Pada iterasi pertama tes sumber salah meminta REFLECTION
untuk siswa ORIENTATION dan ditolak FORBIDDEN sebagaimana mestinya. Tes diperbaiki:
siswa kedua menyelesaikan PRE yang sesuai melalui API layanan untuk masuk REFLECTION,
tanpa menulis ulang state. Seluruh suite kemudian lulus pada database kosong baru.
Model dan embedding sintetis diuji bersama pgvector/worker fungsi nyata; ini bukan
bukti kualitas atau latency model Ollama aktual. HTTP di suite adalah Request/Response
handler dengan sesi nyata, **bukan** server produksi melalui socket atau browser.

### Batas dan keputusan yang tetap terbuka

- Paket/peta/prioritas/pertanyaan/rubrik/validasi ahli aktual, durasi dan jadwal sah
  harus disediakan pengelola. Rujukan review DEVELOPMENT bukan validasi ahli.
- Evaluator non-fixture belum tersedia; tidak ada penilaian atau transisi otomatis.
  Alur delapan tahap, media non-fixture dan evaluator fallback belum selesai.
  Mengaktifkannya memerlukan paket dan aturan evaluasi sah, bukan mengubah flag.
- Paket followup non-fixture tidak diperluas pada 10B. Konten pembahasan/followup
  tetap tidak dibuat otomatis. K01–K07/M04 tidak diubah.
- Belum diuji: browser/mobile/keyboard, HTTP socket produksi untuk perubahan 10B,
  Ollama aktual, deployment/image Compose baru, beban kelas, backup/restore,
  migrasi upgrade pada salinan database berisi data existing, dan Windows.
- Perubahan lokal pengguna pada `fixtures/development/pdf.ts` dan
  `src/features/materials/manager.tsx` dipertahankan. Tidak ada mutasi database
  pengguna, provisioning akun asli, aktivasi RESEARCH, deployment atau commit.

## Tahap 10A.3 — verifikasi otomatis dan panduan selesai; browser tertunda

Panduan utama [MATERIALS.md](MATERIALS.md) kini sepenuhnya melalui **Kelola Materi
Peneliti**: unggah, pemetaan/review, publikasi, indeks, dan pengaitan run. Langkah,
status, hasil, pemulihan, serta prasyarat pengelola dipisahkan dengan jelas.
JSON/UUID/perintah Docker tidak diperlukan dalam prosedur impor peneliti.
Panduan CLI existing dipindahkan ke [MATERIALS_CLI.md](MATERIALS_CLI.md) sebagai
referensi pemeliharaan developer, termasuk cara mengulang verifikasi terisolasi.

### Bukti pemeriksaan 13 Desember 2026

Semua mutasi pengujian berlangsung dalam container baru `flubot-stage10a3-test`,
PostgreSQL 16/pgvector 0.8.0, pada database kosong berbeda berawalan `flubot_test_`
untuk management, retrieval, dan HTTP. Setiap suite memeriksa kekosongan database,
menjalankan migrasi 0000–0009, dan memakai storage sementara. PDF, akun dan bukti
persetujuan sintetis hanya dipakai oleh pengujian otomatis. Dokumen/run sintetis
berflag non-fixture hanya menguji jalur materi asli dalam isolasi ini.
Tidak ada pembacaan atau mutasi materi penelitian existing, perubahan label menjadi
fixture, aktivasi RESEARCH, atau deployment aplikasi pengguna.

| Pemeriksaan yang dijalankan | Hasil dan batas bukti |
| --- | --- |
| `pnpm typecheck` | Lulus, termasuk skrip HTTP yang diperluas. |
| `pnpm lint` | Lulus seluruh repository. |
| `pnpm test` | 76 tes / 12 file lulus pada pengulangan. Percobaan awal: 75 lulus, 1 timeout ekstraksi PDF pada batas 5 detik saat pemeriksaan lain berjalan; pengulangan lulus tanpa perubahan tes tersebut. |
| `pnpm test:material-management` | 9 tes lulus: autentikasi/role, origin, PDF invalid/batas MIME/ukuran, idempotency, review/revisi, publikasi, retry, binding, privasi, dan recovery state persisten. |
| `pnpm test:materials` | 8 tes lulus: retrieval halaman/subkonsep/tahap, binding versi tetap, batas akses kelas/siswa, instrumen privat ditolak, dan audit kegagalan embedding. |
| `pnpm build` | Gagal: Turbopack tidak dapat bind port internal (Operation not permitted); pengulangan dengan izin eksekusi lebih luas juga gagal. Tidak dinyatakan lulus. |
| `pnpm build --webpack` | Lulus build produksi, TypeScript, prerender dan route aplikasi. Build ini dipakai untuk verifikasi HTTP. |
| `scripts/verify-material-management-http.ts` | Lulus end-to-end HTTP pada build produksi dengan login/sesi nyata, PostgreSQL/pgvector dan worker proses OS nyata; server protokol Ollama sintetis hanya dalam tes. |
| Browser/computer-use | Dicoba; browser access host tidak tersedia dan native service gagal startup. Klik/keyboard, rendering PDF, reload UI/sessionStorage, double click UI dan viewport mobile belum diuji. |
| Diff | `git diff --check` untuk berkas tahap ini lulus. Pemeriksaan seluruh working tree menemukan trailing whitespace pada perubahan lokal sebelumnya di `src/features/monitoring/panel.tsx`; tidak diubah/dimasukkan checkpoint ini. |

Skrip HTTP yang diperluas memverifikasi:

- Peneliti mendapat halaman dan berhasil unggah dua halaman, menyimpan review
  parsial lalu membacanya kembali, memetakan, menerbitkan, membuat indeks, dan
  mengaitkannya ke run non-fixture kompatibel yang disiapkan oleh harness tes.
- Guru/siswa diarahkan ke ruangnya; akses API baca/mutasi ditolak 403, tanpa login
  ditolak 401. PDF privat dokumen yang sudah ada ditolak untuk ketiganya;
  akses peneliti memakai `no-store`. Origin asing ditolak server.
- Replay unggah/publikasi bersamaan mengembalikan artifact/job yang sama, konflik
  kode-versi dan revision lama ditolak. Ini bukti request bersamaan dan baca ulang
  server, **bukan** bukti klik ganda atau reload browser.
- Respons layanan embedding 503 menyebabkan daftar model gagal dan pekerjaan indeks
  FAILED; pemulihan layanan dan retry berhasil. Adapter Ollama runtime benar-benar
  memanggil HTTP stub; kualitas/model Ollama aktual belum diuji ulang.
- Worker dihentikan dengan SIGKILL ketika request embedding sedang berlangsung;
  pekerjaan tetap RUNNING dan worker proses baru menyelesaikannya. Restart antar
  pekerjaan juga nyata. Simulasi crash pada batas commit/ack tercakup suite management;
  bukan klaim seluruh skenario listrik mati/disk rusak.
- Retrieval HYDROSTATIC/ANALYSIS mengembalikan halaman 1; PASCAL/CONCLUSION halaman 2;
  kombinasi yang tidak dipetakan menghasilkan NO_MATCH. Setelah versi dokumen 2 dan
  indeks baru dibuat, run tetap mengambil dokumen versi 1; rebind ditolak. Indeks baru
  yang gagal juga tidak mengubah indeks terikat.
- Dokumen unggahan tetap `fixture=false`. Instrumen ASSESSMENT_PRIVATE tidak dapat
  dipratinjau/diterbitkan, dan akses siswa hanya pada konteks yang diizinkan, dibuktikan
  suite integrasi. Deteksi semantik kunci tes yang salah dilabeli MATERIAL tetap
  tanggung jawab review manusia, bukan kemampuan otomatis yang diklaim.

Percobaan HTTP pertama berhenti pada publikasi versi kedua karena teks fixture terlalu
pendek sehingga EMPTY_OR_SCANNED; pengaman bekerja sesuai aturan. Fixture diperbaiki,
lalu **seluruh** skrip lulus pada database kosong baru. Server HTTP/embedding ditutup,
storage sementara dibersihkan. Container uji dihentikan setelah verifikasi; tidak ada
volume aplikasi pengguna diubah. Perubahan lokal sebelumnya pada `client.ts` dan
`panel.tsx` dipertahankan di luar checkpoint 10A.3.

### Batas impor dan langkah berikutnya menuju 10B

**Sisa verifikasi impor 10A:** uji browser nyata ketika tersedia (klik, fokus keyboard,
PDF viewer, perubahan lokal belum disimpan, konflik antartab, reload/sessionStorage,
double click dan mobile). Uji deployment/reverse proxy, model embedding aktual,
relevance PDF penelitian, kualitas OCR/rumus dan kapasitas kelas belum dilakukan.
Jangan mengartikan bukti sintetis sebagai persetujuan publikasi materi penelitian.

**Hambatan pembelajaran non-fixture 10B:** pipeline impor dapat menerbitkan dan
mengikat materi non-fixture pada run kompatibel dalam isolasi. Namun pembelajaran
existing masih memeriksa fixture pada run/enrollment/akun, konfigurasi pembelajaran,
dan instrumen pretest (`src/server/learning/service.ts`, `admin.ts`). Tidak adanya run
resmi bukan alasan mengubah label materi asli. Penyediaan akun/run/kelas non-fixture,
konfigurasi pembelajaran/evaluator, instrumen dan prasyarat dialogue harus disiapkan
secara resmi, kemudian diuji melalui alur siswa tanpa bypass guard. Status terhubung
materi belum membuktikan chatbot siap. RESEARCH tetap tidak aktif; K01–K07/M04 tetap.

## Tahap 10A.2 — antarmuka Kelola Materi Peneliti (tersedia untuk uji DEVELOPMENT)

- Halaman `/peneliti/materi` dan navigasi khusus RESEARCHER mengikuti dashboard
  existing. Halaman memeriksa identitas server; guru/siswa diarahkan ke ruangnya
  dan endpoint baca privat/mutasi tetap menolak akses mereka.
- Form PDF/kode/judul/versi, draf tersimpan, materi existing read-only, pratinjau
  PDF privat dan ekstraksi per halaman tersedia. Instrumen privat tidak ditampilkan
  sebagai PDF/materi. Tidak ada impor ulang atau perubahan data existing otomatis.
- Pemetaan rentang subkonsep/tahap dilakukan eksplisit, dengan daftar halaman belum
  dipetakan. Perubahan peta membatalkan konfirmasi review UI. Bukti ahli, pemeriksaan
  halaman, rumus/tabel dan persetujuan disimpan sebagai draf parsial; tidak ada
  pemetaan ilmiah otomatis atau persetujuan ahli yang dikarang.
- Kontrak PATCH diperluas untuk peta kosong/review parsial, dengan validasi nomor
  halaman unik dan sesuai PDF. Gate publikasi tetap ketat: bukti, konfirmasi penuh,
  review seluruh halaman, peta nonkosong dan ekstraksi layak. Revision melindungi
  konflik tab; hasil simpan dapat dimuat kembali. Field reviewer tetap milik server.
- Pilihan dokumen, indeks dan run/kelas berasal dari database; model berasal dari
  daftar Ollama lokal existing. Daftar API dipaginasi hingga lengkap. Digest/dimensi,
  ID, path server, JSON dan perintah operasional tidak menjadi isian pengguna.
- Publikasi, indeks siap dan pengaitan run dipisahkan. Sumber dalam indeks terlihat;
  pilihan run menampilkan kelas yang benar-benar terkait dan konfirmasi dampak
  seluruh kelas. Run fixture/terikat tidak menerima pengaitan baru. Pengaitan tetap
  immutable dan tidak diklaim sebagai aktivasi chatbot/penelitian.
- Status job nyata dipantau dari database, tanpa persentase perkiraan. Retry hanya
  tersedia bagi pemohon pekerjaan gagal. Kunci request dan pilihan draf dapat pulih
  melalui session storage; pekerjaan dan draf tersimpan pulih dari server. Isian
  lokal belum tersimpan diberi status/peringatan, bukan diklaim sudah aman di server.
- Kontrol native berlabel, fieldset/legend, status/error, keadaan kosong/loading,
  fokus keyboard dan layout satu kolom mobile disediakan. Tidak ada dependency,
  migrasi baru, deploy, atau modifikasi database aplikasi pengguna.

Pemeriksaan nyata: **76 unit/struktur UI**, **9 integrasi management**, ESLint file
terkait, TypeScript lewat build, build produksi `--webpack`, dan pemeriksaan diff
file tahap ini lulus. Integrasi menggunakan PostgreSQL pgvector kosong terisolasi,
migrasi 0000–0009 dan storage sementara. Mencakup izin/CSRF, upload, ekstraksi,
publikasi, kegagalan/retry embedding, binding immutable, restart/recovery, review
parsial, nomor halaman tidak sah, dan pembatalan review saat peta berubah.

Skrip `scripts/verify-material-management-http.ts` juga lulus pada database kosong
terpisah: halaman produksi RESEARCHER, redirect guru/siswa, penolakan mutasi lewat
HTTP autentikasi nyata, upload PDF sintetis dua halaman, ekstraksi worker, simpan
review parsial lalu baca ulang, PDF privat/no-store, dan blok publikasi belum lengkap.
Server HTTP test dihentikan setelah pemeriksaan. Semua data uji sintetis; provider
embedding integrasi sintetis, bukan klaim uji kualitas/kinerja model aktual.

Batas: layanan browser/computer-use tidak tersedia ketika dicoba (browser host dan
layanan native gagal tersedia). Karena itu **klik/keyboard nyata, rendering PDF dalam
browser, viewport mobile dan E2E browser seluruh alur belum terverifikasi**; tes
struktur HTML bukan penggantinya. Ollama aktual, reverse proxy, beban, build image
Compose dan deployment belum diuji pada tahap ini. Lanjutkan verifikasi browser dan
panduan lapangan pada 10A.3. RESEARCH tetap tidak aktif; K01–K07/M04 tidak berubah.

## Tahap 10A.1 — backend Kelola Materi Peneliti (selesai untuk uji DEVELOPMENT)

- Persetujuan pengguna 12 Desember 2026 memperluas M03/AC17 dari developer-only
  menjadi developer atau RESEARCHER terautentikasi. Guru/siswa tetap ditolak.
  Tidak ada role ADMIN baru. Revisi dicatat di kontrak API dan spesifikasi lokal
  PRD/BRD/DECISIONS/playbook; folder `AGENTS/` tetap diabaikan Git, sesuai konfigurasi
  repository. Keputusan yang berlaku juga tercatat pada dokumen API yang dilacak Git.
- Endpoint `/api/research/materials` menyediakan upload PDF bounded ke storage privat,
  metadata, ekstraksi/preview halaman, draf pemetaan/review dengan revision,
  publikasi, indeks embedding, binding run, daftar sumber existing dan status/retry.
  Preview/PDF instrumen privat tidak diekspos. Tidak ada perubahan otomatis terhadap
  materi, file private-materials, atau data penelitian existing.
- Migrasi 0009 menambah draf dan pekerjaan persisten. Worker material menggunakan
  pipeline existing; publikasi memeriksa review seluruh halaman dan indeks hanya
  dibuat lengkap dalam transaksi. Digest/dimensi ditentukan server dan dipin untuk
  retry. Advisory lock dan koneksi SQL yang sama mencegah worker lama melakukan
  commit setelah kehilangan lock; recovery merekonsiliasi artifact immutable.
- Request berulang memakai idempotency key; payload berbeda ditolak. Draf dibekukan
  saat publish. Versi terbit dan pengaitan run tetap immutable. Kegagalan tidak
  mengganti indeks aktif. Run fixture ditolak dengan FIXTURE_MISMATCH untuk materi
  asli. RESEARCH tidak diaktifkan; seluruh unggahan web tetap non-fixture.
- Compose menambahkan `materials-worker`, memakai volume material_data persisten.
  Tidak ada dependency/layanan baru. Panduan CLI tetap berlaku hingga UI Tahap
  10A.2/10A.3 tersedia. Kontrak: [MATERIAL_MANAGEMENT_API.md](MATERIAL_MANAGEMENT_API.md);
  pengantar [MATERIALS.md](MATERIALS.md) diperbarui.

Pemeriksaan nyata: 66 unit test, 8 integrasi management, dan 8 integrasi material
existing lulus. Kedua suite integrasi menjalankan migrasi 0000–0009 pada database
PostgreSQL pgvector Docker kosong terpisah dan storage sementara. Cakupan: role,
401/403/CSRF, batas upload termasuk tanpa Content-Length, input rusak, idempotency,
revision/review, PDF privat, non-fixture, retrieval halaman/tahap, kegagalan embedding,
retry dengan model terpin, worker bersamaan, akun nonaktif dan simulasi pemulihan
RUNNING/crash pada batas artifact commit dan job ack. TypeScript, ESLint file terkait,
`git diff --check`, build produksi `--webpack`, serta `docker compose config --quiet`
dengan nilai sintetis lulus. Deklarasi runtime eksplisit dihapus mengikuti panduan
Cache Components Next.js lokal; build final berhasil tanpa perubahan konfigurasi.

Batas: belum ada UI/browser E2E, uji upload melalui reverse proxy, penghentian proses
OS di tengah operasi, embedding model aktual untuk API baru, build image Compose
baru, atau benchmark kapasitas. Uji embedding memakai provider sintetis di test saja;
runtime menggunakan Ollama. Restart diuji lewat state persisten/simulasi batas commit,
bukan klaim uji seluruh skenario listrik mati. Tidak ada deploy atau aktivasi RESEARCH.
Berikutnya Tahap 10A.2 (antarmuka), 10A.3 (verifikasi UI dan panduan), kemudian 10B
untuk ketergantungan fixture pembelajaran. K01–K07/M04 tidak berubah.

## Tahap 10 — monitoring, ekspor dan pengelolaan kelas (tersedia untuk uji DEVELOPMENT)

- Dashboard guru/peneliti menampilkan peserta dari database, kategori tes, progres,
  detail sesi/jalur/target, bantuan, prediksi, sumber pengamatan/arsip, video evidence,
  percakapan per giliran, tindak lanjut, insiden, dan status PDF/video read-only.
- Guru hanya kelasnya. Catatan teknis/insiden tidak mengubah tahap atau hasil.
  Bantuan konsep guru hanya dapat dicatat setelah POST peserta final; peneliti
  dapat mencatat observasi bantuan darurat sebelum POST. Retry catatan idempotent.
- Kode peserta stabil per enrollment; nama–kode disimpan terpisah dan hanya dapat
  diakses/diisi peneliti. Endpoint akun juga tidak lagi mengungkap username siswa
  kepada guru. Nama penghubung dan metadata autentikasi tidak masuk ekspor default.
- CSV tes/rekap dan JSON percakapan/audit memakai snapshot transaksi konsisten,
  versi, fixture, flag kelengkapan/perlakuan/bantuan, serta seluruh peserta termasuk
  yang belum mulai. Formula injection CSV dinetralkan. Hasil followup terpisah.
- Migrasi 0008 menambah `monitoring_notes` dan `participant_identities`; readiness
  memeriksa keduanya. Tidak ada dependency baru, perubahan keputusan atau deploy.

File utama: `src/server/monitoring/`, `src/features/monitoring/panel.tsx`,
`src/app/api/monitoring/route.ts`, schema/migrasi 0008, navigasi dashboard,
`tests/monitoring*`, serta panduan [MONITORING.md](MONITORING.md).

Mapping AC: AC12 mempertahankan sumber data, evidence video dan mode/log AI tiap
turn dalam ekspor; AC13 scope kelas, penghubung identitas peneliti, bantuan teknis
sebelum POST dan tanpa override; AC10/AC11 flag perlakuan dan followup tetap terpisah;
AC17 status bahan read-only tanpa upload guru.

Pemeriksaan: 64 unit test dan 5 integrasi monitoring lulus. Integrasi menjalankan
migrasi 0000–0008 pada PostgreSQL pgvector Docker kosong khusus test; mencakup
AC12/AC13, kecocokan hasil/response/state dengan DB, peserta tanpa tes, 401/403/404,
CSRF, no-store, formula injection (unit), retry catatan, identitas privat, dan
larangan mutasi tahap melalui catatan. TypeScript, ESLint file terkait, `git diff
--check`, dan build produksi `--webpack` lulus.

Batas: belum ada uji browser/mobile, beban 35 peserta atau build image Compose
terbaru. Isi teks bebas tidak disensor otomatis; gunakan kode peserta pada catatan.
Status video konfigurasi bukan pemeriksaan uptime URL. Tabel cadangan aktual belum
tersedia; uji ekspor memakai marker historis sintetis, tidak mengaktifkan fallback.
Aktivasi RESEARCH tetap diblokir; K01–K07 dan M04 tidak diubah. Selanjutnya Tahap 11:
uji terpadu, browser, beban, backup/restore, dan kesiapan penelitian.

## Tahap 9 — posttest, hasil dan tindak lanjut (tersedia untuk uji DEVELOPMENT)

- Release per kelas oleh guru pemilik kelas/peneliti, dalam jendela konfigurasi POST
  pengelola. Siswa dan guru lintas kelas ditolak. Release immutable dan idempotent.
- Mesin 15 butir existing dipakai untuk POST; pretest harus final, tetapi completion
  pembelajaran/video bukan gate. Order berbeda tersimpan. Snapshot perlakuan diambil
  saat POST dimulai, immutable; attempt lama tidak diisi ulang dengan tebakan.
- Hasil utama final tetap immutable. UI hasil final menampilkan ringkasan dan hanya
  pembahasan yang telah disiapkan/approved; tanpa bahan tampil menunggu konten.
- MSC: satu followup/subkonsep, fenomena/kegiatan alternatif dan dua butir three-tier,
  durasi eksplisit, autosave/revision/ack, deadline worker dan transaksi. LK: penguatan,
  tidak dipromosikan otomatis. Hasil followup terpisah dari efektivitas utama.
- Paket konten developer-only, versi tetap, bukti ahli dan kutipan PDF terbit pada
  indeks run diperiksa. Tidak ada generasi soal/materi AI. Migrasi 0007 menambah tiga
  tabel, snapshot dan trigger immutable. Tidak ada dependency/service baru.

Mapping AC: AC04/AC08/AC21 posttest bagi peserta belum selesai (termasuk video),
AC07 rencana/hasil sesuai fase tanpa label diagnosis di payload siswa, AC09 reuse
mekanisme tes/deadline/revision, AC10 hasil utama dan status perlakuan terpisah,
AC11 satu followup/subkonsep dengan dua butir dan konten alternatif tervalidasi.

Pemeriksaan yang sudah dijalankan: 62 unit, 13 integrasi assessment, 10 integrasi
learning/video, 5 integrasi posttest/followup lulus. Migrasi 0000–0007 dijalankan pada
PostgreSQL pgvector Docker kosong khusus test. Pengujian meliputi release/kelas/role,
CSRF/401, peserta belum selesai, snapshot/order, bahan belum tersedia, akses pemilik,
followup ganda, revisi dua tab, LK, timeout tanpa browser, serta hasil immutable.
Fixture PDF/embedding hanya dibuat dalam direktori sementara pengujian.
TypeScript, ESLint pada file terkait, dan build produksi `--webpack` lulus. Build
Turbopack dua kali terhambat pembatasan port proses CSS di lingkungan agen;
konfigurasi bundler project tidak diubah. Build image Compose belum dijalankan.

Batas: belum diuji melalui browser nyata/mobile, 35 pengguna serentak atau build
image Docker aplikasi terbaru. Paket pembahasan/followup aktual belum diterbitkan.
K03 tetap terbuka; akses kontrol DEVELOPMENT mengikuti konfigurasi tes/release,
remediasi kontrol sebelum POST tetap ditutup. Aktivasi RESEARCH tetap diblokir;
K01–K07 dan M04 tidak diubah. Tidak ada deploy atau perubahan data penelitian.
Panduan percobaan Docker dan CLI: [POSTTEST.md](POSTTEST.md).

## Tahap 8 — dialog Sokratik (kode tersedia, verifikasi model akhir tertunda)

UI chat di ruang belajar, Route Handler, antrean PostgreSQL dan dialogue-worker
Compose tersedia. Model hanya memilih naskah klarifikasi yang direview; ID naskah,
source IDs dan kutipan harus cocok dengan sumber retrieval terikat run, tahap dan
pertanyaan server. JSON valid tidak dianggap bukti kebenaran. Tidak ada output mentah,
variasi materi baru, kunci, penilaian atau transisi dari model. Konteks kurang memberi
respons terbatas. Orientasi/prediksi tidak menerima koreksi konsep melalui model.

Antrean maksimum 8, satu pending per sesi/satu aktif global; idempotency, pembatalan,
lease crash dan respons stale ditangani persisten. Respons diterima memakai counter
klarifikasi existing (maksimum 2); counter petunjuk tetap terpisah. Batas 30 detik,
satu retry, gangguan >120 detik dan fallback naskah tervalidasi tersedia. Tanpa
naskah/evaluator semantik yang disetujui, UNASSESSABLE/needsReview, bukan lulus.
Audit final immutable mencatat model/digest, prompt, naskah/rubrik, versi sumber,
mode, dukungan, percobaan dan latensi. Migrasi 0006 menambah config/turns serta guard.

AC01: tahap awal tidak dikoreksi; chat tidak mentransisikan tahap. AC12: mode/naskah/
sumber dan latensi tersimpan untuk ekspor berikutnya; fitur ekspor belum ditambahkan.
AC16: hanya naskah approved dengan dukungan chunk relevan; sumber palsu, instruksi
chat/PDF, output tambahan, variasi baru dan respons terlambat ditolak. Tidak ada
library baru atau perubahan lockfile. CLI konfigurasi khusus developer DEVELOPMENT.

Pemeriksaan yang telah dijalankan:
- 57 unit lulus (9 khusus dialog), ESLint dan TypeScript lulus.
- 8 integrasi pada DB kosong flubot_test_stage8_final lulus: migrasi, akses,
  idempotency, counter, fallback, sumber kurang, cancel/stale, lease dan kapasitas.
- Regresi HTTP produksi pada flubot_test_stage8_http lulus: login/role/tes/belajar,
  chat enqueue, worker, limited response, history, idempotency dan DELETE cancel.
- Production build dengan /api/dialogue lulus; tidak deploy ke aplikasi pengguna.
- Model qwen3:0.6b berhasil diunduh, adapter nyata menghasilkan JSON tetapi sourceIds
  duplikat; respons ditolak server (diagnostik sekitar 19,4 detik, bukan benchmark).
  Schema generasi kemudian dipersempit ke ID/jumlah sumber aktual tanpa melonggarkan
  validator. Uji ulang nyata tertunda: Docker Desktop mengembalikan Internal Server
  Error pada 8 Desember. Integrasi/HTTP penuh juga belum diulang setelah penyempurnaan
  metadata audit, whitelist auth session ID, schema model dan pemulihan UI terakhir.

Batas: tidak ada klaim dialog model nyata sudah diterima atau mutu pembelajaran telah
tervalidasi. Browser/mobile/keyboard, 35 siswa, model semantik/evaluator penelitian
belum diuji. Naskah/rubrik/source binding asli harus disiapkan; jangan melabeli sumber
asli sebagai fixture. Research tetap diblokir, K01–K07/M04 tetap. Tidak ada migrasi,
config naskah atau perubahan data penelitian pada DB pengguna. Container tes terpisah
flubot-stage8-audit dipertahankan; status akhir Docker belum dapat diperiksa.

Cara menjalankan dan menyiapkan naskah: [DIALOGUE.md](DIALOGUE.md).
Berikutnya pulihkan Docker, ulang uji adapter nyata dan integrasi akhir, lalu review
naskah/sumber sebelum penggunaan peserta. Tahap 9 belum dikerjakan.

## Ollama Docker dan verifikasi nyata — 7 Desember 2026

Ollama 0.40.21 terpasang pada service Compose, dipin manifest digest
8079c3b9ed3c128e1eb2f5f59157f5ad895b7050eb8a9fcd4c06f496b282c3fd.
Volume ollama_data persisten; tidak ada port Ollama dipublikasikan ke host.
.env.docker memakai http://ollama:11434; tidak membutuhkan instalasi Ollama native.
Model embeddinggemma:latest berhasil diunduh (sekitar 621 MB), digest
85462619ee721b466c5927d109d4cb765861907d5417b9109caebc4e614679f1,
dimensi aktual 768. Helper scripts/embedding-info.mjs memeriksa koneksi,
model/digest sebelum-sesudah dan vektor nyata tanpa mengakses database.

Verifikasi: build image aplikasi dan TypeScript lulus; Compose valid; ESLint helper
lulus; health aplikasi 200. Restart Ollama dan startup Compose --no-build --wait
lulus; probe embedding setelah restart menghasilkan digest/dimensi yang sama
tanpa mengunduh ulang model. 48 unit lulus dengan satu worker dan timeout 30 detik
(default paralel sempat timeout pada ekstraksi PDF saat host sibuk, 47/48 lulus).
Uji Ollama nyata pada DB khusus flubot_test_ollama_20261207 lulus: PDF sintetis,
review fixture, indeks pgvector, binding run fixture, FOUND dengan halaman tepat,
NO_CORPUS, filter subkonsep, penolakan lintas kelas dan tiga audit tersimpan.
Ini pengujian alur teknis dengan query identik, bukan evaluasi relevansi ilmiah.

Metadata aktual disimpan di private-materials/embedding-info.json dan index.json.
Modul asli yang sudah diterbitkan pengguna belum dibuatkan indeks: pageMap tersimpan
baru halaman 1 (sampul), dan satu-satunya run aplikasi adalah fixture. Jangan ubah
label sumber asli menjadi fixture. Pemetaan materi perlu diperbaiki melalui impor
versi baru dan review, termasuk referensi validasi ahli yang spesifik; binding
materi asli menunggu run non-fixture resmi. Tidak ada aktivasi atau perubahan data
penelitian, tidak ada publikasi materi oleh agent, dan K01–K07/M04 tetap.

Panduan Docker/MATERIALS diperbarui. Berikutnya finalisasi pemetaan/validasi sumber
serta cakupan run; Tahap 8 belum diterapkan. Kualitas retrieval Bahasa Indonesia,
rumus dan beban kelas penuh belum diuji. Perangkat ini memakai CPU Docker 4 core,
sekitar 4 GB RAM; hasil teknis tidak menjamin performa untuk seluruh kelas.

## Panduan Docker — 7 Desember 2026

Docker ditetapkan sebagai jalur pengguna untuk aplikasi/database. README, panduan
Docker dan MATERIALS memisahkan native sebagai alternatif yang harus dilewati.
Contoh CLI material memakai Docker exec, dengan path PDF container dan JSON host
dibedakan. Pada pembaruan panduan awal ini Ollama masih layanan host terpisah
(kini digantikan setup Compose di atas). Perubahan dokumentasi saja; diperiksa
dengan git diff --check, tidak menjalankan container atau mengubah database.

## Tahap 7 — corpus PDF privat dan pencarian (DEVELOPMENT)

CLI developer `pnpm materials` menyediakan import, preview, publish, index, bind,
dan search. PDF disimpan di luar public; checksum, ekstraksi per halaman, metadata,
review ahli, chunk, model/digest/dimensi dan versi disimpan. Impor tidak menerbitkan
otomatis; PDF gagal, kosong/pindai atau glyph rusak diblokir. Review rumus dan bukti
ahli tetap pekerjaan manusia. Tidak ada halaman upload guru atau generasi jawaban.

Migrasi 0005 menambah pgvector dan tabel material/audit. Compose memakai pgvector
0.8.0 PostgreSQL 16 dengan digest tetap; parser pdfjs-dist 5.4.624 tercatat di lockfile.
ResearchRun dipasangkan ke satu versi indeks immutable. Pencarian cosine exact
memfilter versi, validasi, subkonsep, tahap dan akses sebelum mengembalikan halaman.
Akses siswa mengikuti tahap server; guru hanya run kelasnya. Audit menyimpan hasil
pencarian privat. Model/dimensi tidak cocok gagal tertutup, tanpa fallback AI.

AC16/AC17: 48 tes unit dan 8 integrasi material lulus, termasuk PDF gagal, tanpa
corpus, versi lama, halaman, kunci privat, dimensi, perubahan model, akses lintas
kelas dan konteks siswa. TypeScript, ESLint serta production build lulus. PDF
sintetis dirender dan diperiksa visual. Regresi HTTP produksi lulus (auth, tes,
pembelajaran, serta API material: 401, penolakan tahap siswa dan NO_CORPUS).
Validasi Compose dengan env sintetis lulus. Pengujian database memakai container fixture
khusus, bukan database pengguna. Panduan: [MATERIALS.md](MATERIALS.md).

Batas: panggilan Ollama diuji melalui mock kontrak; unduhan/model Ollama nyata,
kualitas retrieval Bahasa Indonesia/rumus, beban 35 siswa, migrasi volume pengguna
existing, Docker app build dan browser/mobile belum diuji pada tahap ini. Tidak ada
PDF aktual diterbitkan atau diimpor; tidak ada data penelitian berubah. RESEARCH
masih diblokir; K01–K07 dan M04 tidak diubah. Jawaban konfirmasi bukan publikasi
materi otomatis. Berikutnya: jalankan Ollama nyata, review sumber dan validasi
retrieval; Tahap 8 dapat memakai kontrak ini tanpa mengaktifkan corpus yang belum sah.

## Tahap 6 — simulasi, pengamatan dan video (DEVELOPMENT)

Port React/SVG dongkrak dari hydraulic-template wireframe, form manual dan tautan
PhET tersedia pada penyelidikan. Server mengunci F1/A1, menghitung p1/p2/F2 dengan
konversi cm², menyimpan unit/config/version/waktu dan menolak duplikat/nonfinite.
Reset mengarsip batch serta bukti video tanpa mengubah prediksi, bantuan atau tahap.

Video hanya dibuka setelah ≥3 pengamatan disegel. Native memakai coverage laporan
pemutar berurutan yang diperiksa terhadap waktu server; link eksternal hanya
LINK_OPENED, bukan selesai. Hilangnya video/media gagal mempertahankan data dan
mengunci analisis. Tidak ada fallback buatan atau kontrol presenter. SC tetap
refleksi/penerapan; posttest terjadwal tidak bergantung penyelesaian video.

Verifikasi 5 Desember 2026: 42 tes unit, 10 integrasi pembelajaran/media (termasuk
fresh migration, API, reset/reload dan native playback menuju analisis), ESLint,
TypeScript dan production build lulus. Database flubot_test_stage6* dalam container
khusus flubot-stage6-audit; container dihentikan setelah pengujian tanpa menghapus
volume. git diff --check lulus. Tidak mengubah database pengguna/penelitian. Tidak ada
dependency, deploy atau migrasi baru; state JSONB/event existing menyimpan batch.

AC18: perhitungan/kontrol/numerik teruji. AC19: reload/arsip/prediksi/bantuan teruji;
fallback belum tersedia. AC20: seal, unavailable, coverage, seek/claim palsu dan
media gagal teruji domain/API. AC21: SC/posttest tetap, presenter ditolak. Telemetri
browser bukan bukti perhatian dan bukan mekanisme anti-kecurangan sempurna.

Batas: RESEARCH tetap diblokir. Rentang/units manual masih fixture u/v; model
Pascal memakai rentang demo M04, belum tervalidasi. Kandidat video docs/video tidak
dipublikasikan. Sumber/validasi media, tabel cadangan dan keputusan mekanisme video
eksternal masih diperlukan. Browser host unavailable, sehingga playback video nyata,
PhET online, mobile/keyboard, Docker image baru, Windows dan 35 siswa belum diuji.
K01–K07 terbuka, M04 sementara; hanya R01/R06 disetujui.
Cara mencoba dan kontrak: [INVESTIGATION.md](INVESTIGATION.md).
Berikutnya finalisasi paket media/rentang atau Tahap 7 sesuai instruksi pengguna.

## Toggle kata sandi login — 5 Desember 2026

Input password kini memiliki tombol Lihat/Sembunyikan, default tersembunyi.
Tombol tidak melakukan submit dan mengikuti status pending form. Nama aksesibel
menjelaskan aksi serta merujuk input password. Alur login tetap sama.
Pemeriksaan: ESLint, TypeScript dan diff; interaksi browser belum diuji langsung.

## Desain login mengikuti wireframe — 5 Desember 2026

Halaman /login menggunakan dua panel, warna, font lokal, logo tetes, ilustrasi
bejana dan ukuran responsif dari HTML wireframe. Perubahan hanya markup/CSS;
LoginForm, endpoint auth, validasi, sesi dan redirect tetap. Kontrol pemilihan
peran, pendaftaran serta navigasi demo tidak ditambahkan. Style panel login
terpisah dari halaman error yang memakai auth-shell/auth-card.
ESLint, TypeScript dan git diff --check lulus. Pemeriksaan visual browser belum
tersedia (browser access host unavailable); belum mengklaim kesamaan pixel.
Cara mencoba: pnpm dev lalu /login; Docker perlu rebuild image.

## Tahap 5 — mesin tersedia untuk uji DEVELOPMENT

Matriks delapan tahap, snapshot plan/target, urutan subkonsep tetap, pemisahan
aktivitas–hasil tes–penguasaan, bantuan terpisah, prediksi awal, event audit,
revision/idempotency dan UI autosave/resume sudah diterapkan. Migrasi 0004 menjaga
konfigurasi/event/prediksi/final tetap immutable. API menolak lompatan tahap,
restart, inferensi keyakinan, verdict evaluator dan klaim video dari client.
Tidak menambah dependency atau mengubah hasil pretest dan keputusan penelitian.

Pemeriksaan 5 Desember 2026: 36 tes unit/markup, 8 integrasi pembelajaran dengan
migrasi database kosong, 13 regresi assessment, lint, TypeScript dan production build lulus. Smoke HTTP
production lulus: provisioning/login/role/session, pretest 15 butir, konfigurasi
learning CLI, halaman ruang belajar, transisi refleksi/penerapan, privasi DTO dan
resume final. Database `flubot_test_stage5_*` pada container khusus
`flubot-stage5-audit`; database pengguna/penelitian tidak disentuh. Container uji dihentikan setelah
verifikasi tanpa menghapus volumenya. git diff --check lulus.

| AC | Capaian dan batas |
| --- | --- |
| AC01 | Delapan tahap/loop target dan prediksi salah lengkap teruji domain; video runtime masih mengunci analisis |
| AC02 | Field wajib dan observasi/rentang/unit/kontrol teruji; kebenaran semantik hanya simulasi evaluator fixture |
| AC03 | Dua klarifikasi per pertanyaan, tiga petunjuk per target/tahap, reanswer dan resume teruji |
| AC04 | Supported/unmastered/unassessable berbeda; gagal belajar tetap dapat posttest terjadwal |
| AC08 | Urutan subkonsep tetap, API menolak lompatan, jadwal POST menghentikan tulisan belajar; release guru UI belum dibuat |
| AC09 | Hasil/prediksi immutable dan target tersimpan; pengecualian kesalahan teknis tidak diaktifkan tanpa rubrik tervalidasi |
| AC10 | Restart/downgrade K01/K02 diblokir, tidak menerima keyakinan chat |

Batas: RESEARCH diblokir. Evaluator dan materi di layar hanya fixture sintetis;
draf pretest asli tidak dipasangkan diam-diam dengan fixture. Penyelidikan runtime
berhenti sebelum analisis sampai bukti video Tahap 6 tersedia. SC fixture dapat
selesai. Semantik/validasi ilmiah, review guru, browser nyata (autosave/keyboard/
mobile), beban 35 siswa, Windows dan image Docker baru belum diuji. K01–K07 tetap
terbuka, M04 sementara, hanya R01/R06 disetujui. Tidak ada deploy/aktivasi penelitian.
Panduan mencoba: [LEARNING.md](LEARNING.md). Berikutnya Tahap 6 dan finalisasi paket
pembelajaran/evaluator; jangan menafsirkan fixture sebagai kesiapan penelitian.

## Loading hanya konten — 5 Desember 2026

Shared layout dashboard sekarang memiliki sidebar/navbar dan SessionControls; page
beranda/tes hanya merender konten. Loading/error berada di dalam dash-content,
menu aktif dan breadcrumb mengikuti URL, kembali ke beranda memakai Next Link.
Shell dipertahankan pada navigasi client-side; hard reload/login baru memuat shell
kembali. Pemeriksaan peran/sesi tetap pada page dan API, tidak hanya layout.

Lint, TypeScript, 25 tes unit/markup, production build dan git diff --check lulus.
Smoke test production HTTP tambahan lulus pada database kosong flubot_test_loading_http:
setiap halaman peran dan tes memiliki tepat satu sidebar/navbar/main; breadcrumb tes,
login, redirect peran, sesi, autosave dan submit tetap berfungsi. Skrip verifikasi
menyimpan assertions ini. Container fixture dihentikan tanpa menghapus data uji.

Uji browser dicoba tetapi CUA melaporkan browser access host unavailable (apps/browsers
kosong). Persistensi DOM saat klik/navigasi, keyboard/mobile dan throttling jaringan
belum dapat diverifikasi langsung; HTTP/markup bukan penggantinya. Image Docker baru
juga belum diuji. Tidak ada perubahan database pengguna.
AC07/AC13 terkait shell/privacy/access tidak diubah aturan domainnya. Tidak ada
migrasi/data/dependency baru. Cara coba: navigasi /siswa ↔ /siswa/tes melalui menu,
termasuk saat jaringan lambat; sidebar/navbar harus tetap terlihat dan interaktif.
Jika memakai Docker, rebuild image untuk memakai perubahan ini. Detail: DASHBOARD.md.

## R01/R06 disetujui dan diimplementasikan — 5 Desember 2026

R01: attempt baru memakai scoring v2; kosong/parsial berkategori LK dengan completeness
UNANSWERED/INCOMPLETE terpisah. Migrasi 0003 memberi semua attempt existing versi v1,
termasuk yang masih OPEN. Hasil final lama tetap identik dan tidak dihitung ulang;
versi scoring dikunci trigger. Delapan kombinasi tier lengkap tidak berubah.

R06: form paralel menyimpan provenance, pasangan slot, nomor sumber dan kelompok
berurutan. Shuffle blok menjaga 8→9; post order berbeda dan tersimpan. UI menunjukkan
nomor sumber/konteks rujukan tanpa kunci/kategori. Draf asli versi 2 tetap non-fixture,
bisa diuji hanya dengan allowOwnerDraft=true pada run/enrollment fixture DEVELOPMENT.
Tidak membuka RESEARCH, signup, release guru atau pengacakan opsi R07.

Pemeriksaan: 25 unit/markup, 13 integrasi assessment, 15 regresi auth/dashboard lulus.
Uji upgrade terpisah membuktikan JSON final lama identik, attempt lama yang terbuka
tetap v1, dan hasil final tetap immutable. Schema/checksum kedua paket draf asli,
TypeScript dan ESLint lulus. Database khusus flubot_test_* pada container
flubot-r01-r06-audit; tidak menyentuh data pengguna/penelitian. Build Next lulus setelah cache verifikasi dipindahkan dan build dijalankan ulang.
Panic awal/ulang terkait izin port lokal Turbopack; tidak mengubah konfigurasi aplikasi.
Production HTTP lulus: CLI provisioning/impor/config, login/izin/sesi, 15 save/navigasi,
submit dan rencana privat. git diff --check lulus. Container fixture dihentikan setelah
pengujian tanpa menghapus volume; database aplikasi pengguna tidak dimigrasikan.

AC05/06/09: scoring versi dan kelengkapan, validasi navigasi/submit, immutability.
AC07/14: dua form, urutan tersimpan, konteks nomor sumber, privasi dan transaksi.
Belum uji browser nyata, beban 35 siswa, Docker image baru, Windows, validasi ahli
atau kesetaraan empiris soal. R02–R05/R07–R12 belum disetujui; K01–K07 terbuka,
M04 sementara, durasi eksplisit tanpa default. Panduan coba: ASSESSMENT.md bagian R01/R06.

## Review revisi resmi pemilik tesis — menunggu persetujuan penerapan

Sumber `CONFIRM_ANSWER.md` dan QnA PDF 32 halaman dibaca. Pengguna menyatakan PDF
sebagai revisi resmi tetapi meminta daftar perubahan untuk disetujui dahulu.
Durasi tetap konfigurasi eksplisit, belum final. Lihat [REVISION_REVIEW.md](REVISION_REVIEW.md)
untuk R01–R12, konflik dan urutan implementasi. Tidak mengubah PRD/scoring/data lama.

Enam PDF dan empat MP4 diterima; checksum/status ada di CONTENT_INVENTORY.json.
Dua paket pre/post DRAFT non-fixture disiapkan privat, masing-masing 15 butir/5 per subkonsep,
kunci mengikuti tabel sumber, pasangan berdasarkan nomor sumber. Kedua paket lolos
schema Zod existing; belum diimpor ke DB/diaktifkan. Dependensi butir 8→9 wajib ditangani
sebelum digunakan. Koreksi: “bahan belum diberikan” pada riwayat di bawah sekarang
berarti validasi/finalisasi belum diberikan, bukan file fisiknya tidak ada.

PDF diperiksa melalui ekstraksi 32 halaman dan rendering halaman kritis; review visual
penuh/transkripsi semua rumus, pemetaan halaman materi, validasi ahli, pemetaan video,
Tabel 3.14 uji mandiri lengkap dan kebijakan konflik belum selesai. Raw materi/video
kini dikecualikan dari build Docker. Tidak menambah dependency, migrasi, deployment,
atau menutup K01–K07/M04. Capaian AC runtime belum bertambah hanya karena bahan diterima.

## Tahap 4 — instrumen/attempt tersedia untuk DEVELOPMENT

Impor versi DRAFT/VALIDATED, 15 butir/5 per subkonsep, konfigurasi durasi/jendela
wajib, attempt dengan order tersimpan, revision/ack autosave, navigasi tiga tier,
submit lengkap, worker deadline, klasifikasi deterministik dan hasil immutable
sudah diimplementasikan. UI `/siswa/tes` dan dashboard menampilkan rencana pascates
melalui DTO aman. Tidak menambah dependency, mengubah keputusan riset, menjalankan
migrasi pada database pengguna, atau deploy. Panduan lengkap: [ASSESSMENT.md](ASSESSMENT.md).

Bukti: 22 tes unit/markup, 11 integrasi assessment, 15 regresi auth/dashboard, 5 regresi fondasi/migrasi database kosong,
production HTTP (impor, konfigurasi, 15 save/navigasi, submit, rencana privat),
TypeScript, lint dan build Next lulus. Uji menggunakan container khusus
`flubot-stage4-audit`, database `flubot_test_stage4_*`, hanya fixture sintetis.
Worker CLI --once diuji tanpa akses browser, termasuk timeout dan transaksi balapan.
Validasi Compose dengan credential sintetis dan git diff --check lulus. Container
uji dihentikan tanpa menghapus volume; server/database pengguna tidak diubah.

AC05 teruji deterministik; AC06 aturan server teruji/UI perlu uji browser;
AC07 order dan privasi payload teruji; AC08 parsial (jadwal POST, bukan completion;
release guru dan urutan kegiatan belum tersedia); AC09 parsial (hasil immutable,
mesin target teknis belum tersedia); AC14 transaksi/resume/dua tab/deadline teruji,
interaksi browser nyata dan beban 35 siswa belum diuji.

Paket instrumen asli, PDF tervalidasi dan durasi disetujui belum diberikan.
RESEARCH tetap diblokir, run DRAFT; K01–K07 terbuka dan M04 sementara. Label VALIDATED
memerlukan referensi bukti, bukan pengesahan otomatis kualitas instrumen. Belum diuji:
keyboard/mobile/browser nyata, image Docker baru dengan worker, Windows, backup/restore,
crash host dan beban 35 siswa. Berikutnya: review instrumen/durasi, uji browser,
lalu tahap mesin kegiatan hanya setelah instruksi pengguna.

Catatan Tahap 0–3 di bawah adalah riwayat; status rencana pascapretest yang sebelumnya
belum tersedia telah digantikan implementasi Tahap 4. Progres belajar tetap menunggu
mesin kegiatan; tidak diturunkan dari sesi login.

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
