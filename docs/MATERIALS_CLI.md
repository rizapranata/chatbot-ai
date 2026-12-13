# Referensi pemeliharaan materi — CLI developer

Panduan CLI existing dipindahkan dari MATERIALS.md pada Tahap 10A.3.
Ini **bukan prosedur wajib peneliti**. Untuk impor sehari-hari gunakan
[Kelola Materi Peneliti](MATERIALS.md). Operasi CLI dapat mengubah database;
jangan menjalankannya pada materi penelitian existing untuk pengujian.
Fixture hanya untuk pengujian otomatis pada database dan storage terisolasi.
Bagian verifikasi historis di akhir bukan bukti pemeriksaan ulang instalasi saat ini.

## Instalasi Docker — pengelola server

Jalankan aplikasi dan database melalui Docker saja. Instruksi native adalah alternatif,
bukan langkah lanjutan. Semua perintah Docker di bawah dijalankan dari terminal
komputer Anda, di folder project. Ollama sekarang berjalan sebagai service Docker `ollama`. Tidak perlu memasang
Ollama di host. Model embedding diunduh sekali melalui perintah di bawah.

### Dependensi dan menjalankan

- Node 22 dan pnpm tersedia di image aplikasi; tidak perlu diinstal di host. Parser PDF `pdfjs-dist@5.4.624` dipin di pnpm-lock.yaml.
- PostgreSQL 16 + pgvector 0.8.0. Compose kini memakai image pgvector PG16 dengan
  digest tetap. Tidak mengganti major PostgreSQL, tetapi tetap backup database
  development sebelum mengganti image; kompatibilitas volume pengguna belum diuji.
- Ollama berjalan lokal di Docker dengan CPU, tanpa API berbayar atau port publik.
  Volume `ollama_data` menyimpan model agar tidak diunduh ulang setiap startup.

Backup database development, lalu
`docker compose --env-file .env.docker up -d --build --wait`.
Jangan hapus volume database. Volume `material_data` terpisah menyimpan PDF privat.
Rebuild tidak menyalin docs/materi atau private-materials dari host. Compose
menjalankan migrasi melalui service migrate; tidak perlu menjalankan `pnpm dev`,
`npm run dev` atau migrasi native di komputer Anda.

### Siapkan Ollama dan model (sekali pada instalasi awal)

Di `.env.docker`, pastikan baris berikut menggunakan service Docker, bukan host:

```dotenv
OLLAMA_BASE_URL=http://ollama:11434
```

Setelah mengubah environment, jalankan Compose di atas kembali agar container app
memakai nilai baru. Jangan mengubah `.env.local` untuk setup Docker ini.

Unduh model embedding ke volume Docker:

```sh
docker compose --env-file .env.docker exec -T ollama ollama pull embeddinggemma:latest
```

Tunggu sampai berhasil. Unduhan pertama membutuhkan internet; setelah tersimpan,
embedding berjalan lokal. Tidak perlu mengulang pull setiap membuka aplikasi.
Jangan hapus volume `ollama_data`. Login/tes tidak membutuhkan model embedding.

Periksa koneksi **dari aplikasi** dan dapatkan nilai model, digest serta dimensions:

```sh
docker compose --env-file .env.docker exec -T app node scripts/embedding-info.mjs embeddinggemma:latest
```

Perintah ini menampilkan tiga field JSON berdasarkan model nyata, tanpa mengubah
PDF/database. Simpan nilainya untuk `private-materials/index.json` pada langkah 3.
Jika `fetch failed`, periksa `docker compose --env-file .env.docker ps ollama` dan
nilai OLLAMA_BASE_URL. Jika model belum ada, jalankan pull di atas. Jika timeout,
pastikan Docker memiliki memori/CPU cukup dan coba kembali setelah model dimuat.

Model/digest/dimensi disimpan immutable per indeks. Jika model berubah, gunakan versi
indeks baru; jangan mengganti digest indeks lama. `embeddinggemma:latest` adalah tag
unduhan, sedangkan digest hasil probe mengunci versi aktual yang dipakai indeks.
CPU Docker dapat lebih lambat daripada GPU; performa kelas penuh belum diverifikasi.

