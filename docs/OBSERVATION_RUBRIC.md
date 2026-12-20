# Pemeriksaan rubrik pengamatan

18 Desember 2026. Sumber yang diterima: `docs/materi/RUBRIK_PENILAIAN.md`.
SHA-256 sumber: `cadbc0d28488f6fbf6facc29a5d947f9c43a0a330a874fd402db5adf7ad506c8`.

Dokumen ini melengkapi pemeriksaan **data pengamatan**, bukan pengganti rubrik
jawaban bebas tahap rumusan masalah, analisis, kesimpulan, dan penerapan dalam
`docs/PAKET_KONTEN_REMEDIASI.md`. Berkas sumber tidak diubah.

## Hasil analisis

- A1–A4 wajib; catatan arah tekanan A5 opsional.
- B1 wajib minimal tiga A2 berbeda, F1/A1 tetap wajib tercatat. Baris keempat
  opsional tetapi tetap diperiksa. B2 tidak menentukan ketuntasan penyelidikan.
- C1–C4 membedakan massa, volume, kedalaman, massa jenis cairan, kondisi ditahan
  tercelup penuh, dan keadaan setelah dilepas. Bacaan saat terapung tidak dapat
  dipakai sebagai bacaan saat ditahan tercelup penuh.
- Toleransi khusus pada rubrik baru digunakan: hidrostatika ±0,5 kPa, Pascal
  ±1% atau pembulatan dua desimal, pemeriksaan gaya Archimedes ±2%.
- Kolom kedalaman tertukar, tekanan disamakan dengan gaya, dan arah pengisap
  berbeda dicatat sebagai sinyal miskonsepsi. Tidak ada penggantian data siswa.
- Mengikuti keputusan sebelumnya, data lengkap di luar toleransi meminta satu
  pemeriksaan ulang, lalu dapat dicatat dengan catatan. Bukti wajib yang kosong
  tetap belum lengkap. Ini tidak berarti siswa menguasai konsep.
- Penilaian nama gaya bebas pada C2 memerlukan peninjauan semantik. Pemeriksa
  numerik hanya memeriksa kehadiran isian; `semanticReviewRequired` tetap true.
- Aturan ini tidak merupakan sertifikat validasi ahli. Bukti validasi tidak
  ditambahkan atau dikarang oleh implementasi.

## Pemeriksa operator

`pnpm observations:check <table.json>` membaca satu tabel, mengeluarkan laporan
JSON, dan tidak mengubah database, status belajar, kategori PRE/POST, atau mode
aplikasi. Exit 0 berarti tabel numerik lengkap atau opsional, exit 2 berarti perlu
kelengkapan/pemeriksaan ulang, exit 1 berarti input tidak sah. Catatan semantik
harus dibaca juga; exit 0 bukan persetujuan ilmiah.

Contoh B1 (data contoh, bukan hasil peserta):

```json
{
  "table": "B1",
  "constants": { "a1": 10, "f1": 50 },
  "rows": [
    { "a2": 50, "f2": 250, "p1": 5, "p2": 5, "direction": "naik" },
    { "a2": 100, "f2": 500, "p1": 5, "p2": 5, "direction": "naik" },
    { "a2": 200, "f2": 1000, "p1": 5, "p2": 5, "direction": "naik" }
  ]
}
```

Kontrak input berada di `src/server/research/observation-rubric.ts`. Satuan input
sudah tetap: h/jarak dalam m; tekanan hidrostatika kPa; tekanan Pascal N/cm²;
gaya N; luas cm²; massa kg; volume L; massa jenis kg/m³. `pressureCalculated`
mencatat baris yang tekanannya dihitung siswa. Status pemeriksaan ulang dalam
fungsi internal harus berasal dari riwayat server; CLI tidak menyediakan flag
untuk mengaku sudah melakukan pemeriksaan ulang.

## Batas implementasi saat ini

Pemeriksa numerik dan CLI sudah tersedia. **Belum dihubungkan ke form penyelidikan
serta ledger pemeriksaan ulang sesi belajar.** Evaluator bahasa, transisi seluruh
alur non-fixture, lifecycle aktivasi, kontrol guru dan uji integrasi menyeluruh
masih harus diselesaikan. Penambahan rubrik ini tidak otomatis mengaktifkan RESEARCH.

Verifikasi: 17 tes rubrik lulus; keseluruhan domain 108/108 lulus; typecheck lulus.
Lint tanpa error, dengan satu warning existing pada script bukti browser. Hasil
ini tidak menggantikan uji integrasi/end-to-end dan benchmark aplikasi akhir.

Bukti pengujian: [manifest](evidence/observation-rubric/manifest.json).
