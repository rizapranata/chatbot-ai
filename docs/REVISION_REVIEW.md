# Usulan penerapan revisi resmi pemilik tesis

Tanggal: 5 Desember 2026 (Asia/Jakarta).
Sumber: `docs/CONFIRM_ANSWER.md` dan `docs/materi/QnA_FluBot.pdf` (32 halaman).
Nomor halaman di bawah adalah halaman fisik PDF, bukan nomor halaman proposal yang
tercantum di dalamnya. Checksum sumber ada di `CONTENT_INVENTORY.json`.

Pengguna menegaskan pada 5 Desember bahwa PDF merupakan **revisi resmi**, dan meminta
**daftar perubahan untuk disetujui** sebelum perilaku aplikasi diubah. Durasi belum
final dan tetap wajib konfigurasi eksplisit. Dokumen ini bukan persetujuan implementasi
perubahan metode. PRD/BRD/DECISIONS belum ditimpa; K01–K07 tetap terbuka, M04 sementara.

## Status persetujuan 5 Desember 2026

**R01 dan R06 disetujui pengguna dan diimplementasikan.** R02–R05 serta R07–R12
belum disetujui. Durasi tetap konfigurasi eksplisit. Daftar berikut mempertahankan
perbandingan sebelum/sesudah sebagai audit; pernyataan menunggu persetujuan di bagian
review awal hanya berlaku bagi perubahan selain R01/R06. Panduan aktual: ASSESSMENT.md.

## Perubahan konkret untuk persetujuan

