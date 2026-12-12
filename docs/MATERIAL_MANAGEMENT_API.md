# Tahap 10A.1 — Backend Kelola Materi Peneliti

Keputusan pengguna, 12 Desember 2026: kewenangan impor PDF diperluas dari
**developer-only** menjadi **developer atau RESEARCHER terautentikasi**.
Ini memperbarui M03/AC17 terkait impor. Guru dan siswa tetap tidak dapat upload,
review, publish, membuat indeks, mengaitkan sumber, atau membaca PDF privat.
Tidak ada role ADMIN baru. Validasi ahli dan versi sumber tetap wajib.

Backend tersedia di `/api/research/materials`. Antarmuka dashboard merupakan
Tahap 10A.2; dokumen ini kontrak backend, bukan pengganti UI yang belum dibuat.
RESEARCH tidak diaktifkan. Authoring memakai database DEVELOPMENT yang sudah
lolos pemeriksaan lingkungan dan migrasi. Materi unggahan selalu non-fixture;
tidak ada parameter API untuk mengubahnya menjadi fixture.

## Operasi dan akses

Gunakan sesi login RESEARCHER. Semua operasi mutasi harus membawa `Origin`
yang sama dengan origin `AUTH_BASE_URL`. Server tidak menerima role dari body.
Semua respons menggunakan `Cache-Control: no-store`; error internal tidak
menampilkan stack, path storage, kredensial atau detail SQL.

| Metode dan query | Isi/hasil |
|---|---|
| POST `?resource=upload` | Body biner PDF; metadata dan idempotency melalui header; balasan 202 berisi `draftId` dan `jobId` |
| GET `?resource=drafts` | Daftar draf, status dan revision |
| GET `?resource=drafts&id=<uuid>&page=1` | Satu halaman hasil ekstraksi, jumlah halaman, pemetaan dan review |
| PATCH `?resource=drafts` | Simpan pemetaan/review dengan `id` dan `revision` |
| POST `?resource=jobs` | Enqueue publish/index/bind atau retry pekerjaan gagal |
| GET `?resource=jobs&id=<uuid>` | Status, attempts, waktu, hasil, error code/pesan aman |
| GET `?resource=documents` | Daftar materi existing; tidak mengubah atau mengimpor ulang |
| GET `?resource=documents&id=<uuid>&page=1` | Metadata dan pratinjau halaman materi |
| GET `?resource=pdf&id=<uuid>` | PDF privat khusus peneliti; tambahkan `draft=true` untuk ID draf |
| GET `?resource=indexes` | Indeks immutable existing |
| GET `?resource=runs` | Pelaksanaan, kelas terkait, status fixture dan indeks terikat |
| GET `?resource=models` | Model lokal Ollama dan digest; bukan daftar layanan eksternal |

Daftar dibatasi 100 record; gunakan `offset=100`, dan seterusnya. ID dan nomor
halaman diperiksa server. Preview dan PDF `ASSESSMENT_PRIVATE` ditolak/disembunyikan;
metadata dokumen masih terlihat tanpa teks/kunci. Tujuan tersebut tidak bisa
publish sebagai materi atau masuk corpus retrieval.

### Upload

Header:

- `Content-Type: application/pdf`
- `Idempotency-Key: <UUID stabil untuk satu tindakan upload>`
- `X-Material-Metadata`: JSON `{ "code": "modul-fluida", "version": 3,
  "title": "Modul Fluida Statis", "purpose": "MATERIAL" }`

Tujuan alternatif adalah `ASSESSMENT_PRIVATE`; tidak menerima `path`, `fixture`
atau `importedBy` dari pengguna. Batas PDF 100 MiB, header `%PDF-`, ekstraksi
maksimal 500 halaman dan batas teks per halaman mengikuti pipeline existing.
Upload dibaca bertahap ke file privat sementara; batas juga berlaku tanpa
Content-Length. File sementara dibersihkan pada kegagalan normal. Proses yang
mati mendadak dapat meninggalkan file `upload-*.tmp`; file tersebut tidak pernah
dipakai sebagai sumber aktif. Storage final berbasis checksum, tidak memakai
nama file pengguna, berada di luar `public`, dan menggunakan volume persisten.

Upload belum berarti validasi/publikasi. Draf mulai sebagai EXTRACTING; worker
mengubahnya menjadi DRAFT atau EXTRACTION_FAILED. Warning halaman kosong/pindai
atau glyph rusak tetap terlihat dan memblokir publikasi. OCR otomatis tidak
termasuk tahap ini. Retry input PDF yang memang rusak tidak memperbaiki isinya;
unggah PDF perbaikan sebagai versi baru.

### Pemetaan dan review

PATCH membawa `id`, `revision`, dan salah satu/keduanya:

- `pageMap`: array `{page, concept, stages}` sesuai enum existing, halaman unik,
  benar-benar ada, minimal satu pemetaan. Tidak ada pemetaan ilmiah otomatis.
