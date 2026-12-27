Implementasikan fitur “Kelola Kelas” pada akun Peneliti di proyek ini. Kerjakan sampai selesai, termasuk pemeriksaan tipe, lint, dan pengujian alur utama.

Tujuan:
Peneliti dapat membuat kelas, menetapkan guru, dan menambahkan siswa dari akun yang sudah ada. Guru melihat kelas yang ditugaskan kepadanya. Siswa menggunakan akun lama untuk mengakses kelasnya.

Sebelum implementasi:
- Baca AGENTS.md dan dokumentasi Next.js lokal yang relevan.
- Periksa struktur database, autentikasi, keanggotaan kelas, dan konfigurasi kegiatan.
- Gunakan kembali komponen dan layanan yang sudah tersedia.
- Pertahankan perubahan pengguna yang sudah ada.
- Jangan mengubah akun, kata sandi, jadwal, atau hasil tes nyata untuk keperluan pengujian.

1. Menu Peneliti
Tambahkan “Kelola Kelas” pada sidebar dengan penanda halaman aktif.

Halaman daftar kelas menampilkan:
- Nama kelas.
- Pelaksanaan kegiatan.
- Guru penanggung jawab.
- Jumlah peserta.
- Status kesiapan.
- Tombol “Buat kelas” dan “Lihat detail”.

2. Membuat kelas
Sediakan formulir sederhana:
- Nama kelas.
- Pilihan pelaksanaan kegiatan yang sudah tersedia.
- Pilihan akun guru aktif.

Buat kode internal secara otomatis.
Setelah disimpan, arahkan ke detail kelas.
Jangan otomatis membuat akun siswa atau membuka jadwal tes.
Jelaskan jika belum ada kegiatan atau guru yang dapat dipilih.

3. Menambahkan peserta
Pada detail kelas, sediakan “Tambah peserta”:
- Cari akun siswa aktif berdasarkan username/kode akun.
- Pilih beberapa siswa.
- Tampilkan ringkasan sebelum penyimpanan.
- Tambahkan keanggotaan tanpa membuat akun atau mengubah kata sandi.

Cegah peserta ganda, termasuk ketika tombol diklik berulang.
Hormati batasan keanggotaan dalam pelaksanaan yang sama.
Jika siswa sudah berada di kelas lain pada pelaksanaan tersebut,
tampilkan alasan yang jelas; jangan memindahkannya diam-diam.
Jangan menimpa riwayat keanggotaan atau hasil tes.

4. Tampilan Guru
Tampilkan kelas sesuai penugasan guru.
Guru dapat melihat daftar peserta dan mengakses fitur kesiapan,
jadwal posttest, serta hasil yang sudah tersedia.

Bedakan dengan jelas:
- Pembuatan kelas.
- Penambahan peserta.
- Jadwal pretest.
- Jadwal posttest.

Jangan menambahkan hak mengubah konfigurasi tes yang sebelumnya
tidak dimiliki guru.

5. Tampilan Siswa
Kelas yang diikuti muncul setelah data dimuat ulang.
Akun dan kata sandi tetap sama.
Akses tes tetap mengikuti aturan server.

Tampilkan alasan spesifik ketika tes belum dapat dimulai,
misalnya:
- “Pretest belum dibuka.”
- “Jadwal pretest telah berakhir.”
- “Selesaikan pretest terlebih dahulu.”
- “Guru belum membuka jadwal posttest.”

Jangan menyimpulkan siswa boleh mengerjakan hanya karena
jadwal kelas sudah dibuka.

6. Hak akses dan integritas data
- Hanya Peneliti dapat membuat kelas dan menambahkan peserta.
- Guru hanya dapat mengakses kelas yang ditugaskan kepadanya.
- Siswa hanya dapat mengakses keanggotaannya sendiri.
- Periksa seluruh kewenangan di server.
- Jangan mengirim password, token, atau data akun sensitif ke UI.
- Gunakan transaksi dan constraint database untuk mencegah duplikasi.
- Catat perubahan kelas dan peserta menggunakan mekanisme audit yang ada.
- Jangan menyediakan penghapusan atau pemindahan peserta pada versi pertama.
- Jika perlu migrasi, buat migrasi yang mempertahankan data lama.

7. Kualitas kode dan antarmuka
- Gunakan TypeScript dengan tipe yang jelas.
- Pisahkan validasi, layanan database, dan komponen tampilan.
- Gunakan pola proyek yang sudah ada; hindari abstraksi berlebihan.
- Hindari query per siswa dalam daftar atau penambahan massal.
- Batasi hasil pencarian dan gunakan pagination bila diperlukan.
- Tambahkan dependency hanya jika benar-benar diperlukan.
- Gunakan bahasa Indonesia sederhana.
- Sediakan kondisi memuat, kosong, berhasil, dan gagal.
- Cegah pengiriman formulir berulang saat proses berlangsung.
- Pastikan formulir berlabel, dapat digunakan dengan keyboard,
  dan nyaman dibuka pada layar kecil.
- Jangan menampilkan UUID atau istilah teknis sebagai informasi utama.

8. Pengujian
Gunakan data uji terpisah untuk memverifikasi:
- Peneliti berhasil membuat kelas.
- Guru yang ditetapkan dapat melihat kelas.
- Guru lain tidak dapat mengaksesnya.
- Akun siswa lama dapat ditambahkan dan menemukan kelas tersebut.
- Penambahan berulang tidak membuat duplikasi.
- Konflik keanggotaan ditolak dengan pesan yang jelas.
- Pengguna tanpa hak tidak dapat memanggil API pengelolaan kelas.
- Riwayat tes lama tetap utuh.
- Aturan jadwal dan prasyarat tes tetap berlaku.

Jalankan pemeriksaan dan tes yang relevan.
Jika lingkungan memungkinkan, uji alur utama melalui browser.
Laporkan dengan jelas bagian yang belum dapat diverifikasi.

Batas cakupan:
Tidak perlu membuat role Admin, pendaftaran mandiri, impor Excel,
reset password, atau fitur pemindahan kelas pada tahap ini.

Hasil akhir:
Implementasi yang berfungsi, ringkasan perubahan, hasil pengujian,
serta panduan singkat penggunaan untuk Peneliti, Guru, dan Siswa.
Jelaskan keterbatasan yang masih ada tanpa mengklaim fitur yang belum dibuat.