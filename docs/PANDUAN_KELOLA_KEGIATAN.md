# Jadwal penelitian Fluida Statis

Menu Kelola Kegiatan telah digantikan oleh alur empat langkah:
**Kelas & peserta → Jadwal → Pantau pembelajaran → Hasil & ekspor**.

## Siapkan kelas dahulu

Buat kelas dengan nama dan guru penanggung jawab, lalu tambahkan akun siswa.
Penelitian Fluida Statis dihubungkan secara otomatis. Tidak ada nama kegiatan,
pilihan paket, atau pilihan kelompok yang harus diisi dalam alur utama.
Kelas baru dalam periode yang sama memakai jadwal bersama. Periode yang pretestnya
sudah berakhir tidak menerima kelas baru. Setelah posttest periode berakhir,
kelas baru menyiapkan periode berikutnya; riwayat sebelumnya tetap tersimpan.

## Atur jadwal

1. Buka **Jadwal** setelah kelas dibuat.
2. Isi tanggal/jam mulai dan selesai dalam **WIB (UTC+7)** untuk pretest,
   pembelajaran, dan posttest. Pretest harus mulai di masa depan.
3. Pretest dan posttest masing-masing 45 menit. Pembelajaran maksimal 90 menit;
   lanjutan opsional maksimal 20 menit sebelum posttest. Setiap pertemuan berada
   dalam satu tanggal WIB dan tidak boleh tumpang tindih.
4. Klik **Tinjau jadwal**. Jika soal masih draf, berikan persetujuan eksplisit
   untuk uji coba DEVELOPMENT. Ini bukan validasi instrumen.
5. Klik **Simpan jadwal**. Soal, materi terbit, serta konfigurasi chatbot diambil
   otomatis dari paket lengkap dengan protokol penelitian. Jika bahan belum
   tersedia, halaman menjelaskan perlunya bantuan pengelola teknis.
6. Setelah jadwal tersimpan, pembukaan akses posttest tiap kelas dilakukan dalam
   rentang posttest yang ditetapkan. Guru juga dapat mengaturnya dari ruang guru.

Jadwal disimpan sekali dan tidak menimpa jadwal atau hasil yang sudah ada.
Permintaan simpan ulang yang sama tidak menggandakan data. Kegagalan pemeriksaan
konten membatalkan seluruh penyimpanan jadwal tanpa menghapus kelas dan peserta.
Siswa tetap memerlukan pretest selesai serta pembukaan akses oleh guru untuk
posttest; pembelajaran yang belum tuntas tidak menghalangi posttest terjadwal.

## Pantau dan ekspor

**Pantau pembelajaran** menampilkan percakapan, riwayat tahap dan catatan per siswa.
**Hasil & ekspor** menampilkan hasil tes dan unduhan CSV/JSON. Semua riwayat lama
tetap dapat ditinjau berdasarkan kelasnya. Menu teknis tidak tampil di sidebar utama.

Tidak ada migrasi tambahan untuk penyederhanaan ini. Migrasi nama kelas
`0013_windy_goliath.sql` tetap diperlukan jika belum diterapkan. Instalasi Docker
memerlukan rebuild aplikasi untuk menampilkan perubahan.

## Pengujian

- `pnpm typecheck`, `pnpm lint`, `pnpm test`.
- `APP_MODE=DEVELOPMENT DATABASE_URL=<database kosong flubot_test_*> pnpm test:activities`.
- `pnpm test:classes` menggunakan database kosong lain.

Pengujian integrasi memakai akun dan konten sintetis di PostgreSQL sementara.

Verifikasi 26 Desember 2026: typecheck lulus; lint tanpa error (dua warning lama);
149 tes unit/UI, 8 tes integrasi kegiatan, dan 7 tes regresi kelas lulus. Browser
memverifikasi pembuatan kelas tanpa pemilihan kegiatan, penambahan peserta sebelum
jadwal, penyimpanan jadwal tiga pertemuan dengan persetujuan draf, pemantauan, dan
unduhan CSV. Lebar layar 390 piksel tidak menyebabkan overflow horizontal.
Bukti: `docs/evidence/simple-research-flow/verification.json`.