## Alur developer

Seluruh perintah `pnpm materials ACTION` menerima JSON melalui stdin; hanya database
DEVELOPMENT lokal yang lolos marker dan guard existing. Alur pengguna tersedia melalui dashboard peneliti; CLI ini hanya jalur pemeliharaan developer. Simpan manifest/review di direktori privat, bukan public.

### 1. Impor

Jalankan langkah berikut dari **root project**, yaitu folder yang berisi
`compose.yaml`. Pastikan aplikasi Docker sudah berjalan sesuai bagian sebelumnya.
Gunakan folder **private-materials** untuk semua file pada panduan ini.

**1a. Buat folder di komputer Anda.** Aman dijalankan kembali jika folder sudah ada.

```sh
mkdir -p private-materials
```

**1b. Masukkan PDF asli ke folder tersebut melalui Finder/File Explorer**, lalu
beri nama `materi.pdf`. Perintah mkdir hanya membuat folder, bukan membuat PDF.
Setelah itu, lokasi file di komputer Anda harus seperti ini:

```text
private-materials/
└── materi.pdf
```

**1c. Salin PDF dari komputer ke container.** Nama file tetap `materi.pdf`.

```sh
docker compose --env-file .env.docker cp ./private-materials/materi.pdf app:/app/private-materials/materi.pdf
```

- `./private-materials/materi.pdf`: file asal di root project pada komputer Anda.
- `app:/app/private-materials/materi.pdf`: file tujuan pada service Docker `app`.

Kedua folder tersebut berbeda lokasi dan tidak otomatis tersinkron. Folder di
container disediakan oleh konfigurasi Docker; tidak perlu membuat folder bernama
lain. Jika PDF sumber diganti, salin kembali dan gunakan versi impor baru.

**1d. Buat file `private-materials/import.json` di komputer Anda** menggunakan editor.
Isi dengan contoh berikut, lalu sesuaikan metadata dengan PDF Anda. `path` tetap
`/app/private-materials/materi.pdf` karena CLI membaca PDF di dalam container.
Contoh pemetaan halaman 1 bukan pemetaan otomatis seluruh PDF. **Hanya halaman
yang tercantum dalam pageMap yang masuk indeks**; halaman lainnya tetap tersimpan
untuk review tetapi tidak dapat ditemukan saat pencarian. Petakan halaman materi
sesuai isi/subkonsep, jangan memasukkan sampul sebagai pengganti seluruh modul.

```json
{
  "path": "/app/private-materials/materi.pdf",
  "code": "materi-hidrostatika",
  "version": 1,
  "title": "Judul sumber",
  "fixture": false,
  "purpose": "MATERIAL",
  "importedBy": "kode-developer",
  "pageMap": [{"page": 1, "concept": "HYDROSTATIC", "stages": ["ANALYSIS", "CONCLUSION"]}]
}
```

Struktur folder di komputer Anda sekarang:

```text
private-materials/
├── materi.pdf
└── import.json
```

**1e. Jalankan impor setelah PDF disalin dan JSON selesai dibuat.**

```sh
docker compose --env-file .env.docker exec -T app pnpm materials import < ./private-materials/import.json
```

Tanda `<` membaca JSON dari komputer Anda dan mengirim isinya ke CLI di container;
file JSON tidak perlu disalin ke container. Simpan nilai `id` dari hasil impor untuk
mengisi `documentId` pada langkah berikutnya. Impor belum menerbitkan materi.

Page adalah nomor halaman fisik PDF (mulai 1), bukan nomor cetak buku. Metadata
subkonsep: HYDROSTATIC/PASCAL/ARCHIMEDES. Stage mengikuti kontrak delapan tahap.
Versi/code unik; perubahan sumber memerlukan versi baru, tidak overwrite.
PDF dibatasi 100 MiB/500 halaman. Sumber disalin dengan checksum SHA-256 dan nama
checksum.pdf, mode file 0600. Pemeriksaan header PDF bukan validasi keahlian.
Impor menyimpan metadata, waktu, pelaksana, ekstraksi per halaman, versi parser dan
peringatan. Sukses ekstraksi selalu NEEDS_REVIEW. PDF rusak/terenkripsi/gagal parser
menjadi EXTRACTION_FAILED. Halaman minim teks dianggap EMPTY_OR_SCANNED; glyph rusak
juga diblokir publikasinya. OCR otomatis belum tersedia: koreksi/ekstraksi sumber
memerlukan versi baru yang dapat direview. Rumus tidak dianggap benar oleh parser.

