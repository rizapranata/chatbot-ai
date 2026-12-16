# Tahap 11 — verifikasi terpadu dan kesiapan nyata

> Pembaruan 16 Desember 2026: JAWABAN_KONFIRMASI telah disahkan pemilik.
> Status keputusan dan perubahan setelah pengujian ini tersedia di
> [RESEARCH_PROTOCOL_STATUS.md](RESEARCH_PROTOCOL_STATUS.md). Ketentuan keputusan
> belum disahkan di laporan historis ini tidak lagi menjadi status aktif.

15 Desember 2026, Asia/Jakarta. **Belum layak aktivasi penelitian.** Tidak ada deploy,
aktivasi RESEARCH, perubahan database pengguna, atau pengesahan bahan ilmiah.

Laporan ini membedakan hasil teknis sintetis dari kelayakan protokol penelitian.
Acuan aktif: AGENTS/PRD.md, DECISIONS.md, DEVELOPMENT_PLAYBOOK.MD, adendum R01/R06,
serta revisi kewenangan impor 12 Desember. Dokumen jawaban tambahan mengandung
perubahan metode yang belum direkonsiliasi; lihat checklist di bawah.

## Keterlacakan dan lingkungan

- Commit awal: `d014f02fb7b96df75bcc37ff132efc613f372df8`; working tree awal bersih.
  Perubahan tahap ini hanya harness verifikasi, bukti dan dokumentasi.
- Image produksi dari sumber aplikasi tersebut: `flubot-stage11-verification`,
  SHA-256 `31e4151b7eeae16ffe724461b8fda2b0b72356f7895796f0aa91f043c95bc012`.
  Harness baru disalin setelah build; tidak mengubah bundle aplikasi.
- Host macOS x86_64, Intel Core i5-7360U 2,30 GHz, RAM 8 GiB. Docker Linux x86_64,
  4 vCPU, 4.105.351.168 byte RAM (~3,82 GiB); tidak ada GPU terverifikasi.
- Node host 22.23.0, pnpm 11.5.0, Next 16.4.6, React 19.3.0, PostgreSQL 16.10/pgvector
  0.8.0; image Docker mengikuti Dockerfile/lockfile. Browser Chromium, desktop dan
  emulasi 360×732; bukan perangkat sekolah, jaringan sekolah, atau browser fisik lain.
- Dua container DB terpisah dari aplikasi pengguna. Tiap suite mendapat DB kosong.
  Browser/beban menggunakan DB tersendiri; bahan/akun/naskah bertanda SYNTHETIC,
  termasuk data `fixture:false` yang hanya menguji cabang DEVELOPMENT non-fixture.
- Ollama 0.40.21 terpisah, volume model existing dipasang read-only. Model tersedia:
  `qwen3:0.6b` (~522 MB), `embeddinggemma:latest` (~621 MB). Digest lengkap ada di
  bukti model. Tidak ada pengunduhan model, persetujuan ahli, atau perubahan model.
- Tidak ada build/inferensi aktual selama pengukuran beban web. Satu worker dialog
  stub; pool aplikasi default 5, statement timeout 3 s, query timeout 4 s.
  Benchmark client dan browser berada pada host yang sama, bukan 35 perangkat.

## Pemeriksaan teknis

| Pemeriksaan | Hasil nyata |
| --- | --- |
| Typecheck | Lulus awal dan setelah koreksi argumen harness |
| Build native | Gagal dua kali: proses CSS Turbopack tidak boleh bind port dalam lingkungan eksekusi; pengulangan izin lebih luas tetap gagal |
| Build produksi Docker | Lulus; image di atas digunakan untuk HTTP/browser/beban |
| Domain/unit/UI | 88/88, 16 file lulus |
| Integrasi fondasi | 5/5 lulus |
| Integrasi fitur | Auth 15, development 18, learning 10, materials 8, dialogue 8, posttest 5, monitoring 5, material-management 11 lulus |
| Assessment | **Belum lulus penuh**: percobaan awal 12/13, worker CLI ETIMEDOUT; DB baru 12/13, query readiness PostgreSQL statement timeout. Tes yang gagal berbeda. Tidak dijumlahkan sebagai satu suite lulus |
| Lint harness | Lulus untuk tiga skrip verifikasi baru |

