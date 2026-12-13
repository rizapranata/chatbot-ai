# Tahap 8 — dialog Sokratik lokal

Pembaruan 10B (13 Desember 2026): jalur non-fixture DEVELOPMENT tersedia dengan
prasyarat dan batas evaluator eksplisit. Lihat [panduan 10B](DEVELOPMENT_NON_FIXTURE.md).
Instruksi fixture di bawah tetap khusus data sintetis; RESEARCH tidak diaktifkan.

Chat tersedia pada `/siswa/belajar` untuk sesi pembelajaran DEVELOPMENT yang sudah
memenuhi prasyarat Tahap 5. Ini tidak membuka sesi dengan pretest asli yang masih
menunggu paket pembelajaran final. UI menampilkan pesan setelah ack antrean dan
status memproses; respons mentah model, penilaian internal, sumber PDF privat dan
rubrik tidak dikirim ke siswa. Chat tidak menggantikan tombol Kirim bukti.

## Jalur Docker saja

Cadangkan database development sebelum menerapkan migrasi 0006, lalu dari root project:

```sh
docker compose --env-file .env.docker up -d --build --wait
```

Compose menjalankan `dialogue-worker` terpisah. Database, volume material dan model
existing dipertahankan. Jangan menjalankan aplikasi native bersamaan. Tidak ada
aktivasi RESEARCH, impor naskah, binding corpus atau model dialog otomatis.

Model embedding Tahap 7 tidak bisa dipakai untuk dialog. Contoh model kecil untuk
uji teknis CPU (bukan penetapan model penelitian):

```sh
docker compose --env-file .env.docker exec -T ollama ollama pull qwen3:0.6b
```

Ambil nama tag lengkap dan digest dari API Ollama melalui container aplikasi:

```sh
docker compose --env-file .env.docker exec -T app node -e 'fetch(process.env.OLLAMA_BASE_URL+"/api/tags").then(r=>r.json()).then(v=>console.log(JSON.stringify(v.models.map(m=>({model:m.name,digest:m.digest})),null,2)))'
```

Metadata model dialog tidak menggunakan dimensions; dimensions hanya untuk indeks
embedding. Jangan mengganti model/digest dalam config yang sudah digunakan.

## Naskah yang diterima server

Implementasi memakai perumusan terkendali: model memilih satu pertanyaan dari katalog
naskah yang direview, bukan menulis variasi materi baru. Ini sengaja konservatif:
JSON valid atau kutipan yang ditemukan bukan bukti entailment klaim yang memadai.
Pengelola memeriksa keterdukungan makna setiap kalimat/pertanyaan dan kutipannya;
server kemudian mengharuskan ID naskah, source IDs dan kutipan persis sesuai katalog
serta retrieval relevan untuk tahap/subkonsep/run. Model tidak dapat menambah kalimat,
contoh, fenomena, petunjuk, soal atau keputusan kelulusan. Penilaian kualitas naskah
oleh ahli tetap diperlukan; pencocokan teks bukan validasi ilmiah otomatis.

Paket ini khusus **pertanyaan klarifikasi Sokratik**, bukan petunjuk bertingkat atau
pembahasan kunci. Naskah harus sesuai pertanyaan kegiatan (`questionId`), subkonsep,
target dan tahap. Petunjuk/penjelasan tetap melalui state machine Tahap 5, dengan
counter tiga petunjuk yang terpisah. Chat yang diterima memakai kuota dua klarifikasi
existing; tidak mereset bantuan, prediksi, penguasaan atau hasil tes.

Developer menyiapkan JSON privat, misalnya `private-materials/dialogue.json`:

```json
{
  "runId": "UUID-RUN",
  "indexId": "UUID-INDEKS-YANG-SUDAH-TERIKAT-KE-RUN",
  "version": "naskah-versi-1",
  "fixture": false,
  "model": "qwen3:0.6b",
  "digest": "DIGEST-64-KARAKTER-DARI-OLLAMA",
  "rubricVersion": "REFERENSI-VERSI-RUBRIK-REVIEW",
  "reviewedBy": "IDENTITAS-PEMERIKSA",
  "expertEvidence": ["REFERENSI-BUKTI-VALIDASI-YANG-SPESIFIK"],
  "claimsAndQuestionsApproved": true,
  "fallbackText": "Sumber belum dapat diproses. Catat bukti yang sudah kamu miliki; jawaban belum dapat dinilai.",
  "units": [
    {
      "id": "klarifikasi-1",
      "questionId": "HYDROSTATIC:shared:REFLECTION:0",
      "stage": "REFLECTION",
      "text": "PERTANYAAN-SOKRATIK-YANG-SUDAH-DIREVIEW",
      "support": [{"sourceId": "UUID-CHUNK", "quote": "KUTIPAN-PERSIS-DARI-CHUNK-PDF-TERVALIDASI"}],
      "fallback": true
    }
  ]
}
```