Untuk dokumen berisi kunci gunakan ASSESSMENT_PRIVATE: tidak bisa dipublikasikan
atau diindeks ke corpus siswa. QnA dan paket remediasi campuran tidak boleh diimpor
utuh sebagai MATERIAL. Pemisahan sumber dan review manusia tetap wajib; scanner
teks tidak dapat menjamin tidak adanya kunci. Markdown/video ditolak sebagai input.

### 2. Preview dan review

Buat file `private-materials/preview.json` **di komputer Anda**, lalu isi dan sesuaikan contoh berikut.

```json
{"documentId":"UUID-HASIL-IMPOR"}
```

Setelah file disimpan, jalankan:

```sh
docker compose --env-file .env.docker exec -T app pnpm materials preview < ./private-materials/preview.json
```

CLI menghasilkan HTML privat yang menampilkan teks/warning per halaman, dengan
escaping dan CSP tanpa script. Buka secara lokal, bandingkan SEMUA halaman dengan
PDF asli menggunakan pembaca PDF; preview teks bukan render rumus atau bukti ahli.
Pada Docker, salin preview/PDF dari container hanya ke direktori privat developer
menggunakan perintah berikut (ganti UUID dengan ID dokumen hasil impor;
nama file harus cocok dengan path preview yang ditampilkan CLI):

```sh
docker compose --env-file .env.docker cp app:/app/private-materials/preview-UUID.html ./private-materials/preview-UUID.html
```
Buka `private-materials/preview-UUID.html` yang sudah disalin di komputer Anda.
Tidak ada URL download untuk siswa/guru.

Jika ekstraksi cocok dan sudah ada pengesahan materi, lanjutkan publikasi.

Buat file `private-materials/review.json` **di komputer Anda**, lalu isi dan sesuaikan contoh berikut.

```json
{
  "documentId": "UUID-DOKUMEN",
  "reviewedBy": "kode-reviewer",
  "expertEvidence": ["referensi-bukti-validasi-ahli"],
  "reviewedPages": [1],
  "formulasChecked": true,
  "extractionMatchesSource": true,
  "noAssessmentKeys": true,
  "approvedForStudentMaterial": true
}
```

Setelah file disimpan, jalankan:

```sh
docker compose --env-file .env.docker exec -T app pnpm materials publish < ./private-materials/review.json
```

reviewedPages harus mencakup seluruh halaman PDF, bukan hanya halaman yang dipilih
untuk indexing. Halaman kosong/pindai/glyph rusak atau extraction failed tidak bisa
diloloskan melalui flag. Referensi bukti adalah attestation operator, bukan verifikasi
otomatis bahwa ahli benar-benar menyetujui. Jangan mengisi true sebelum pemeriksaan.
PUBLISHED hanya kelayakan corpus, tidak mengaktifkan RESEARCH atau mengesahkan tesis.
Fixture hanya disetujui sebagai fixture pengujian, tidak boleh dilabeli materi asli.

### 3. Bangun versi indeks

Buat file `private-materials/index.json` **di komputer Anda**, lalu isi dan sesuaikan contoh berikut.

```json
{
  "code": "corpus-fluida",
  "version": 1,
  "documentIds": ["UUID-DOKUMEN"],
  "fixture": false,
  "model": "embeddinggemma:latest",
  "digest": "64-HEKSADESIMAL-DARI-OLLAMA",
  "dimensions": 768
}
```

Setelah file disimpan, jalankan:

```sh
docker compose --env-file .env.docker exec -T app pnpm materials index < ./private-materials/index.json
```