Bukti: [ringkasan integrasi](evidence/stage11/integration-summary.json). Total putaran
awal termasuk fondasi: **97 lulus, 1 gagal dari 98**. Pengulangan assessment adalah
bukti tambahan, bukan 13 kelulusan kumulatif. Tidak menaikkan timeout agar tes lulus.
Build Docker tidak menghapus kegagalan native atau membuktikan perangkat sasaran siap.

## E2e browser

- PRE: login siswa, 15 butir melalui UI, autosave per tier, navigasi, submit,
  reload → pengumpulan tercatat. Tidak memakai service untuk menyelesaikan PRE ini.
- Learning: simpan/refleksi, catat bukti UNASSESSABLE, chat **stub**, reload →
  bukti/riwayat tetap, tahap REFLECTION, klarifikasi 1/2. Tidak meloloskan tahap.
- POST: guru menetapkan release, siswa menyelesaikan 15 butir pada viewport 360×732,
  submit dan reload → pengumpulan tercatat. Tidak ada overflow horizontal terukur.
- Percobaan radio cepat berhenti pada butir 5 karena check tidak bertahan ketika
  autosave memperbarui UI. Harness dengan ack tiap tier kemudian berhasil. Risiko
  interaksi cepat/jaringan lambat belum ditutup oleh uji ack ini.
- Locator `getByLabel` pasca-reload sempat timeout; pemeriksaan role textbox dan
  snapshot memverifikasi nilai masih tersimpan. Kegagalan harness tidak disembunyikan.
- Belum diuji: seluruh delapan tahap non-fixture, playback video asli, followup asli,
  lintas engine/perangkat fisik, audit aksesibilitas penuh, paket hilang/jaringan sekolah.

Bukti visual: [learning resume](evidence/stage11/learning-resume.png),
[POST mobile](evidence/stage11/posttest-mobile.png). Kelulusan UI terbatas pada langkah
tersebut; tidak berarti seluruh alur penelitian dapat dijalankan.

## Beban web/database dan Ollama

Beban ulang pada run baru selesai **35/35**, 1.925 request dalam **117,411 s**;
0 error tak terduga, 0 timeout HTTP, 0 HTTP 429. Metode web: 35 akun unik,
ramp 0,9 s/peserta, 15 butir; tiap butir dua autosave (parsial dan lengkap), jeda
2 s + 1 s ditambah jitter deterministik 0–1,2 s, navigasi, submit, jeda 3 s,
learning save, chat/poll, dan percobaan media yang memang harus ditolak.
Ini simulasi perilaku **dipercepat**, bukan bukti 90 menit penggunaan kelas.

Percobaan pertama: 35 login dan 35 submit berhasil; 28/35 start learning ditolak
409 setelah melewati cutoff POST sintetis. Hanya 7 peserta mencapai chat/media.
Bukti [load-cutoff.json](evidence/stage11/load-cutoff.json) dipertahankan; jangan
menggunakan hasil parsial tersebut sebagai kelulusan beban lengkap.

Bukti penuh: [load-web-db.json](evidence/stage11/load-web-db.json).
Percentile memakai nearest-rank dari request per operasi (bukan rata-rata per user).

| Operasi | n | p50 ms | p95 ms | HTTP error / timeout |
| --- | ---: | ---: | ---: | --- |
| Login | 35 | 146,8 | 494,3 | 0 / 0 |
| Autosave parsial | 525 | 38,4 | 512,9 | 0 / 0 |
| Autosave lengkap | 525 | 38,3 | 326,7 | 0 / 0 |
| Navigasi | 490 | 35,5 | 216,8 | 0 / 0 |
| Submit PRE | 35 | 27,8 | 192,1 | 0 / 0 |
| Learning start | 35 | 44,6 | 163,3 | 0 / 0 |
| Chat enqueue, stub | 35 | 44,5 | 86,4 | 0 / 0 |
| Poll chat, stub | 35 | 43,4 | 494,3 | 0 / 0 |
| Media guard | 35 | 37,0 | 80,8 | 35 × 409 diharapkan / 0 |

Sampling DB tiap 500 ms: puncak QUEUED=2, RUNNING=1, koneksi aktif DB=6
(termasuk sampler/worker), satu sesi menunggu lock. Ini sampel, bukan batas maksimum
sesungguhnya atau metrik pool-wait aplikasi. Seluruh 35 dialog berakhir DONE;
label audit `OLLAMA_VALIDATED` di sini berasal dari **provider sintetis**, bukan
inferensi/model nyata. Queue wait p50/p95 **328/957 ms**, latency audit end-to-end chat p50/p95
**425/1.202 ms**, termasuk antrean. Ini waktu stub, bukan throughput Ollama.

