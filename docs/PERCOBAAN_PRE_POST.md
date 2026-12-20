# Percobaan PRE/POST yang sudah disiapkan

Disiapkan 18 Desember 2026 di database Docker lokal yang sedang digunakan.
**Ini percobaan fungsional dengan soal asli, bukan pengambilan data penelitian.**
APP_MODE tetap DEVELOPMENT. Percobaan PRE/POST tidak membutuhkan Ollama atau
penyelesaian pembelajaran. Alur remediasi penuh belum menjadi bagian percobaan ini.

## Yang sudah dilakukan

- Mengimpor pasangan PRE/POST versi 3 dengan catatan persetujuan lisan.
- Membuat run `TRIAL-PREPOST-12180845` dan kelas `COBA-PREPOST-12180845` non-fixture.
- Menyiapkan guru dan siswa baru; akun fixture lama tidak diubah.
- Mengatur durasi maksimum **45 menit per tes**, sejak siswa menekan Mulai.
- Membuka rentang konfigurasi percobaan sampai **25-12-2026 15:45 WIB**.
- Menyiapkan kelas `VERIFIKASI-PREPOST-12180845` dan akun lain khusus verifikasi teknis.
  Abaikan kelas VERIFIKASI saat mencoba sendiri.

Password tersimpan lokal di `akun-percobaan-prepost.json` pada root proyek,
permission 0600 dan diabaikan Git. Buka berkas itu di editor. Jangan memakai akun
fixture lama atau membagikan password guru kepada siswa.

| Peran | Username | Sumber password |
| --- | --- | --- |
| Guru percobaan | `coba-guru-12180845` | `teacher.password` dalam berkas akun |
| Siswa percobaan | `coba-siswa-12180845` | `student.password` dalam berkas akun |

## 1. Pastikan aplikasi berjalan

Saat panduan dibuat, app dan database sudah berjalan pada `http://localhost:3000`.
Tidak perlu build ulang agar konfigurasi baru muncul: konfigurasi tersimpan di DB.
Jika container dihentikan, jalankan dari direktori proyek:

```sh
docker compose --env-file .env.docker up -d
docker compose --env-file .env.docker ps
```

Jangan hapus volume atau menjalankan ulang fixture. Jika image belum tersedia,
perintah build terpisah diperlukan; kondisi ini tidak berlaku untuk instalasi yang
baru saja diperiksa. Gunakan URL `http://localhost:3000`, konsisten dengan origin
login; jangan berpindah ke alamat IP lain selama percobaan.

## 2. Guru menetapkan pembukaan POST (sekali)

PRE tidak memerlukan guru login terlebih dahulu. Untuk percobaan lengkap yang
langsung dilanjutkan POST, lakukan langkah guru ini lebih dulu:

1. Keluar dari akun fixture yang sedang login melalui **Keluar**.
2. Buka `http://localhost:3000/login`, masuk memakai akun guru pada tabel.
3. Pada beranda guru cari **Pembukaan posttest**. Halaman langsung alternatif:
   `http://localhost:3000/guru/konfigurasi`.
4. Cari kelas **COBA-PREPOST-12180845**, bukan FIXTURE dan bukan VERIFIKASI.
5. Biarkan nilai **Buka akses** dan **Tutup akses** bawaan untuk percobaan ini. Waktu buka sudah
   berada sebelum waktu sekarang; waktu tutup mengikuti batas tujuh hari. Isian
   mengikuti zona waktu komputer; tidak perlu mengganti jam secara manual.
6. Klik **Tinjau jadwal →**, periksa ringkasan, lalu **Ya, simpan jadwal**.
   Tunggu muncul **Jadwal kelas sudah tersimpan**.
   Jika jadwal sudah tersimpan, tidak perlu menetapkan lagi. Jadwal yang disimpan tidak dapat diubah.
7. Keluar dari akun guru, lalu masuk sebagai siswa. Alternatif: guru di browser
   biasa, siswa di jendela incognito/private agar cookie login tidak saling mengganti.

## 3. Siswa mengerjakan PRE

1. Masuk memakai akun **coba-siswa-12180845** dan password `student.password`.
2. Buka **Diagnosis & tes terjadwal**, atau langsung
   `http://localhost:3000/siswa/tes`.