- `review`: `expertEvidence` (referensi bukti validasi), `reviewedPages`,
  `formulasChecked: true`, `extractionMatchesSource: true`,
  `noAssessmentKeys: true`, `approvedForStudentMaterial: true`.

Draf dapat disimpan sebelum siap publish. Mengubah pemetaan membatalkan review
lama kecuali review baru disertakan. Reviewer diambil dari sesi server.
Publish mensyaratkan pemeriksaan seluruh halaman sumber, bukan hanya halaman
terpilih. Revision mencegah tab kedua menimpa perubahan. Review tidak otomatis
mengklaim ahli telah menyetujui; peneliti mencatat bukti yang sudah ada.

### Pekerjaan

POST JSON untuk `resource=jobs`:

```json
{"action":"publish","commandId":"<uuid>","draftId":"<uuid>","revision":1}
```

```json
{"action":"index","commandId":"<uuid>","documentIds":["<uuid>"],"model":"<nama-model-Ollama>","runId":"<uuid-opsional>"}
```

```json
{"action":"bind","commandId":"<uuid>","indexId":"<uuid>","runId":"<uuid>"}
```

```json
{"action":"retry","jobId":"<uuid>"}
```

Publish membekukan draf; setelah terbit koreksi memakai versi baru. Index hanya
menerima MATERIAL non-fixture yang sudah PUBLISHED. Server menemukan digest dan
dimensi model, lalu menyimpannya pada pekerjaan; retry memakai spesifikasi yang
sama. Model/digest berubah atau embedding salah dimensi menyebabkan kegagalan,
bukan perpindahan model diam-diam. Code indeks dibuat server berdasarkan job ID.
`runId` boleh tidak disertakan untuk menyiapkan indeks sebelum run tersedia.

Kombinasi index+run membangun indeks secara atomik terlebih dahulu, lalu mengikat
run. Kegagalan embedding tidak meninggalkan indeks parsial. Jika pengaitan gagal
setelah indeks selesai, indeks tetap tersedia tetapi belum menjadi sumber run;
retry menggunakan indeks selesai itu. `FIXTURE_MISMATCH` menjelaskan run fixture,
`RUN_ALREADY_BOUND` menjelaskan run yang sudah memiliki sumber tetap. Tidak ada
operasi mengganti indeks run existing, termasuk ketika proses gagal.

State job: QUEUED → RUNNING → SUCCEEDED/FAILED. Hanya job FAILED diantrekan ulang;
retry pada status lain tidak menggandakan pekerjaan. Pemohon menggunakan kembali
command ID yang sama untuk retry request/double click; payload berbeda dengan
command ID sama ditolak. Retry pekerjaan dilakukan pemohon peneliti yang sama.
Kode kegagalan beserta pesan aman disimpan agar dapat ditampilkan kembali.

## Worker, persistensi, dan pemulihan

Migrasi 0009 menambahkan `material_drafts` dan `material_jobs`. Tidak mengubah
dokumen/index/binding existing. Jalankan migrasi sesuai prosedur proyek sebelum
versi aplikasi baru; readiness memeriksa kedua tabel.

Compose menyediakan service `materials-worker`, menggunakan image, database,
Ollama, dan volume `material_data` yang sama dengan aplikasi. Tidak ada layanan
berbayar/dependency baru. CLI worker: `pnpm materials:worker`; opsi `--once`
memproses paling banyak satu pekerjaan untuk pemeriksaan operasional.

Worker memperoleh advisory lock per koneksi sehingga hanya satu pekerjaan
material diproses sekaligus. Semua SQL pipeline memakai koneksi pemilik lock;
kehilangan koneksi menghentikan kemungkinan commit dari worker lama. Lock lepas
ketika proses mati. Worker berikutnya mengambil RUNNING sebelum QUEUED, lalu
merekonsiliasi dokumen/index/binding immutable yang mungkin sudah tersimpan sebelum
ack. Akun pemohon harus masih aktif dan RESEARCHER ketika pekerjaan dijalankan.

State di database dan PDF di volume harus dipertahankan bersama. Tidak ada antrean
in-memory sebagai sumber kebenaran. Status RUNNING bukan persentase penyelesaian;
UI harus memakai status aktual. Kegagalan dipersistenkan, tidak diulang tanpa batas.

## Verifikasi dan batas tahap

`pnpm test:material-management` memakai PostgreSQL pgvector kosong bernama
`flubot_test_*` dan folder storage sementara; tidak menunjuk database aplikasi.
Pengujian mencakup izin, CSRF, upload bounded, idempotency, revision, review,
privasi instrumen, kegagalan embedding, sumber non-fixture, binding immutable,
retrieval, worker bersamaan dan simulasi restart pada batas commit/ack.

Tahap ini tidak membuat UI, mengubah sumber pengguna, melakukan deploy,
mengaktifkan RESEARCH, atau menyelesaikan ketergantungan fixture pembelajaran.
Pengujian Ollama/hardware aktual dan browser dilakukan pada tahap berikutnya.