Media non-fixture belum tersedia. HTTP 409 dari media adalah kelulusan guard,
bukan keberhasilan streaming, decoding, cakupan playback, atau bukti menonton.
Antrean global dialog maksimal 8 termasuk RUNNING, satu inferensi aktif, satu
permintaan aktif per sesi; kapasitas ini berasal dari kode, bukan jaminan throughput.

### Ollama aktual: cold start dan baseline hangat

Probe awal berurutan, timeout dikonfigurasi 30 s/request, tanpa retry tersembunyi:

| Operasi | Sampel | Berhasil | Timeout | p50/p95 berhasil | Semua percobaan |
| --- | ---: | ---: | ---: | --- | --- |
| embeddinggemma, 768 dimensi | 3 | 3 | 0 | 182,6 / 24.270,5 ms | Cold 24.270,5 ms; warm 101,3 dan 182,6 ms |
| qwen3 chat, maksimal 64 token | 3 | 2 | 1 | 1.086,1 / 10.812,3 ms | Timeout cold teramati pada 33.831,8 ms; 1/3 gagal |

Nearest-rank p95 dari 2–3 sampel praktis maksimum; **bukan estimasi tail latency
kelas yang andal**. Timeout teramati dapat melebihi waktu nominal abort karena
penjadwalan proses; tidak dipotong menjadi 30.000 ms pada laporan. Dua chat berhasil
mencatat 29,61 dan 31,34 token/s saat decoding, tidak termasuk load/antrean.
Bukti: [ollama-cold-warm.json](evidence/stage11/ollama-cold-warm.json).

Model aktual (metadata layanan):

- `qwen3:0.6b`: 751.63M, Q4_K_M, digest `7df6b6e09427a769808717c0a93cadc4ae99ed4eb8bf5ca557c90846becea435`.
- `embeddinggemma:latest`: 307.58M, BF16, digest `85462619ee721b466c5927d109d4cb765861907d5417b9109caebc4e614679f1`.

Tidak mengubah konfigurasi model aplikasi dari hasil probe ini.

Baseline hangat terpisah: **35/35 generasi berhasil**, 0 timeout/error, satu request
aktif dan **tanpa antrean client**. Durasi 79,546 s, latency p50/p95 **1.913/4.585 ms**,
throughput **0,440 respons/s**, 15,74 token/s termasuk overhead/wall time, median
kecepatan decoding **29,95 token/s**. Maksimal 64 token per jawaban, tidak ada
respons terpotong karena batas token. Runtime melaporkan `size_vram:0` (CPU),
context chat 4.096; embedding 2.048. Bukti:
[ollama-warm35.json](evidence/stage11/ollama-warm35.json).

Ini **35 permintaan berurutan**, bukan 35 inferensi serentak atau antrean aplikasi.
Antrean internal Ollama tidak diinstrumentasi; raw baseline tidak mengukur waktu
retrieval, prompt katalog yang panjang, validasi sumber, retry/fallback, atau mutu
bahasa/fisika. Jangan menggabungkan p95 raw model dengan p95 web secara aritmetis
untuk mengklaim p95 pipeline. Satu timeout cold tetap merupakan kegagalan walaupun
35 permintaan hangat berhasil. Saturasi antrean dan soak dengan corpus/prompt
penelitian harus diuji setelah konfigurasi final tersedia.

## Restart, sesi, backup dan restore

**Lulus pada data sintetis yang diuji**, setelah beban selesai:

1. SIGKILL container aplikasi tes, start kembali, health pulih dalam **5,03 s**.
   Seluruh **35 cookie sesi** tetap valid tanpa login ulang; revision, jawaban PRE
   final, draft learning, tahap, klarifikasi/petunjuk dan riwayat tidak berubah.
2. Hentikan app/worker tes, hash semua **33 tabel** public/drizzle secara deterministik.
   `pg_dump -Fc --no-owner --no-acl` menghasilkan backup privat **147.036 byte**,
   sekitar **0,454 s**. Backup tidak dimasukkan repository karena berisi sesi/hash akun.
3. Restore dengan `pg_restore --exit-on-error` ke **database baru**, bukan menimpa
   sumber; sekitar **0,785 s**. Jumlah baris dan SHA-256 seluruh 33 tabel sama,
   termasuk auth, attempt/hasil, enrollment, materi/index/binding, audit dan dialog.