Contoh hanya struktur, jangan dikirim sebagai bukti validasi nyata. Source ID adalah
**chunkId** hasil pencarian privat Tahap 7, bukan documentId; kutipan harus ada dalam
chunk indeks run dan sesuai tahap/subkonsep. `fallback: true` berarti naskah tersebut
juga disetujui untuk dipakai tetap ketika model gagal. `fallbackText` opsional adalah
naskah operasional tanpa klaim fisika; jangan mengubah teksnya atau menganggapnya
sumber materi. Review harus mencakup seluruh unit dan naskah fallback.

```sh
docker compose --env-file .env.docker exec -T app pnpm dialogue:configure < ./private-materials/dialogue.json
```

Konfigurasi immutable satu per run dan harus cocok fixture/non-fixture dengan corpus.
Untuk eksperimen teknis, gunakan PDF/naskah/run sintetis berlabel pada database tes.
Materi asli tidak boleh diubah menjadi fixture. Run asli tetap menunggu prosedur
pengelolaan/aktivasi penelitian; jangan membuat run atau bukti ahli palsu.
Tanpa config atau corpus yang sesuai, chat tetap memberi pesan keterbatasan.

## Kendali server, kegagalan dan audit

- Retrieval memakai service Tahap 7, versi indeks run, sumber published, scope dan
  tahap server; tidak mengirim riwayat tes/kunci, role, SQL atau tools ke model.
- System prompt tetap, chat dan kutipan diserialisasi sebagai data tak tepercaya.
  `/api/chat` memakai JSON Schema Zod, `stream:false`, `think:false`, tanpa tools.
- Orientasi/prediksi/masalah/penyelidikan tidak mengirim koreksi konsep ke model;
  hanya pesan pencatatan proses. Prediksi lengkap yang keliru tetap mengikuti
  aturan structural Tahap 5. Tidak ada variasi fenomena/soal baru.
- Antrean PostgreSQL maksimum 8, satu pending per sesi, satu worker aktif secara
  global meskipun proses worker diduplikasi; maksimum 8 pengiriman/sesi/menit.
- Deadline 30 detik per percobaan model (termasuk verifikasi digest), retry satu
  kali untuk kegagalan/JSON/validasi. Deadline job 100 detik, lease 110 detik;
  antrean menunggu >120 detik kedaluwarsa. Lease crash tidak mengulang bantuan.
- Gangguan dihitung sejak awal percobaan gagal pertama dan disimpan di DB. Setelah
  >120 detik, naskah tetap terverifikasi dipakai jika sumber/ruang lingkup tersedia;
  bila retrieval gagal, hanya fallback operasional yang disetujui boleh tampil.
  Tanpa naskah tersebut: unavailable. Probe pemulihan model paling lama ditunda
  60 detik saat fallback aktif; keberhasilan menghapus tanda gangguan.
- Pembatalan persisten; worker mengamati status/revisi, membatalkan permintaan model,
  serta memeriksa ulang kepemilikan, sesi, jadwal, revisi dan lease sebelum menyimpan
  respons. Respons terlambat tidak tampil dan tidak memakai kuota. Idempotency key
  tetap pada retry; body berbeda untuk ID sama ditolak. Refresh memuat riwayat DB.
- Evaluasi dialog selalu UNASSESSABLE/needsReview; evaluator semantik/fallback belum
  disetujui. Tidak ada nilai, mastery, keyakinan atau transisi dari output AI. Evaluator
  fixture existing hanya untuk tombol Kirim bukti DEVELOPMENT dan tetap berlabel.
- Audit menyimpan versi model/digest, prompt, naskah/rubrik, indeks, dokumen/halaman,
  source IDs/dukungan, mode, percobaan, latensi/antrean dan status penilaian. Raw output
  gagal tidak dicatat atau dikirim. Audit final immutable; ekspor terintegrasi nanti
  memakai record ini (fitur ekspor Tahap 10 belum ditambahkan).

## Verifikasi

`pnpm test` mencakup validasi naskah/sumber, larangan koreksi prediksi, keluaran rusak,
injection, retry dan respons terlambat. `pnpm test:dialogue` hanya untuk database
pgvector kosong DEVELOPMENT bernama `flubot_test_*`; jangan jalankan pada DB aplikasi.
Status pemeriksaan aktual dicatat di IMPLEMENTATION_STATUS.md. Belum ada jaminan
mutu dialog Bahasa Indonesia, performa 35 siswa, atau kelayakan penelitian.

Referensi teknis: [Ollama chat](https://docs.ollama.com/api/chat),
[structured output](https://docs.ollama.com/capabilities/structured-outputs).
Tidak ada sumber materi fisika tambahan.
