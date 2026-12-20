# Pemulihan dialog lokal — 20 Desember 2026

## Penyebab yang terverifikasi

1. Web sehat tetapi Ollama dan dialogue-worker berhenti. Dua pesan pukul 14:15 dan 14:18 WIB kedaluwarsa setelah sekitar 120 detik; audit `LEASE_OR_QUEUE_EXPIRED`, tanpa `processingMs`. Isi pesan dan identitas siswa tidak disalin ke laporan.
2. Setelah layanan dipulihkan, percobaan QA mengalami timeout pemuatan embedding: `DONE/UNAVAILABLE`, 33.570 ms pemrosesan, 512 ms antrean, 0 percobaan model chat. Log Ollama menunjukkan pemuatan embedding dibatalkan sebelum selesai.
3. UI sebelumnya memberi label umum pada pesan kedaluwarsa, sehingga kegagalan antrean terlihat seperti kegagalan respons AI.

## Perbaikan

- Compose app bergantung pada Ollama sehat, worker dialog, dan worker penilaian. Worker dialog menunggu Ollama sehat.
- App/database memakai `restart: unless-stopped`; diterapkan juga pada container berjalan tanpa restart.
- Percakapan mengikuti balasan terbaru saat siswa berada di bagian bawah; tidak menarik scroll jika siswa sedang membaca pesan lama.
- UI membedakan EXPIRED, STALE, CANCELLED dan respons selesai; pesan tertunda >30 detik meminta siswa tidak mengirim duplikat.
- `scripts/warm-dialogue-models.mjs`: persiapan operator sebelum kelas, maksimum 180 detik per model, meminta model tetap dimuat 30 menit. Tidak menulis hasil siswa atau mengunduh model.
- Panduan Docker diperbarui. Pesan kedaluwarsa tidak diputar ulang otomatis.

## Bukti uji nyata

Hardware: Intel Core i5-7360U 2.30 GHz, RAM host 8 GiB; batas memori Docker 3.823 GiB. Ollama menggunakan sekitar 1.767 GiB sesudah kedua model dimuat.

| Pengukuran | Hasil |
| --- | --- |
| Persiapan embeddinggemma:latest | 11.740 ms, 768 dimensi |
| Persiapan qwen3:0.6b | 83.388 ms |
| Antrean pesan browser QA sesudah persiapan | 374 ms |
| Pemrosesan pesan QA | 18.199 ms |
| Waktu klik sampai balasan terlihat | 20.167 ms |
| Hasil worker | DONE / OLLAMA_VALIDATED, 1 percobaan, tanpa failure |
| Balasan yang disetujui | 49 karakter; tampil di browser |
| Muat ulang halaman | Percakapan tetap tampil |

Sesi QA tambahan memakai kelas VERIFIKASI terpisah dengan jadwal aktif. Tidak mengubah hasil atau jadwal akun siswa lama. `browser-dialogue.png` menunjukkan balasan nyata. Waktu persiapan model tidak dicampur dengan waktu respons. Satu sampel sukses ini bukan p50/p95 dan bukan uji 35 pengguna.

Typecheck, ESLint komponen/helper/script, 13 tes domain/presentasi dan validasi Compose lulus. Startup `up -d --wait app` berhasil menyalakan dependensi yang sebelumnya berhenti.

## Batas penerapan

Layanan runtime sudah dipulihkan. Perubahan teks UI dan script persiapan baru berada di source dan memerlukan rebuild image untuk tersedia di container. Tidak dilakukan deploy otomatis atau aktivasi RESEARCH. Siswa tetap membutuhkan jadwal aktif dan kuota bantuan; jadwal percobaan lama tidak diperpanjang otomatis. Dialog terbimbing tidak berubah menjadi tanya jawab bebas atau penilaian otomatis.