4. Salin storage privat ke direktori terpisah; **1 PDF sintetis** identik SHA-256. PDF juga terbaca oleh user runtime aplikasi.
   App dijalankan terhadap DB dan storage hasil restore dengan AUTH_SECRET yang sama.
   Pemeriksaan HTTP 35 sesi/evidence/hasil/dialog kembali lulus.

Bukti: [recovery.json](evidence/stage11/recovery.json),
[hash sebelum](evidence/stage11/backup-before-hashes.json),
[hash sesudah](evidence/stage11/restore-after-hashes.json),
[restart HTTP](evidence/stage11/restart-http.json),
[restore HTTP](evidence/stage11/restore-http.json).

Batas: server/image PostgreSQL yang sama; belum pemulihan lintas mesin, kehilangan
volume/server DB, backup terenkripsi/offsite, PITR, outage saat job aktif, atau RPO/RTO
penelitian. Waktu di atas bukan SLA. Secret harus dikelola terpisah; dump database
saja tidak mencakup secret/model/PDF asli. Tidak mengaktifkan backup otomatis harian.

## Audit penelitian dan kontrol presenter

Tidak ditemukan endpoint presenter/seed/override pada Route Handler yang tersedia.
Catch-all API menolak operasi yang belum diimplementasikan. Bukti lebih kuat dari
pencarian teks: suite fondasi menolak import fixture pada RESEARCH dan database
terisi; suite auth menolak eskalasi/peran dan provisioning RESEARCH; suite learning/
development menolak penggunaan layanan dengan environment RESEARCH dan media
non-fixture. `resolveIdentity` menolak akun fixture di RESEARCH. Constraint
`research_runs_draft_only` melarang status selain DRAFT.

**Mode penelitian belum operasional**, bukan hanya “bersih dari tombol demo”.
Layanan assessment dan learning sekarang memerlukan DEVELOPMENT. Tidak menyalakan
server RESEARCH untuk menguji kontrol. Pengujian negatif menggunakan environment
in-memory pada suite dan database sintetis. UI fixture tetap ada pada DEVELOPMENT
berlabel; evaluator fixture tidak dianggap evaluator ilmiah. Audit ini bukan
penetration test menyeluruh atau bukti semua jalur produksi masa depan aman.

## Pencocokan AC01–AC21

“Terbatas” berarti bukti teknis yang disebut, bukan acceptance penelitian penuh.

| AC | Bukti saat ini | Status/batas |
| --- | --- | --- |
| AC01 | Learning domain/integrasi; prediksi lengkap keliru diterima di mesin fixture | Terbatas; delapan tahap/evaluator non-fixture belum tersedia |
| AC02 | Learning/investigation unit: kelengkapan, tiga nilai unik, satuan/kontrol/rentang | Terbatas; rentang ilmiah belum disahkan |
| AC03 | Dialogue/learning integrasi; browser klarifikasi 1/2 pulih | Terbatas; kualitas naskah/petunjuk nyata belum dinilai ahli |
| AC04 | Posttest integrasi; POST browser tanpa kegiatan tuntas | Terbatas; UNMASTERED/assisted berbeda, mastery aktual belum dapat dinilai |
| AC05 | Assessment domain dan kasus integrasi klasifikasi | Terbatas; R01 v2 LK dengan completeness terpisah, hasil lama immutable; validasi instrumen belum ada |
| AC06 | PRE/POST browser 15 butir, autosave/submit; pengujian timeout | Terbatas; suite assessment masih gagal, K04 belum direkonsiliasi |
| AC07 | Urutan/pasangan/DTO integrasi; PRE tanpa kunci/label kategori | Terbatas; ekuivalensi empiris dan kebijakan acak opsi belum disahkan |
| AC08 | Urutan fixture dan release POST integrasi/browser | Terbatas; tahap lanjut non-fixture diblokir |
| AC09 | Hasil/pin immutable, target pada learning/posttest/development integrasi | Terbatas; bukan pengujian ulang hasil penelitian nyata |
| AC10 | Learning/development menolak restart/jalur tersembunyi | Terbatas; konflik K01/K02 dengan jawaban tambahan belum direkonsiliasi |
| AC11 | Posttest fixture memisahkan followup dari hasil utama | Terbatas; paket alternatif tervalidasi belum ada |
| AC12 | Monitoring integrasi ekspor/sumber/mode/flag dan scope | Terbatas; retensi, penghapusan dan operasional backup belum disahkan |
| AC13 | Auth/monitoring/material-management: role, kelas, guru tanpa mutasi materi/override | Terbatas; kebijakan guru baru dalam jawaban tambahan belum diterapkan |
| AC14 | Replay/conflict/late/deadline integrasi, browser reload; recovery di bawah | Belum penuh: assessment timeout; gangguan jaringan/dua tab browser belum lengkap |
| AC15 | Pengukuran web35, probe Ollama terpisah, restore DB di bawah | **Belum terpenuhi**: bukan soak 90 menit/jaringan sekolah, kualitas ahli belum diuji |
| AC16 | Material/dialogue fail-closed, sumber/pin/kunci dipisahkan | Terbatas; model aktual dan kesetiaan semantik belum disahkan ahli |
| AC17 | Material-management 11 tes; developer/peneliti, gagal/retry/publish/pin | Terbatas; PDF terbit sintetis bukan PDF penelitian tervalidasi |
| AC18 | Investigation unit Pascal, konversi Pa, NaN/duplikat ditolak | Terbatas; M04/rentang/model ilmiah belum disahkan |
| AC19 | Mesin fixture mengarsip reset; browser bukti/refleksi pulih | Terbatas; alat/media non-fixture belum tersedia |
| AC20 | Gate video fixture dan penolakan non-fixture | **Belum terpenuhi end-to-end**: video/bukti menonton aktual tidak diuji |
| AC21 | Guard fixture/RESEARCH; SC refleksi dan POST terjadwal | Terbatas; tidak mengaktifkan penelitian dan belum mengadopsi revisi video/posttest |