3. Pastikan kartu menunjukkan kelas **COBA-PREPOST-12180845**. Jika masih FIXTURE-CLASS,
   berarti akun/cookie login lama masih digunakan; keluar dan masuk ulang.
4. Pada kartu **Diagnosis awal**, klik **Mulai tes sekarang**. Waktu 45 menit mulai
   berjalan dan terus berjalan ketika tab/browser ditutup.
5. Setiap butir memiliki **jawaban, alasan, dan keyakinan**. Pilih ketiganya;
   tunggu indikator tersimpan dan tombol **Berikutnya** aktif.
6. Kerjakan semua 15 butir. Jika ingin mengecek autosave, reload setelah indikator
   tersimpan; pilihan tetap ada. Jangan reload ketika perubahan belum tersimpan.
7. Klik **Kumpulkan jawaban**, lalu **Ya, kumpulkan**.
8. Tunggu **Pengumpulan tercatat**. Siswa tidak melihat nilai/kunci/pembahasan,
   sesuai protokol yang disahkan. Status terkirim adalah hasil yang diharapkan.

## 4. Siswa mengerjakan POST

1. Buka kembali `http://localhost:3000/siswa/tes` setelah PRE dikumpulkan.
   Gunakan halaman ini untuk kedua tes; jangan bergantung pada menu samping
   “Posttest” yang masih merupakan placeholder.
2. Jika langkah guru selesai, kartu **Posttest** sekarang dapat dimulai.
   Pembukaan guru saja tidak cukup ketika PRE siswa masih terbuka.
3. Klik **Mulai tes sekarang** pada Posttest. Ini memulai waktu tes POST tersendiri,
   maksimum 45 menit, dan tidak dapat melewati akhir rentang jadwal.
4. Isi 15 butir beserta alasan/keyakinan, tunggu autosave, lalu kumpulkan dan
   konfirmasi seperti PRE.
5. Pastikan muncul **Pengumpulan tercatat**. Video pengayaan dapat tampil tidak
   tersedia bila storage video belum dipasang; hal itu tidak membatalkan POST.

## 5. Selesai dan pemeriksaan

Siswa memiliki satu attempt PRE dan satu POST untuk run ini. Membuka kembali
menampilkan status tersimpan, bukan mereset tes. Jangan menghapus jawaban atau
mereset database untuk mengulang; percobaan berikutnya menggunakan akun/run baru.

Jika tombol masih nonaktif:

| Gejala | Pemeriksaan |
| --- | --- |
| Kartu FIXTURE-CLASS | Akun salah; gunakan siswa baru di berkas kredensial |
| PRE aktif, POST belum aktif | Selesaikan PRE dan pastikan guru sudah menetapkan kelas COBA |
| Berikutnya belum aktif | Lengkapi tiga tier dan tunggu autosave; baca error jika ada |
| Keduanya nonaktif setelah 25-12-2026 15:45 WIB | Rentang percobaan berakhir; buat run percobaan baru |
| Sesi berakhir | Login ulang akun yang sama; waktu tes tetap berjalan |
| Ruang belajar belum tersedia | Itu alur lain yang belum selesai, bukan syarat mencoba PRE/POST |

Data jawaban akun verifikasi adalah jawaban otomatis untuk uji perangkat lunak.
Jangan memasukkannya ke data penelitian. Akun siswa untuk Anda dibiarkan tanpa
attempt sampai Anda sendiri memulai. Status verifikasi akhir dicatat terpisah.

## Verifikasi akhir pada aplikasi yang berjalan

Pada 18 Desember 2026, browser menyelesaikan login guru, pembukaan kelas
VERIFIKASI, login siswa verifikasi, PRE 15 butir, reload, submit, POST 15 butir,
reload dan submit. Setelah itu login akun COBA memastikan PRE ready dan belum
ada attempt; POST COBA masih menunggu pembukaan guru.

Percobaan browser pertama sempat timeout pada tombol PRE. Saat pekerjaan
dilanjutkan, sesi sebelumnya sudah kedaluwarsa dan layanan/browser sudah berhenti.
Setelah layanan dipulihkan dan login baru, alur penuh lulus tanpa menghapus data.
Bukti: [hasil browser](evidence/assessment-trial/browser.json).
