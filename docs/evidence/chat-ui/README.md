# Pemeriksaan UI ruang belajar — 20 Desember 2026

Implementasi mengikuti struktur visual `FluBot-Demo.html#/chat`: kartu FluBot, gelembung pesan, palet hijau, dan panduan tahap di samping. Jawaban kegiatan dan pertanyaan bantuan tetap dibedakan karena API keduanya memiliki fungsi berbeda. Kontrol demonstrasi, contoh jawaban, dan perpindahan tahap manual tidak disalin.

Perubahan mencakup bahasa status penyimpanan, nama konsep Indonesia, tautan langsung antara jawaban dan bantuan, riwayat tanpa JSON, penanda tahap saat ini tanpa klaim tahap sebelumnya sudah selesai, serta keterangan batas sesi latihan.

## Bukti

- `desktop.png`: 1440 × 1000 viewport, screenshot halaman penuh.
- `mobile.png`: 390 × 844 viewport, screenshot halaman penuh; tidak ada overflow horizontal.
- `tests/browser/chat-ui.js`: pemeriksaan browser komponen React aktual dengan API simulasi di localhost:3119. Pratinjau memakai shell sederhana dan adapter tautan, bukan autentikasi Next.js/container produksi.
- Alur terverifikasi: autosave, kirim pertanyaan, composer terkunci saat antrean, balasan tampil, percakapan kembali setelah reload, batas dua bantuan, sesi hanya-baca.
- Typecheck dan ESLint dua komponen: lulus.
- Tes domain learning/dialogue: 22/22 lulus.
- Build webpack: lulus. Build Turbopack terhalang `binding to a port / Operation not permitted`, termasuk saat dicoba dengan eskalasi.

Screenshot memakai data dan balasan simulasi; bukan bukti throughput Ollama, validasi instrumen, ataupun kesiapan penelitian. Tidak ada data siswa diubah dan container aplikasi tidak diganti. Belum dilakukan uji kegunaan langsung bersama siswa SMP.