## Checklist bahan dan keputusan

Berkas diterima tidak berarti tervalidasi. `CONTENT_INVENTORY.json` mencatat enam
PDF (satu berisi instrumen/kunci) dan empat MP4, `RECEIVED_NOT_VALIDATED`.
Dokumen `JAWABAN_KONFIRMASI.MD` berisi rincian/usulan tambahan, sehingga “belum
tersedia” di bawah berarti belum ada keputusan final/bukti yang konsisten dengan
register aktif, **bukan tidak ada berkas atau gagasan sama sekali**.

- [ ] K01/K02: pengesahan batas ulang/teknis/SC, otoritas guru dan soal pembanding.
  Jawaban tambahan menawarkan aturan; register aktif masih memblokir restart.
- [ ] K03: selaraskan eksperimen-only vs modul kontrol. Jawaban tambahan mengatakan
  tanpa kontrol tetapi bagian hasil/analisisnya masih menyebut kontrol.
- [ ] K04/durasi: putuskan 90 menit/satu pertemuan vs tiga pertemuan dan 45 menit/tes,
  resume/pause/cutoff serta urutan opsi. Durasi harness 1.800 s adalah sintetis,
  tidak mengesahkan durasi penelitian. R01/R06 saja tercatat disetujui dalam review.
- [ ] K05/instrumen: versi final pasangan PRE/POST, review tiga ahli, Aiken V,
  analisis butir/KR-20, uji empiris dan persetujuan pembimbing; rubrik, soal pembanding,
  tiga petunjuk, naskah fallback, prioritas target dan followup tervalidasi.
- [ ] PDF: review ekstraksi/formula/halaman, bukti ahli, checksum/versi serta binding
  run final. QnA berisi kunci; tidak boleh menjadi corpus retrieval siswa.
- [ ] Video/bukti menonton: PRD aktif wajib video setelah pengamatan sebelum analisis;
  jawaban tambahan menawarkan video setelah POST, opsional dan coverage deskriptif.
  Tetapkan kontrak final, pemutar, mapping, threshold/anti-seek dan media gagal.
- [ ] Pascal/M04: pengesahan F1/A1 tetap, variasi A2, rentang/satuan/g dan model;
  angka/rentang pada jawaban tambahan belum merupakan bukti validasi ilmiah.
- [ ] K06: perangkat server/GPU/RAM/model final, jaringan sekolah, latensi/error yang
  diterima, throughput/antrean dan batas kelas; target 35 dalam permintaan ini,
  usulan 40 dalam jawaban tambahan. Spesifikasi client bukan spesifikasi server AI.
- [ ] K07: tetapkan 5 tahun yang diusulkan vs register retensi belum final, tanggal
  awal, hak akses, penghapusan, enkripsi, media salinan terpisah, RPO/RTO dan pemilik
  operasi. Uji restore sintetis tidak mengaktifkan backup harian otomatis.
