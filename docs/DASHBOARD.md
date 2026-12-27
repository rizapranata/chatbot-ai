# Dashboard — Tahap 3

## Tersedia

- `/siswa`, `/guru`, `/peneliti`: shell responsif dengan tema wireframe lokal, navigasi
  sesuai peran, skip link, identitas dan logout. Role salah diarahkan server ke ruangnya.
- Siswa: enrollment dan status sesi partisipasi sendiri dari database; CTA diagnosis
  dengan penjelasan ketersediaan. Tidak ada kategori diagnosis, kunci atau statistik kelas.
- Guru: kelas milik sendiri dan jumlah siswa terdaftar. Peneliti: seluruh kelas/run
  pada database yang diizinkan. Angka bukan array statistik ilustratif.
- Empty state untuk scope kosong; loading saat membaca sesi/data; error boundary dengan
  retry server. Fitur belum tersedia membuka penjelasan, bukan menjalankan mutasi palsu.
- DEVELOPMENT dan fixture diberi label. Tidak ada seed atau kontrol presenter dalam UI.

## Dependensi belum tersedia

Belum ada TestAttempt/hasil pretest/learning-plan persisten. Karena itu dashboard tidak
menganggap sesi dimulai/berakhir sebagai pretest selesai atau kegiatan tuntas. Progres
belajar adalah null (belum tersedia), bukan 0% atau angka tebakan. Rencana pascapretest
belum dapat diintegrasikan hingga Tahap 4 dan mesin pembelajaran menyediakan data.
Tombol diagnosis belum membuka tes. Tidak menambahkan schema atau record hasil palsu.

AC07 parsial: DTO siswa aman dan tidak memuat kategori/kunci; randomisasi/order serta
rencana pascapretest belum diuji sebagai fitur. AC13: scope kelas/dashboard diuji;
aturan override kegiatan/posttest menunggu implementasi fitur terkait. K01–K07 tetap
terbuka, M04 sementara. Tahap 3 belum dinyatakan selesai penuh.

## Mencoba perubahan

Di Docker, rebuild setelah perubahan kode (volume database dipertahankan):

```sh
docker compose --env-file .env.docker build app
docker compose --env-file .env.docker up -d --no-build --wait
```

Login memakai akun yang sudah diprovision. Native development dapat memakai `pnpm dev`
dengan `.env.local` dan PostgreSQL yang sesuai. Tidak perlu memuat ulang fixture pada
setiap startup. Jangan mengarahkan fixture atau pengujian ke database penelitian.

## Bukti verifikasi

- 9 tes unit/struktur markup lulus; termasuk skip link, target fokus, navigasi role,
  tombol yang tetap bisa difokuskan dan relasi aria-controls dengan penjelasan.
- 15 tes integrasi Better Auth + PostgreSQL lulus, termasuk scope guru/siswa/peneliti,
  empty scope dan allowlist properti DTO siswa.
- Production HTTP lulus: tiga peran, dashboard API, penolakan role header/query,
  redirect route peran, logout/expiry. Database pengujian terpisah dari data pengguna.
- Build Next, TypeScript, ESLint dan diff check lulus.

Layanan browser/native automation tidak tersedia. Tes markup bukan bukti navigasi
keyboard atau hasil layout browser. Sebelum sign-off, lakukan checklist berikut:

1. Desktop: Tab pertama menuju “Lewati navigasi ke konten”; Enter memindahkan fokus
   ke main. Semua tautan, tombol status dan Keluar memiliki fokus terlihat.
2. Enter/Space pada “Mulai diagnosis awal” membuka penjelasan dan memperbarui expanded;
   menekannya lagi menutup. Tidak ada toast sukses atau mutasi kegiatan.
3. Layar 360×800 dan 768×1024: navigasi berubah menjadi bagian atas, kartu satu kolom
   bila ruang terbatas, tidak ada scroll horizontal; username/kode panjang membungkus.
4. Route guru sebagai siswa tidak menampilkan data guru. Guru kedua tidak melihat
   kelas guru pertama. Peneliti melihat kedua kelas yang diizinkan.
5. Akun tanpa kelas melihat empty state. Koneksi lambat menampilkan loading; gangguan DB
   menampilkan error aman dan “Coba lagi” mengambil ulang data setelah layanan pulih.

Checklist browser di atas belum dilaksanakan; juga belum ada benchmark 35 pengguna,
uji PC Windows pemilik tesis, atau uji setelah pretest nyata.

## Penyelarasan visual dengan HTML wireframe

Dashboard siswa mengikuti struktur acuan: logo tetes air, lima navigasi, profil di
bagian bawah sidebar, topbar, sapaan, hero hijau gelap dengan tiga tabung, timeline
dan tiga kartu konsep. CSS menggunakan ukuran/warna/breakpoint dari HTML lokal.
DM Sans dan Manrope beserta lisensi OFL disimpan di public/fonts dan disajikan lokal;
build/runtime tidak mengunduh Google Fonts. Tipografi umum aplikasi ikut diselaraskan.

