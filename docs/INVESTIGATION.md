# Tahap 6 — Simulasi dan pengamatan

Implementasi DEVELOPMENT dengan fixture berlabel, 5 Desember 2026. Mesin belajar
RESEARCH tetap diblokir. Rentang model demo M04 bukan rentang penelitian yang
tervalidasi. K01–K07 tetap terbuka; tidak menerapkan revisi lain di luar R01/R06.

## Cara mencoba

Rebuild Docker: `docker compose --env-file .env.docker up -d --build --wait`.
Native: `pnpm dev`. Ikuti konfigurasi pretest dan jadwal pada ASSESSMENT.md dan
LEARNING.md, lalu buka `/siswa/belajar`. Tidak ada seed atau jadwal otomatis.
Konfigurasi Tahap 5 tanpa media tetap valid.
Tidak perlu migrasi baru; data per rangkaian disimpan dalam state JSONB dan event
transaksional Tahap 5. Konfigurasi dan hasil existing tidak ditulis ulang.

Untuk mencapai dongkrak pada uji fixture melalui jalur refleksi hidrostatika:
selesaikan pretest **sintetis** dengan lima butir hidrostatika benar beserta alasan
dan yakin, sementara lima butir Pascal salah dan yakin. Ini hanya skenario uji,
bukan petunjuk jawaban instrumen tesis. Lewati refleksi/penerapan hidrostatika
melalui evaluator fixture, lalu orientasi, masalah dan prediksi Pascal. Tidak
ada tombol lompatan tahap atau presenter.

1. Masukkan F₁ 10–500 N dan A₁ 1–50 cm², kemudian kunci. Nilai tidak diisi otomatis.
2. Atur A₂ > A₁ sampai 500 cm². Pompa/turunkan adalah ilustrasi gerakan; pompa
   tidak menghasilkan pengamatan otomatis. Tekan Catat pengamatan, ulangi dengan
   sedikitnya tiga A₂ numerik berbeda. Misalnya 20, 30, 40 bila A₁=10, khusus uji.
3. Server menghitung p₁/p₂/F₂. Tabel dan grafik hanya memakai data yang sudah di-ack.
   Tidak menampilkan rumus atau penjelasan konsep pada tahap penyelidikan.
4. Selesaikan pengamatan untuk mengunci rangkaian, lalu kirim jawaban untuk masuk
   ke analisis. Minimal tiga pengamatan berbeda tetap diperiksa server.
5. Rangkaian baru mengarsip konfigurasi dan data. Konfigurasi baru
   harus dikunci dan pengamatan diulang. Prediksi, bantuan, target dan tahap
   tetap sama. Reset hanya boleh saat INVESTIGATION, bukan restart jalur.

Untuk hidrostatika/Archimedes tersedia tautan PhET dari wireframe dan form input
manual. Kontrol dikunci sebelum pencatatan. Saat ini form memakai rentang sintetis
0–10 dengan unit u/v, jelas berlabel; bukan rentang/format pengamatan penelitian.
Paket rentang, satuan, tabel cadangan dan rubrik aktual masih perlu validasi.
Data yang dimasukkan pengguna ditandai manual, bukan hasil simulasi server.

Laporan media gagal menyimpan incident dan mempertahankan data. Tidak ada tabel
cadangan karena belum ada bahan tervalidasi; aplikasi tidak menghasilkan data
pengganti. Pemulihan aman saat ini melalui
rangkaian baru (arsip lama tetap tersedia di server), bukan tombol selesai manual.

## Penghapusan video

Keputusan peneliti 22 Desember 2026 menghapus penayangan video, termasuk pengayaan
setelah posttest. Konfigurasi media lama diabaikan saat dibaca. Riwayat tersimpan
tidak dihapus, dan status video historis tidak menjadi syarat transisi.
Endpoint `/api/enrichment` dihapus. Tidak perlu konfigurasi penyimpanan video.

## Struktur dan kontrak

- `src/features/investigation/components/hydraulic-jack.tsx`: port React/SVG
  pengisap, reservoir, pipa, katup, gaya, manometer, beban dan grafik dari
  `flubot-demo/dist/hydraulic-template.js`. Hanya geometri/tampilan, tidak menentukan
  nilai ilmiah atau kelulusan. Tidak mengeksekusi script/iframe wireframe.
- `src/server/investigation/machine.ts`: perhitungan, validasi dan perubahan batch.
  Konversi cm² × 10⁻⁴ ke m²; p₁=F₁/A₁, p₂=p₁, F₂=p₂A₂. Model ideal mengabaikan
  beda tinggi dan gesekan. Beban 5 kg, g=10 dan langkah 10 cm adalah ilustrasi fixture.
- Learning service memakai lock enrollment/sesi, jadwal, kepemilikan, revision dan
  commandId existing. State `investigations[scope]` menyimpan active + archives;
  scope mengikat subkonsep/target. Setiap aksi juga menjadi event append-only.
- Batch menyimpan id/configId, versi, sumber, kontrol, model, satuan, waktu,
  pengamatan, pompa/posisi, incidents dan sealing. Reload tidak mereset.
  Arsip tetap di DB; UI saat ini menampilkan jumlah arsip, belum viewer arsip guru.

PATCH `/api/learning?id=UUID`:

```json
{
  "action": "media",
  "revision": 0,
  "commandId": "UUID-UNIK",
  "questionId": "ID-PERTANYAAN-DARI-SERVER",
  "media": { "kind": "configure", "f1": 100, "a1": 10 }
}
```

Kind: configure, manual-configure, area, record, manual-record, pump, lower, reset,
seal, media-failed (hanya simulation). Schema strict di contracts.ts menolak
field hasil p1/p2/f2, batchId pilihan client, watch_completed, NaN, null dan string
angka. Nilai numerik 20 dan 20.0 dianggap sama. Semua aksi terbatas INVESTIGATION.
Submit penyelidikan memakai evidence kosong dan bukti rangkaian server; draft
observasi generik lama tidak dianggap bukti pengamatan. Data lama tidak dihapus.

Setelah pengamatan lengkap dan sealed, submit berpindah ke ANALYSIS. Jalur SC
tidak memerlukan rangkaian penyelidikan. Posttest terjadwal tetap dapat diikuti
oleh peserta yang belum menyelesaikan kegiatan.

## Verifikasi

`pnpm test` mencakup enam tes domain AC18–AC21. `pnpm test:learning` memakai database
DEVELOPMENT kosong bernama `flubot_test_*`, menjalankan migrasi dan fixture, termasuk
reload/reset/bantuan, penolakan API dan transisi pengamatan ke analisis. Jangan gunakan
DB aplikasi pengguna. Lint, TypeScript dan production build juga diperiksa.

Belum diuji dengan PhET online, perangkat
mobile/keyboard, Windows, image Docker baru atau beban 35 siswa. Rentang model,
data fallback, sumber media terbit dan mekanisme eksternal belum tervalidasi.