Isi model/digest/dimensions dengan hasil `embedding-info.mjs` di atas.
768 hanya contoh struktur; harus diganti jika keluaran model berbeda. Semua dokumen
harus PUBLISHED, MATERIAL dan mempunyai label fixture yang sama. Chunk tidak
melintasi halaman, maksimum 900 karakter dengan overlap 120, versi chunker tersimpan.
Embedding batch 8, timeout 30 detik, truncate=false. Vektor nol, NaN/tak hingga,
jumlah/dimensi/model/digest salah ditolak. Semua chunk/index disimpan dalam satu
transaksi setelah embedding sukses; gagal tidak meninggalkan indeks setengah jadi.

### 4. Ikat ke ResearchRun

Buat file `private-materials/bind.json` **di komputer Anda**, lalu isi dan sesuaikan contoh berikut.

```json
{"runId":"UUID-RUN","indexId":"UUID-INDEKS"}
```

Setelah file disimpan, jalankan:

```sh
docker compose --env-file .env.docker exec -T app pnpm materials bind < ./private-materials/bind.json
```

Run dan indeks harus sama label fixture/non-fixture. Materi asli (`fixture: false`)
tidak bisa dihubungkan ke run contoh (`is_fixture: true`). Jangan mengubah label
materi asli menjadi fixture hanya agar binding lolos. Jika hanya ada run contoh,
gunakan dokumen sintetis di database tes untuk verifikasi teknis; binding materi
asli menunggu run non-fixture yang disiapkan melalui proses resmi.

Binding immutable: run tidak
beralih diam-diam saat model/indeks versi baru dibuat. Gunakan run baru untuk versi
corpus baru; tidak mengubah sumber peserta existing. Status run tetap DRAFT.

### 5. Cari tanpa generasi

Buat file `private-materials/search.json` **di komputer Anda**, lalu isi dan sesuaikan contoh berikut.

```json
{
  "actorId": "UUID-AKUN-YANG-BERWENANG",
  "runId": "UUID-RUN",
  "query": "pertanyaan pencarian",
  "concept": "HYDROSTATIC",
  "stage": "ANALYSIS"
}
```

Setelah file disimpan, jalankan:

```sh
docker compose --env-file .env.docker exec -T app pnpm materials search < ./private-materials/search.json
```

API POST /api/materials/search menerima field yang sama kecuali actorId; identitas
berasal dari sesi server dan Origin harus cocok. Guru hanya run kelas miliknya,
peneliti mengikuti cakupan global existing. Siswa harus punya sesi belajar miliknya,
subkonsep/tahap harus sama dengan server; pencarian siswa hanya ANALYSIS/CONCLUSION/
REFLECTION/APPLICATION agar tidak mengoreksi prediksi awal. Tidak ada pemilihan
indexId/documentId oleh client. RESEARCH tetap ditolak untuk run DRAFT/fixture.

Hasil: status NO_CORPUS/NO_MATCH/FOUND, sumber documentId/title/version/page/chunkId,
cuplikan teks dan skor cosine. Threshold teknis 0,5, top 5, bukan ukuran kebenaran
ilmiah; perlu evaluasi relevance sebelum penelitian. Pencarian exact pgvector
lebih sederhana dan menjaga filter daripada ANN pada corpus kecil. Belum ada HNSW;
benchmark skala berikutnya menentukan kebutuhan optimisasi. Kegagalan Ollama menghasilkan
503 dan audit RETRIEVAL_FAILED, tidak memakai pengetahuan model atau sumber lain.

Audit menyimpan query privat, actor/run/index, model/digest/dimensi, konteks, ID hasil
beserta skor/waktu. Dokumen, indeks, chunk, binding dan audit memiliki proteksi DB.
Tidak ada tools/mutasi DB untuk AI. Query/hasil tidak ditulis ke console aplikasi.

## Alternatif native — lewati jika menggunakan Docker

Bagian ini hanya untuk developer yang sengaja menjalankan aplikasi tanpa Docker.
Instal Node/pnpm, PostgreSQL dan pgvector lokal, atur `.env.local`, kemudian jalankan
`pnpm install --frozen-lockfile`, `pnpm db:migrate`, dan `pnpm dev`.
Untuk CLI, gunakan `pnpm materials ACTION < ./private-materials/FILE.json` dan ubah
`path` impor ke path PDF lokal. Jangan menjalankan kedua jalur pada instalasi yang sama.

