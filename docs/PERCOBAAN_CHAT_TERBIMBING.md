# Percobaan dialog terbimbing lokal

Jadwal terbaru disiapkan 20 Desember 2026. DEVELOPMENT, run DRAFT; **bukan pengambilan data penelitian**.
Kelas `COBA-CHAT-12201342` terpisah dari percobaan PRE/POST sebelumnya.
Hasil dan akun sebelumnya tidak diubah. Akun verifikasi teknis berada di kelas
`VERIFIKASI-CHAT-12201342`; jangan memakai akun verifikasi sebagai peserta.

## Cara mencoba

1. Pastikan Docker Desktop berjalan. Dari root proyek, bila layanan berhenti:
   ```sh
   docker compose --env-file .env.docker up -d app ollama dialogue-worker assessment-worker
   ```
   Tidak perlu build ulang untuk konfigurasi percobaan ini. Jangan menghapus volume.
2. Buka `akun-percobaan-chat.json` di editor. Gunakan `student.username` dan
   `student.password`. Berkas lokal ini privat, mode 0600, dan diabaikan Git.
3. Keluar dari akun lama, lalu login di `http://localhost:3000/login`.
4. Buka **Diagnosis & tes**, pastikan kelas **COBA-CHAT-12201342**.
5. Kerjakan **Diagnosis awal (PRE)** dan kumpulkan. Jawab sesuai pemahaman sendiri;
   tidak ada jawaban yang harus dipilih agar mendapat jalur tertentu.
6. Pilih **Ruang belajar → Mulai / lanjutkan kegiatan**.
7. Baca pertanyaan kegiatan. Cari **Dialog bersama FluBot**, isi **Pesan**,
   lalu klik **Kirim pesan**. Tunggu balasan atau pesan keterbatasan layanan.
8. Muat ulang untuk memeriksa bahwa percakapan tersimpan.

Jendela belajar: **20 Desember 2026, 13.44–15.14 WIB** (90 menit).
PRE dibuka 13.43 WIB, maksimum 45 menit, dibatasi akhir jadwal 15.14 WIB.
POST dikonfigurasi mulai 15.14 WIB; jangan membuka POST untuk mencoba chat.
POST masih memerlukan pembukaan kelas oleh guru. Cutoff belajar tetap mengikuti
waktu konfigurasi POST, meskipun guru belum membuka kelas.
Setelah jendela berakhir, gunakan percobaan baru dengan jadwal baru; jangan
mengubah waktu atau hasil sesi yang sudah digunakan.

## Arti balasan dan batas percobaan

- Orientasi: balasan proses tetap, tanpa koreksi konsep dan tanpa panggilan model.
- Refleksi: model lokal memilih pertanyaan klarifikasi dari naskah yang disediakan
  pemilik dan cocok dengan sumber. Bukan chat bebas atau penilaian benar/salah.
- Maksimum dua klarifikasi per pertanyaan. Kuota ini tidak di-reset untuk
  memperpanjang percobaan. Respons terbatas/fallback harus dibedakan dari inferensi
  Ollama yang berhasil.
- Evaluator non-fixture masih UNAVAILABLE. Sesi hanya mendukung tahap awal
  orientasi/refleksi, penyimpanan bukti, dan dialog. **Belum dapat menuntaskan delapan
  tahap atau meloloskan siswa otomatis.**
- Model uji `qwen3:0.6b`; embedding `embeddinggemma:latest`, 768 dimensi. Model kecil
  yang sudah tersedia ini bukan keputusan model final penelitian atau bukti kapasitas
  35 pengguna. Jangan menjalankan pengumpulan data penelitian dari percobaan ini.

## Bahan dan konfigurasi

- PRE/POST memakai versi yang sama dengan run percobaan sebelumnya, tanpa menyalin
  hasil atau jawaban siswa lama.
- Enam prompt awal ditranskripsikan dari paket pemilik C1/D1/E1. Naskah dialog
  memakai kalimat B1: “Apa yang membuatmu yakin? Coba lihat lagi datamu.”
- Sumber privat baru berisi salinan halaman PDF asli 10, 16, 20 dari modul; tidak
  memasukkan kunci assessment. Halaman dipetakan ke hidrostatis, Pascal, Archimedes
  dan REFLECTION. Indeks lama tidak diubah.
- Persetujuan bahan mengacu laporan persetujuan lisan pemilik pada
  `ORAL_SUPERVISOR_APPROVAL.md`; pemeriksaan teknis pemetaan/ekstraksi bukan
  validasi ahli baru. Identitas pembimbing maupun statistik validasi tidak dibuat.
- Range paket 0–3 m/kPa berasal dari tabel hidrostatis dalam keputusan pemilik;
  tidak mengaktifkan alat non-fixture. Urutan target Pascal/Archimedes mengikuti
  paket; nilai cognitive=1 adalah metadata netral percobaan, bukan penetapan level
  kognitif instrumen oleh ahli. Evaluator/tahap lanjutan tetap tidak dibuka.

Jadwal percobaan `TRIAL-CHAT-12191525` dan `TRIAL-CHAT-12192218` telah berakhir; seluruh datanya tetap disimpan.

Script operator: `scripts/prepare-chat-trial.ts` (materi, kelas) dan
`scripts/verify-chat-trial.ts` (hanya akun verifikasi terpisah). `CHAT_TRIAL_REPORT` dapat menetapkan lokasi laporan privat terpisah untuk tiap run.
Input privat ada di
`private-materials/chat-trial-input.json`. Jangan menjalankan ulang pembuatan kelas
existing: konfigurasi immutable. Script verifikasi memakai jawaban otomatis pada
akun teknis untuk menguji jalur refleksi; hasilnya **bukan hasil siswa/penelitian**.

## Yang perlu disiapkan pemilik

Untuk percobaan ini tidak perlu mengirim bahan lagi. Siapkan komputer/Docker tetap
menyala, akun percobaan baru, dan waktu untuk PRE serta dialog sebelum cutoff.
Untuk alur penelitian penuh masih diperlukan penyelesaian evaluator dan transisi
non-fixture, uji alur lengkap serta kapasitas perangkat tujuan; bukan sekadar
mengaktifkan tombol atau mengganti APP_MODE.

## Bukti uji 19 Desember

Typecheck, lint, build, 12 tes domain dan 8 tes integrasi pada database terpisah
lulus. Akun QA berhasil mengirim chat dari browser dan membacanya setelah refresh.
Dua balasan `OLLAMA_VALIDATED` memerlukan 77,802 detik (dua percobaan model) dan
34,351 detik (satu percobaan). Satu pertanyaan tidak menemukan sumber yang cukup
dan mendapat `LIMITED` tanpa panggilan model. Ini bukan p50/p95 atau pengujian
kapasitas kelas. Lihat [bukti terstruktur](evidence/chat-trial/verification.json) dan
[tampilan percakapan](evidence/chat-trial/browser-dialogue.png).
