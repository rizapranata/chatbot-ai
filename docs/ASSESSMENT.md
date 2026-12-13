# Instrumen dan tes — Tahap 4

Pembaruan 10B (13 Desember 2026): jalur non-fixture DEVELOPMENT tersedia dengan
prasyarat dan batas evaluator eksplisit. Lihat [panduan 10B](DEVELOPMENT_NON_FIXTURE.md).
Instruksi fixture di bawah tetap khusus data sintetis; RESEARCH tidak diaktifkan.

Modul tersedia untuk DEVELOPMENT dengan fixture sintetis atau instrumen draf pemilik melalui opt-in eksplisit pada run/enrollment fixture. Tidak ada instrumen tesis
atau durasi penelitian yang diasumsikan. Semua run tetap DRAFT; RESEARCH ditolak.
PDF materi tervalidasi tetap disimpan sebagai PDF sumber. PRD Markdown adalah
spesifikasi perangkat lunak, bukan pengganti instrumen soal dan bukti validasinya.

## Menjalankan dengan Docker

Dari root repository, rebuild dan jalankan migrasi/worker baru:

```sh
docker compose --env-file .env.docker up -d --build --wait
```

Migrasi `0002` membuat versi instrumen, konfigurasi tes dan attempt. Service
`assessment-worker` memeriksa deadline setiap 2 detik, terpisah dari browser.
Lihat `docker compose --env-file .env.docker logs --tail=50 assessment-worker`.
Jangan menghapus volume untuk memperbarui aplikasi. Langkah ini untuk database
DEVELOPMENT yang sudah dikonfigurasi; bukan prosedur migrasi data penelitian.

Akun/enrollment fixture mengikuti AUTH.md. Tidak ada akun, soal atau jadwal yang
otomatis dibuat saat startup. Impor paket sintetis bawaan (bukan soal fisika):

```sh
docker compose --env-file .env.docker exec -T app node --import tsx scripts/assessment-fixture.ts | docker compose --env-file .env.docker exec -T app pnpm assessment:import
```

Salin `instrumentId` hasil impor. Buat file lokal `private-instruments/pre-config.json`
(direktori ini diabaikan Git dan Docker). Isi template berikut dengan ID dan jadwal
Anda; placeholder sengaja bukan nilai default dan harus diganti:

```json
{
  "runId": "00000000-0000-4000-8000-000000000004",
  "phase": "PRE",
  "instrumentId": "GANTI-DENGAN-UUID-HASIL-IMPOR",
  "durationSeconds": "GANTI-DENGAN-BILANGAN-BULAT-DETIK",
  "opensAt": "GANTI-DENGAN-ISO-8601-BESERTA-OFFSET",
  "closesAt": "GANTI-DENGAN-ISO-8601-BESERTA-OFFSET"
}
```

`runId` di atas khusus run fixture bawaan `db:fixtures`. Untuk run fixture lain,
gunakan ID run enrollment akun tersebut. `durationSeconds` harus angka JSON tanpa
petik, positif, maksimum teknis 86400 detik; batas ini bukan durasi penelitian.
Untuk uji timeout sintetis, operator dapat memilih 120 detik. Tanggal harus memuat
zona, misalnya format `2026-12-04T08:00:00+07:00`, dengan rentang yang masih berlaku
pada saat mencoba. Deadline adalah nilai terkecil dari waktu mulai + durasi dan
akhir jendela. Durasi pretest/posttest dikonfigurasi terpisah, tidak ada default 90 menit.

```sh
docker compose --env-file .env.docker exec -T app pnpm assessment:configure < private-instruments/pre-config.json
```

Login siswa lalu buka `/siswa/tes`. Pilih jawaban, alasan dan keyakinan; tunggu
konfirmasi tersimpan sebelum pindah butir. Coba dua tab untuk melihat penolakan
revision usang. Tutup browser hingga deadline lalu masuk kembali: hasil sudah final,
butir kosong/parsial pada v2 berkategori LK dengan status kelengkapan terpisah. Setelah pengumpulan, siswa melihat
rencana kegiatan tanpa kategori atau kunci. Mesin pembelajaran fixture tersedia menurut LEARNING.md; kegiatan penelitian
tetap menunggu paket target/rubrik dan evaluator tervalidasi.

POST memerlukan konfigurasi terpisah `phase: POST`, pretest final, dan jendela release
terbuka; tidak memakai completion belajar sebagai gate. Form paralel harus memakai
ID slot butir dan pemetaan subkonsep yang sama, walaupun teksnya berbeda. Urutan
posttest diacak dan dipastikan berbeda dari pretest; kedua urutan tersimpan.
UI release guru belum dibuat; CLI ini hanya konfigurasi jadwal fixture oleh developer.
Konfigurasi satu run/fase immutable: perubahan jadwal memerlukan run fixture baru,
bukan mengubah attempt atau hasil lama. Tidak tersedia CRUD konfigurasi publik.