| ID | Perilaku lama / existing | Usulan berdasarkan revisi resmi | Dampak dan batas |
| --- | --- | --- | --- |
| R01 | Kosong/parsial = UNANSWERED; agregat tanpa MSC menjadi INCOMPLETE | PDF hlm. 20: kategori analisis LK, dengan status terpisah Tidak dijawab / Tidak lengkap | Simpan kelengkapan terpisah dari kategori. Terapkan hanya pada hasil baru dengan versi aturan penilaian; jangan menghitung ulang atau mengubah hasil final lama. AC05/06/09. |
| R02 | Satu pertemuan 90 menit; resume remediasi hanya pertemuan sama | Hlm. 23–24: tiga pertemuan; remediasi belum tuntas dapat dilanjutkan awal pertemuan 3 | Pisahkan jadwal tes dan jendela remediasi; audit waktu tambahan. Resume tidak sama dengan restart K01. AC14/15. |
| R03 | Schema memiliki eksperimen/kontrol; K03 terbuka | Anotasi hlm. 23 dan 31: aplikasi hanya kelas eksperimen | Nonaktifkan pembuatan enrollment kontrol untuk run baru yang memakai protokol ini, tanpa menghapus data/enum lama. Hlm. 31 masih menyebut dua kelas/kelompok pada uraian lain: perlu pengesahan cakupan sebelum menutup K03. |
| R04 | Posttest terjadwal tetap boleh untuk peserta belum selesai | Hlm. 30 menyebut posttest setelah seluruh subkonsep selesai | Usulan gate baru memerlukan definisi selesai, terutama ADVANCED_WITH_SUPPORT/UNMASTERED dan video bermasalah. Jangan aktifkan gate baru sebelum definisi itu disetujui. AC04/08/21. |
| R05 | Belum ada release guru; konfigurasi fixture per run/fase | Hlm. 24: guru Buka tes/Tutup tes per kelas; siswa mulai sendiri; peneliti mengatur ulang kasus kehilangan data | Tambah release per kelas dan audit. Tentukan apakah Tutup tes mengakhiri attempt aktif atau hanya menolak start baru. Reset karena kehilangan data harus attempt pengganti dengan jejak alasan, bukan menghapus hasil immutable. AC09/13/14. |
| R06 | Import generik mendukung dua versi, tetapi runtime hanya fixture; shuffle semua butir | Hlm. 1–18: dua paket paralel nyata, 15 butir/5 per konsep, pasangan nomor sama; butir 8→9 berurutan | Paket draf disiapkan privat. Implementasi berikutnya harus shuffle kelompok 8–9, mempertahankan nomor sumber/konteks rujukan dan order tersimpan. Kesetaraan kesukaran belum terbukti empiris. AC07. |
| R07 | Opsi tampil dalam urutan sumber; key memakai ID opsi | Hlm. 18: urutan butir dan pilihan jawaban boleh diacak | Izin, bukan kewajiban. Jika diaktifkan, simpan urutan opsi per attempt dan pisahkan label tampilan dari ID; belum ada keputusan eksplisit tentang pengacakan opsi alasan. Jangan mengubah urutan attempt yang sudah berjalan. AC07/14. |
| R08 | PRD lama mengizinkan kunci/pembahasan setelah posttest; UI sekarang belum membuka kunci | Hlm. 21–22: kunci tidak ditampilkan; ringkasan subkonsep setelah seluruh siswa selesai posttest | Pertahankan kunci server-only, tambah gate hasil tingkat kelas. Definisikan penanganan siswa absen, timeout, dan peserta belum mulai agar gate tidak menggantung. Jangan bocorkan label lewat API. AC07/13. |
| R09 | Prioritas target menunggu paket; siklus prediksi–kesimpulan per target | Hlm. 20–21: satu siklus per subkonsep; prioritas hidrostatis 1,2,3,4,5; Pascal 7,6,9,8,10; Archimedes 15,11,12,13,14 | Simpan daftar sebagai konfigurasi draf; satu fokus awal, target lain pada penyelidikan/analisis/kesimpulan/penerapan. Rubrik, sanggahan dan bantuan belum lengkap/tervalidasi. Jangan meloloskan jawaban otomatis. AC01–04/09. |
| R10 | Provisioning hanya CLI developer | Hlm. 31: guru boleh membuat akun siswa kelasnya | Usulan endpoint/UI guru dengan role STUDENT ditetapkan server, scope kelas sendiri, tanpa email pribadi. Kebijakan kode/username dan distribusi password belum ditetapkan; tetap tanpa signup publik. AC13. |
| R11 | Paket materi/video belum diterima | Enam PDF dan empat MP4 lokal sudah diterima; sumber materi tetap PDF; viskositas/tegangan permukaan di luar cakupan (hlm. 24–25) | Inventaris checksum dibuat. Status belum tervalidasi; pemetaan halaman/subkonsep/tahap dan pemetaan video menunggu review. QnA berisi kunci sehingga tidak boleh dimasukkan utuh ke corpus siswa. AC16/17/20. |
| R12 | Belum ada ekspor efektivitas | Hlm. 22–23,31–32: rekap tier, kategori, alasan miskonsepsi dan persentase butir MSC; N-gain terbalik | Ekspor pseudonim dan versi penilaian; jangan menebak penyebut pada data tidak lengkap atau membagi nol saat persentase MSC pretest=0. Definisi analisis/eligibility harus disepakati. AC09/12/13. |

## Ketentuan yang sudah jelas untuk dipertahankan

- Durasi dan jendela tes wajib diisi operator. Tidak menjadikan 45 menit, 55 menit,
  atau catatan tanpa timer sebagai default. Deadline tetap otoritas server; jam browser
  hanya tampilan. Backend existing mendukung min(waktu mulai + durasi, akhir jendela).
- Three-tier wajib sebelum pindah, edit selama waktu, autosave/ack, tanpa tombol pause.
- Kunci, opsi dan kategori tidak dihitung client atau AI. Delapan kombinasi tier
  lengkap pada hlm. 19 cocok dengan implementasi sekarang; yang berubah adalah kasus kosong.
- Tidak ada sumber luar untuk jawaban materi. Ungkapan “sebisa mungkin” tidak menjadi
  izin untuk menambah pengetahuan model/web. Jika bukti PDF tidak cukup, jawab terbatas.
- Validasi mandiri teknis bukan validasi ahli. PDF hlm. 18–19 menyebut Tabel 3.14 sebagai
  skenario uji mandiri, tetapi tabel tersebut belum disertakan lengkap dalam paket ini.