- [ ] Evaluator/fallback: selaraskan naskah tetap setelah >2 menit dengan usulan
  menunggu AI dan lanjut pertemuan berikutnya setelah >10 menit; jangan auto-pass.
- [ ] Tabel uji mandiri/instrumen observasi lengkap, persetujuan ilmiah, revisi PRD/
  DECISIONS dan versi protokol final sebelum uji penelitian berikutnya.

Tidak ada keputusan penelitian yang diisi dari nilai default atau asumsi penguji.

## Reproduksi dan penyerahan

1. `pnpm typecheck`, `pnpm test`; `pnpm build` atau build Docker dari working tree.
   Pertahankan log kegagalan asli. Jangan menjalankan build/cold model bersamaan
   dengan pengukuran kapasitas atau suite berdeadline pendek.
2. Gunakan DB kosong **berbeda untuk setiap** `vitest.*.config.mts`, APP_MODE=DEVELOPMENT
   dan nama `flubot_test_*`. Suite menolak DB terisi. `pnpm test:integration` hanya
   suite fondasi; jalankan seluruh config auth/assessment/development/learning/
   materials/dialogue/posttest/monitoring/material-management secara eksplisit.
3. Browser/beban: `scripts/verify-10b-handoff.ts` menyiapkan run sintetis pada DB
   `flubot_test_10b6_stage_eleven_load` yang baru, provider
   `scripts/verify-10b-provider.mjs`, HANDOFF_PROVIDER=stub dan kedua model
   `synthetic-10b6`. Ikuti env privat pada STAGE_10B_HANDOFF; gunakan artifact dir
   `/tmp/flubot-10b6-*`, AUTH_SECRET/password sintetis baru, storage privat terpisah.
   **Jendela learning hanya 30 menit setelah setup**; siapkan ulang DB/run baru
   bila habis, jangan mengubah pin/jadwal existing.
4. `node --import tsx scripts/verify-stage11-load.ts --provision`, lalu aplikasi
   produksi/worker pada DB yang sama, kemudian jalankan script tanpa flag.
   Script hanya menerima origin loopback dan database test prefix tertentu;
   35 akun, jitter, timeout dan per-operation metrics tersimpan dalam artifact dir.
   `resume-private.json` berisi cookie sintetis: **jangan commit/publikasikan**.
5. Recovery: `scripts/verify-stage11-recovery.ts` menerima `restart-http`, `before`,
   `restored`, `restore-http`. `before/restored` membandingkan hash tabel; kedua
   mode HTTP memeriksa cookie/evidence/hasil dari artifact load. Restore DB sumber
   ke nama baru berakhiran `_restore` memakai pg_dump/pg_restore, jangan menimpa
   DB asal. Gunakan AUTH_SECRET yang sama dan restore storage privat juga.
6. Ollama: jalankan container tes terpisah dengan model read-only di loopback
   11488. `node scripts/verify-stage11-ollama.mjs` mengukur 35 generasi berurutan,
   concurrency 1, maksimal 64 token, timeout 30 s. Ini baseline raw model tanpa
   retrieval/validasi aplikasi; bukan simulasi antrean 35 permintaan sekaligus.
7. Artefak aman disimpan di `docs/evidence/stage11`. Log, env, dump dan cookie
   sementara berada di `/tmp/flubot-stage11` / `/tmp/flubot-10b6-stage11*`;
   bukan arsip penelitian permanen. Jangan menyalin file privat tersebut ke Git.

Langkah berikut yang diperlukan: selesaikan timeout assessment dan risiko radio
cepat; rekonsiliasi keputusan/metode; implementasikan evaluator/media yang belum
ada berdasarkan bahan disetujui; uji kualitas model dengan ahli; ulangi workload
end-to-end dan soak sesuai protokol final pada hardware/jaringan sekolah, termasuk
cold-start, antrean jenuh, kegagalan jaringan dan recovery lintas mesin. Persetujuan
penelitian/deploy tetap tindakan terpisah, tidak diberikan oleh laporan ini.

Pemeriksaan akhir: typecheck, ESLint ketiga harness dan `git diff --check` lulus.
Status DB hasil restore terverifikasi: DEVELOPMENT, tiga run DRAFT. Container
uji dihentikan/dihapus setelah verifikasi; volume/model aplikasi pengguna tidak
dihapus. Image verifikasi dan bukti/dump sintetis privat dipertahankan.