Untuk native: `pnpm db:migrate`, impor/konfigurasi dengan perintah pnpm yang sama,
`pnpm dev`, dan **terminal kedua** `pnpm assessment:worker`. Scheduler eksternal
boleh memanggil `pnpm assessment:worker --once`. Jangan menjalankan hanya timer UI.
Jika worker berhenti, deadline tetap absolut; akses berikutnya menutup attempt
sebelum mengembalikan data. Worker memproses maksimal 100 attempt per batch dengan
SKIP LOCKED; beberapa worker tidak menggandakan finalisasi. Latensi batch bukan
perpanjangan waktu menjawab.

## Kontrak impor instrumen

CLI `pnpm assessment:import < private-instruments/instrument.json` menerima JSON
maksimum 512 KB. Schema sumber: `src/server/assessment/instrument.ts`. Properti:

- `code`, `version` integer positif, `status` DRAFT atau VALIDATED, `fixture`, `title`.
- `items`: tepat 15, ID unik, masing-masing 5 untuk HYDROSTATIC, PASCAL, ARCHIMEDES.
- Setiap item: `id`, `concept`, `prompt`, `answers` dan `reasons` berupa 2–8 opsi
  `{id,text}`, serta `key: {answer,reason}` yang merujuk ID opsi yang ada.
- VALIDATED mensyaratkan `fixture:false` dan `validation` berisi `expertReviews`
  (3 referensi), `aikenVReport`, `itemAnalysisReport`, `kr20Report`,
  `empiricalSampleSize` minimal 30, dan `supervisorApproval`.

Referensi bukti bukan verifikasi otomatis isi laporan. Pengelola tetap harus
meninjau bukti sebenarnya. Import VALIDATED dapat menyimpan paket untuk peninjauan
di database DEVELOPMENT, tetapi paket VALIDATED non-fixture belum dapat dijalankan. Draf non-fixture dengan metadata form dapat diuji melalui allowOwnerDraft pada run fixture DEVELOPMENT.
Tidak memakai bank soal HTML sebagai instrumen. Kunci hanya berada di penyimpanan
server; jangan letakkan paket soal privat di `public/assets` atau commit ke repository.
Impor identik code/version/checksum idempotent; isi berbeda memerlukan versi baru.
Versi dan konfigurasi tidak boleh diubah/dihapus melalui SQL biasa (trigger DB).

## Konsistensi dan privasi

Satu attempt per enrollment/fase. Transaksi mengunci enrollment saat start dan attempt
saat baca/tulis/finalisasi; revision naik untuk setiap perubahan. Respons 15 butir
tersimpan sebagai snapshot JSONB di attempt agar jawaban, posisi, revision dan hasil
berubah atomik. Bukan array statistik palsu. Tidak ada tabel respons tambahan yang
harus disinkronkan untuk jumlah butir tetap ini.

Autosave menerima tier parsial tetapi navigasi keluar butir aktif mensyaratkan tiga
tier lengkap. Submit manual mensyaratkan semua 15 lengkap. UI mengirim autosave
setelah 350 ms dan menampilkan ack server; koneksi gagal atau konflik dua tab menahan
penyimpanan sampai pengguna memuat ulang status server. Jawaban tanpa ack tidak
boleh dianggap tersimpan. Setelah deadline, payload terlambat tidak diterapkan.
Submit ulang mengembalikan hasil final yang sama. Trigger melarang perubahan hasil
final, identitas attempt, deadline dan order, termasuk lewat SQL langsung.

Klasifikasi delapan kombinasi tier, FP/FN/murni/lucky guess dan agregasi mengikuti PRD.
Versi v2 (R01): kosong/parsial berkategori LK, dengan completeness UNANSWERED/INCOMPLETE terpisah; tier lengkap COMPLETE. MSC menang, lalu LK, lalu SC. Versi v1 mempertahankan UNANSWERED/agregat INCOMPLETE untuk attempt lama. Hasil asli semua butir
disimpan tanpa ditimpa prioritas kegiatan. DTO siswa memakai projection eksplisit;
setelah final, items/responses kosong dan hanya rencana kegiatan yang dikirim.

## Pemeriksaan dan batas

`pnpm test`, `pnpm test:assessment`, `pnpm test:auth`, `pnpm test:integration`,
`pnpm test:auth:http`, lint, typecheck dan build. Suite integrasi membutuhkan database
DEVELOPMENT **kosong**, nama diawali `flubot_test`, berbeda untuk setiap suite/run.
Jangan menggunakan database akun pengguna. HTTP smoke memakai build FLUBOT_VERIFY=1.

Diuji: semua kombinasi tier, input impor, transaksi dua tab/start ganda,
submit/autosave/timeout bersamaan, worker CLI tanpa browser, immutable SQL,
akses siswa lain/peran lain, deadline server, posttest window/order, dan DTO privat.
Belum diuji: interaksi browser nyata/keyboard/mobile, beban 35 siswa, pemulihan crash
host, backup/restore, Windows dan build image Docker baru dengan worker. Kelayakan
instrumen, durasi penelitian, K01–K07 tetap terbuka; M04 sementara. AC08 belum penuh:
release guru dan urutan kegiatan subkonsep menunggu tahap terkait. AC09 baru mencakup
hasil immutable; pemilihan target teknis/inquiry belum diimplementasikan.