Sapaan/kelas memakai akun database; nama Nara, kelas/kelompok contoh dan 0/3 tidak
disalin sebagai fakta. Timeline menampilkan progres belum tersedia; kartu konsep
adalah label kurikulum, bukan statistik atau rencana individual yang dikarang. Tidak
ada perubahan API, scope izin, schema atau data. Tombol yang belum tersedia tetap
membuka penjelasan; tidak menavigasi ke route palsu.

Tes unit/struktur markup 9 lulus, TypeScript, lint dan build Next dengan font lokal lulus. Perbandingan screenshot
serta interaksi layar kecil masih belum dilakukan karena browser host tidak tersedia.

## Pembaruan Tahap 4

CTA diagnosis menuju `/siswa/tes`. Hasil pretest final kini diproyeksikan menjadi
rencana kegiatan tanpa kategori/kunci; progres belajar tetap belum tersedia.
Catatan lama tentang rencana pascapretest belum tersedia bersifat historis.
Lihat ASSESSMENT.md untuk setup fixture dan batas penelitian.

## Loading konten dan layout persisten — 5 Desember 2026

Shell kini berada pada `src/app/(dashboard)/layout.tsx`, bukan pada setiap page.
Sidebar, navbar, profil kelas dan SessionControls tetap terpasang saat navigasi
client-side antarhalaman dashboard. Layout mengambil identitas dan label kelas pada
mount awal; page/API tetap memeriksa sesi, peran dan scope setiap akses.
Loading/error page menjadi section di dalam dash-content, tanpa main bersarang
atau tinggi satu viewport. Persiapan shell hanya pada masuk pertama/hard reload.
Menu aktif/breadcrumb mengikuti pathname; kembali dari tes memakai Next Link.
Tidak mengubah nilai, waktu, urutan tes atau keputusan penelitian.

Verifikasi lanjutan loading: build, lint, TypeScript, 25 tes unit/markup dan production
HTTP lulus. HTTP memeriksa satu sidebar/navbar/main pada tiga peran dan halaman tes
serta breadcrumb tes. Browser host tidak tersedia sehingga persistensi DOM saat
navigasi dan visual loading pada jaringan lambat belum diverifikasi langsung.

Checklist browser: login siswa → buka Diagnosis & tes melalui menu → kembali Beranda.
Sidebar/navbar tidak boleh hilang, menu aktif/breadcrumb berubah, hanya konten yang
menampilkan loading. Ulangi dengan throttling jaringan. Hard reload/login baru tetap
memuat shell sekali; session expiry tetap mengarahkan ke login.

## Alur peneliti: tiga menu

Sidebar peneliti hanya menampilkan tiga halaman utama:

| Langkah | Menu | URL | Isi utama |
| --- | --- | --- | --- |
| 1 | Kelas & peserta | `/peneliti/kelas` | Buat kelas, tetapkan guru, tambahkan siswa, lihat progres dan aktivitas peserta |
| 2 | Jadwal | `/peneliti/jadwal` | Jadwal pretest, pembelajaran, posttest dan pembukaan akses per kelas |
| 3 | Hasil & ekspor | `/peneliti/hasil` | Hasil tes, unduhan data, dan penghubung identitas |

`/peneliti` langsung mengarah ke Kelas & peserta. URL lama kegiatan/pelaksanaan
mengarah ke Jadwal; peserta mengarah ke Hasil & ekspor; sesi dan pantau mengarah ke Kelas & peserta. Progres dimuat otomatis
di detail kelas. Tombol **Lihat aktivitas** pada peserta membuka percakapan,
ringkasan belajar, dan catatan pendampingan. Halaman konfigurasi, status bahan dan pengelolaan materi tetap dapat
diakses untuk bantuan teknis, tetapi tidak menjadi menu utama.

Peneliti tidak membuat atau memilih kegiatan. Saat kelas pertama disimpan,
sistem memakai penelitian Fluida Statis terbaru yang belum berakhir, atau
menyiapkan periode baru jika tidak ada. Dua pembuatan kelas bersamaan tetap
terhubung ke satu periode. Jadwal dan konten baru dipasang saat langkah Jadwal
disimpan. Kelas dan peserta dapat disiapkan lebih dahulu.

Soal, materi, dan konfigurasi chatbot mengikuti paket lengkap dengan protokol
penelitian yang ditetapkan. Jadwal tersimpan tidak ditimpa; persetujuan soal draf
untuk DEVELOPMENT tetap eksplisit. Kelas, keanggotaan dan hasil lama tidak
dipindahkan atau dihapus. API dan halaman tetap memeriksa peran pengguna.