## Batas dan verifikasi

Perintah tes berikut khusus developer, bukan langkah menjalankan aplikasi lewat Docker.


AC16: hanya corpus published dari versi run yang diizinkan; no corpus/failure tidak
menghasilkan jawaban. AC17: sumber privat, halaman/provenance tersimpan, kunci dan
akses lintas kelas ditolak. Tes memakai PDF sintetis dan **embedding palsu khusus tes**,
bukan provider runtime. Adapter Ollama diuji kontraknya dengan respons mock. Verifikasi 7 Desember 2026
juga memakai Ollama Docker nyata dan PDF sintetis pada database tes terpisah: indeks,
binding dan pencarian FOUND, filter akses serta audit lulus. Model aktual
embeddinggemma:latest, dimensi 768; digest tersimpan dalam manifest indeks.
Model juga tetap tersedia setelah restart Ollama; startup Compose dan probe
embedding setelah restart lulus tanpa unduhan ulang. Ini bukan penilaian mutu
pencarian terhadap materi penelitian.

Uji: `pnpm test`, `pnpm test:materials` pada database pgvector DEVELOPMENT kosong
bernama flubot_test_*, lint, TypeScript dan build. Jangan menjalankan integrasi ke DB
aplikasi. Belum diuji relevance PDF penelitian, kualitas OCR/rumus,
40 pengguna, akses mobile/browser, Windows, dan upgrade volume Docker pengguna.
Catatan historis Tahap 7: raw PDF pemilik dan status CONTENT_INVENTORY.json tidak diubah.
Pada instalasi yang diperiksa, modul asli hanya memetakan halaman sampul dan run
yang tersedia masih fixture; indeks/binding modul asli belum dijalankan. Nilai
model pada index.json yang sudah terisi tidak berarti pemetaan materi sudah benar.

Referensi teknis: [Ollama embed](https://docs.ollama.com/api/embed),
[pgvector](https://github.com/pgvector/pgvector). Bukan sumber materi fisika.


## Verifikasi otomatis Tahap 10A.3

Jalankan `pnpm typecheck`, `pnpm lint`, `pnpm test`, dan build produksi.
Jika lingkungan melarang port internal Turbopack, catat kegagalan default dan
verifikasi secara terpisah dengan `pnpm build --webpack`.

Suite database memerlukan PostgreSQL/pgvector baru yang tidak dipakai aplikasi:
set `APP_MODE=DEVELOPMENT` dan `DATABASE_URL` secara eksplisit ke database lokal
kosong bernama `flubot_test_*`. Gunakan database kosong **berbeda untuk setiap**
`pnpm test:material-management`, `pnpm test:materials`, dan
`pnpm exec tsx scripts/verify-material-management-http.ts`.
Jangan menunjuk `.env.local` aplikasi atau memakai ulang database hasil suite lain.

Skrip HTTP membutuhkan build produksi dan port loopback 3112 yang bebas.
Skrip memverifikasi database kosong sebelum migrasi/fixture, membuat storage
sementara dan kredensial acak, serta memulai aplikasi produksi dan server protokol
embedding sintetis pada port lokal sementara. Worker nyata dijalankan sebagai
proses terpisah; satu worker dihentikan paksa saat embedding untuk menguji recovery.
Server dan storage sementara dibersihkan setelah tes; database uji tetap berisi
bukti sintetis. Hentikan container uji setelah pemeriksaan. Tidak ada model palsu
dalam runtime aplikasi; stub embedding hanya hidup dalam skrip tes ini.

PDF dan bukti persetujuan sintetis hanya untuk pengujian otomatis. Flag non-fixture
pada dokumen/run sintetis diperlukan untuk menguji jalur asli di database terisolasi;
bukan perubahan label materi penelitian. Pemeriksaan ini bukan klik browser,
validasi ilmiah, uji kualitas model Ollama aktual, atau kesiapan pembelajaran 10B.