## Riwayat penerimaan bahan sebelum persetujuan R01/R06

Dua paket draf asli pemilik tesis telah ditranskripsikan ke
`private-instruments/qna-2026-12-05/`, di luar Git/Docker, beserta provenance.
Belum diimpor/diaktifkan: butir 8→9 memerlukan pengacakan berkelompok dan rujukan
nomor sumber yang benar, serta aturan kosong/durasi/protokol memerlukan persetujuan
revisi. Lihat REVISION_REVIEW.md. Jangan mengganti fixture=false menjadi true untuk
melewati guard. File PDF/video telah diterima tetapi belum tervalidasi.

## R01/R06 disetujui dan diterapkan — 5 Desember 2026

Migrasi `0003` menambahkan scoring_version immutable. Semua attempt yang sudah ada,
baik OPEN maupun final, tetap v1. Default attempt baru v2; hasil lama tidak dihitung
ulang. Hasil v2 menyimpan scoringVersion dan completeness per butir di server saja.
Jawaban parsial tetap tidak memenuhi syarat submit manual/navigasi.

Instrumen asli ada di `private-instruments/qna-2026-12-05/pre.json` dan `post.json`,
versi 2, DRAFT, fixture=false. Versi 2 menambahkan provenance form dan dependensi
8→9; bukan bukti validasi. Metadata `form` memuat pairId, phase, sourceDocument,
sourceChecksum, sourcePages, consecutiveGroups. Item memiliki sourceNumber dan
referencesItemId bila bergantung pada soal lain. Metadata/kunci tidak dikirim ke
siswa. DTO hanya menambah sourceNumber dan reference `{sourceNumber,prompt}`.
Nomor sumber berbeda dari posisi navigator; opsi tetap urutan sumber (R07 ditunda).

Dua form harus memiliki pairId sama, fase PRE/POST benar, slot/subkonsep/nomor sumber
sama dan prompt berbeda. Shuffle bekerja pada blok; 8→9 tidak dipisah atau dibalik.
Posttest tetap berbeda order dan urutan tersimpan tidak berubah saat reload.

### Mencoba draf asli pada Docker DEVELOPMENT

1. Rebuild/migrasikan seperti biasa:

```sh
docker compose --env-file .env.docker up -d --build --wait
```

2. Gunakan akun/enrollment fixture sesuai AUTH.md. Impor file privat via stdin dari host:

```sh
docker compose --env-file .env.docker exec -T app pnpm assessment:import < private-instruments/qna-2026-12-05/pre.json
docker compose --env-file .env.docker exec -T app pnpm assessment:import < private-instruments/qna-2026-12-05/post.json
```

3. Buat konfigurasi PRE dan POST menggunakan template di atas. Gunakan instrumentId
masing-masing hasil impor, `allowOwnerDraft: true`, serta durasi dan jendela eksplisit.
Run harus fixture; enrollment siswa juga fixture. Jangan mengubah flag instrumen
menjadi fixture=true. Tanpa opt-in, konfigurasi draf asli ditolak.

```sh
docker compose --env-file .env.docker exec -T app pnpm assessment:configure < private-instruments/pre-config.json
docker compose --env-file .env.docker exec -T app pnpm assessment:configure < private-instruments/post-config.json
```

Konfigurasi existing immutable: bila run/fase sudah memiliki konfigurasi, gunakan
run fixture baru; jangan overwrite konfigurasi atau hapus hasil. Belum ada UI/CLI
pembuatan run umum. File privat tidak ikut Git/image Docker; simpan salinan untuk PC lain.

4. Buka `/siswa/tes`. Label jelas UJI DEVELOPMENT / DRAF PEMILIK / BELUM TERVALIDASI.
Cek nomor sumber dan konteks ketika nomor sumber 9 tampil. Jawaban/kategori tetap privat.
Worker dan deadline berfungsi seperti fixture; RESEARCH tetap ditolak.

Verifikasi upgrade tersendiri: arahkan environment hanya ke database kosong bernama
`flubot_test_*`, lalu `node --import tsx scripts/verify-assessment-upgrade.ts`.
Skrip ini membangun schema lama berisi hasil sintetis, menerapkan 0003 dan memastikan
JSON hasil final identik serta attempt lama masih dinilai v1. Jangan memakai DB pengguna.

### Pembaruan Tahap 9

POST yang baru dimulai sekarang memerlukan release kelas dari dashboard guru atau
peneliti, selain konfigurasi CLI. Penyelesaian pembelajaran/video tidak menjadi gate.
Setelah final, hasil dan tindak lanjut tersedia; paket yang belum ada menampilkan
menunggu konten. Ikuti [POSTTEST.md](POSTTEST.md) untuk urutan Docker dan izin jadwal.