- Video tetap setelah pengamatan dan bukan sumber retrieval. Tidak ada bukti durasi
  menonton hanya dari nama file atau klik tautan. Empat MP4 belum dipetakan resmi.

## Pertentangan yang masih perlu keputusan spesifik

1. R04: apakah siswa dengan kegiatan belum tuntas tetap ikut posttest, atau posttest
   benar-benar diblokir? Definisi tuntas harus mencakup bantuan, UNMASTERED dan video gagal.
2. R05: arti tombol Tutup tes untuk attempt aktif dan prosedur attempt pengganti.
3. R08: siapa termasuk “seluruh siswa selesai”, serta penanganan absen/belum mulai.
4. R09/M04: naskah Pascal hlm. 28 meminta perubahan A2 dan F1, sedangkan M04 mengunci
   F1/A1 per rangkaian. Jangan mengubah kedua variabel dalam rangkaian yang sama diam-diam.
5. Hlm. 30 menyatakan batas bantuan/rubrik belum ditentukan, sedangkan PRD memiliki
   batas 2 klarifikasi/3 petunjuk. Sampai ada revisi eksplisit, jangan menghapus batas lama.
6. Kunci disebut bagian basis pengetahuan pada hlm. 25, namun instruksi keamanan tetap
   memisahkan kunci dari retrieval siswa. Simpan kunci pada domain penilaian saja.

## Pekerjaan yang sudah disiapkan tanpa mengubah metode

- `docs/CONTENT_INVENTORY.json`: ukuran, SHA-256, jenis bahan, status belum tervalidasi,
  published=false untuk 10 file. Ini inventaris penerimaan, bukan indeks retrieval.
- `private-instruments/qna-2026-12-05/pre.json` dan `post.json`: masing-masing 15 butir,
  teks/opsi/kunci sumber, status DRAFT, fixture=false. Bukan data palsu atau paket final.
- `provenance.json` di direktori privat yang sama: checksum sumber/output, halaman,
  pasangan slot, keharusan 8→9, normalisasi tipografi dan blocker aktivasi.
- Paket privat diabaikan Git dan Docker. Raw PDF/video dikecualikan dari konteks Docker
  agar COPY . . tidak membawa seluruh bahan review ke image aplikasi tanpa impor eksplisit.
- Schema Zod existing menerima kedua paket. Kunci dibandingkan dengan tabel PDF hlm. 16.
  Ekstraksi teks seluruh 32 halaman dibaca; halaman kritis dirender untuk review visual.
  Belum review visual penuh semua butir/rumus maupun validasi ahli; transkripsi perlu
  persetujuan pemilik. PDFKit dipakai lokal, tidak menambah dependency aplikasi.

Tidak ada migrasi, import database, aktivasi riset, perubahan scoring, gate posttest,
atau deployment dalam review ini. Jangan mengaktifkan paket asli dengan melabelinya
fixture=true. Runtime draf asli perlu jalur development yang jujur, terpisah dari
fixture sintetis, setelah revisi dan aturan dependensi butir ditangani.

## Urutan implementasi setelah disetujui

1. Selaraskan PRD/DECISIONS dengan ID R yang disetujui; beri versi protokol/scoring baru.
2. Terapkan R01 dengan status kelengkapan terpisah dan regression test hasil lama immutable.
3. Terapkan R06/R07: provenance instrumen, kelompok butir, nomor sumber, urutan tersimpan;
   buka uji draf asli hanya pada run DEVELOPMENT berlabel, tanpa aktivasi RESEARCH.
4. Jadwal/release per kelas dan provisioning guru dengan scope server (R02/R05/R10).
5. Mesin pembelajaran/media/retrieval setelah R04/R09, rubrik dan validasi bahan jelas.
6. Gate hasil dan ekspor (R08/R12), uji terpadu, lalu review kelayakan penelitian.

Persetujuan dapat diberikan dengan menyebut ID, misalnya “setujui R01 dan R06;
R04 tetap mengikuti PRD lama”. Ini memungkinkan implementasi bertahap tanpa menganggap
semua pertanyaan selesai. Daftar ini menunggu persetujuan pengguna, bukan auto-review tool.
