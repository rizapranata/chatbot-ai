# Protokol disahkan dan kesiapan aktivasi

Pembaruan: 18 Desember 2026, Asia/Jakarta.

Rubrik data pengamatan telah diterima di `docs/materi/RUBRIK_PENILAIAN.md`.
Analisis, pemeriksa numerik A1–C4, cara menjalankan CLI dan batas integrasinya
tersedia di [OBSERVATION_RUBRIC.md](OBSERVATION_RUBRIC.md). Dokumen ini tidak lagi
dianggap belum tersedia; persetujuan lisan pembimbing telah diterima sesuai laporan pemilik.
Ketersediaan isi rubrik tetap dibedakan dari keberhasilan implementasi.

## Keputusan aktif

Pemilik telah mengesahkan `docs/JAWABAN_KONFIRMASI.MD` menggantikan ketentuan
PRD/DECISIONS aktif yang bertentangan, serta mengarahkan penyelesaian menuju
RESEARCH. Persetujuan aturan tidak perlu diminta kembali. Versi implementasi:
`confirmation-2026-12-15`. Run lama tidak dikonversi diam-diam; run baru menyimpan
versi protokol dan attempt menyimpan seed serta urutan opsi yang tidak dapat diubah.

Pernyataan lama bahwa seluruh K01–K07 masih menunggu keputusan adalah riwayat
sebelum pengesahan, bukan status keputusan saat ini. Bukti Tahap 11 tetap merupakan
hasil kode sebelum perubahan protokol ini, bukan bukti kelulusan versi baru.

| Pokok | Keputusan yang berlaku | Pekerjaan/bukti tersisa |
| --- | --- | --- |
| K01 bantuan dan pengulangan | 2 klarifikasi, 3 petunjuk, 1 jawab ulang; restart teknis 1/subkonsep oleh guru, riwayat/budget tetap | Implementasi mesin pembelajaran non-fixture dan uji batas |
| K02 keyakinan | Tidak diinferensikan AI; SC gagal tetap SC; pembanding kesalahan teknis pada prediksi MSC FP/FN | Evaluator dan uji kasus rubrik |
| K03 kelompok | Eksperimen saja, mengikuti pernyataan eksplisit bagian 11; sebutan kontrol di bagian lain dianggap sisa redaksi | API dan trigger DB sudah menolak CONTROL untuk protokol baru |
| K04 tes/pertemuan | PRE/POST 45 menit sejak mulai; 3 pertemuan 2×45 menit; kelanjutan P3 maks. 20 menit; POST sesuai jadwal meski learning belum selesai; acak butir/opsi tersimpan, 8→9 tetap berurutan | Backend teruji; PRE browser teruji, POST browser versi baru belum diuji ulang |
| K05 bahan | Paket remediasi telah disediakan; prioritas hidro 1,2,3,4,5; Pascal 7,6,9,8,10; Archimedes 15,11,12,13,14 | Persetujuan lisan dosen pembimbing diterima berdasarkan laporan pemilik; pencatatan versi tetap diperlukan tanpa mengarang laporan empiris |
| Video | 4 MP4 lokal, opsional sesudah POST; tidak menjadi syarat atau bukti penyelesaian | Endpoint autentikasi/range teruji dengan byte sintetis; pemutaran berkas aktual belum teruji |
| M04/Pascal | A1 5–20 cm²; F1 10–100 N; A2 20–200 cm²; default A1=10, F1=50; ≥3 A2 berbeda; F1/A1 terkunci per batch; tekanan N/cm² | Integrasi simulator dan validasi hasil pengamatan pada jalur non-fixture |
| K06 kapasitas | Target operasional 40, jaringan sekolah; Ollama lokal | Bukti lama 35 pengguna web + inferensi terpisah tersedia; 40 pengguna pada jaringan/hardware tujuan belum diuji |
| K07 retensi/AI | 5 tahun setelah tesis disahkan; backup harian dan ekspor per pertemuan ke salinan terpisah; evaluator gagal menunggu/retry, tanpa auto-pass | Otomasi backup, tanggal acuan retensi dan pemulihan operasional; evaluator non-fixture |
| Hasil dan analisis | Siswa hanya melihat terkirim; guru/peneliti setelah Kumpulkan semua; data tidak dibuang karena learning/media belum selesai | Privasi hasil siswa diterapkan; gate Kumpulkan semua dan ekspor analisis belum selesai |

## Implementasi dan verifikasi putaran ini

- Migrasi `0012_ancient_mystique.sql`: versi protokol, seed/urutan opsi, jendela P2/P3,
  pin immutable, pembatasan enrollment eksperimen. Dijalankan hanya di DB tes.
- Durasi 2.700 detik wajib untuk konfigurasi protokol baru; seed server tersimpan
  dan tidak dikirim ke siswa; urutan tetap sama setelah akses ulang.
- Jendela P2/P3 eksplisit; interval malam tidak writable; draft/revisi tetap utuh.
- Hasil/kunci POST dan rencana diagnosis final tidak dikirim ke siswa protokol baru.
- Video opsional hanya dapat diakses pemilik POST yang sudah ditutup. Path tetap,
  storage privat, symlink ditolak, dukungan GET/HEAD dan byte range.
- Autosave mempertahankan pilihan yang berubah saat request sebelumnya berjalan;
  pilihan tetap dapat diedit saat save, navigasi tetap menunggu konfirmasi server.
- Readiness DB menggunakan katalog `pg_attribute` untuk pemeriksaan kolom.

Tes domain: **91/91 lulus**. Integrasi protokol: **5/5 lulus** pada DB kosong
`flubot_test_protocol`. Regresi assessment: **13/13 lulus** pada DB kosong berbeda;
timeout Tahap 11 tidak muncul pada putaran ini. Typecheck awal perubahan lulus.
Build produksi Docker akhir, typecheck, lint dan whitespace lulus. Pengulangan domain
bersamaan build sempat 90/91 (ekstraksi PDF melewati 5.000 ms); setelah build selesai
lulus 91/91 tanpa mengubah timeout. Kegagalan awal tetap disimpan.

Browser Chromium pada image akhir: login, edit jawaban/alasan/keyakinan saat
respons autosave ditunda 900 ms, reload dengan pilihan terbaru tetap utuh, PRE
15/15, submit dan reload status final lulus. Respons final berisi 0 butir, 0 rencana
dan tanpa jawaban tersimpan. POST browser, codec MP4 aktual, beban 35/40 pengguna,
Ollama, restart dan backup/restore belum diuji ulang setelah migrasi 0012.
Bukti dan checksum sumber: [manifest](evidence/research-protocol/manifest.json);
log lengkap dan screenshot berada di direktori bukti yang sama.
Tes menggunakan bahan sintetis; tidak mengesahkan validitas instrumen atau
menunjukkan kelulusan delapan tahap pembelajaran penelitian.

## Video lokal dan reproduksi

Atur `VIDEO_STORAGE_DIR` ke direktori privat di luar `public/` yang dapat dibaca
proses aplikasi. Nama berkas harus persis:

```text
Tekanan.MP4
Tekanan hidrostatis .MP4
Hukum Pascal.MP4
Hukum Archimedes.MP4
```

Untuk Docker, mount direktori tersebut read-only dan set `VIDEO_STORAGE_DIR`
pada service app melalui override lokal. Berkas tidak dibundel ke image. Tidak ada
perubahan Compose atau deploy otomatis. Video hilang/tidak bisa diputar ditampilkan
sebagai tidak tersedia dan tidak menahan pengumpulan tes. Tes byte-range sintetis
tidak membuktikan codec/kompatibilitas berkas MP4 aktual.

Perintah pengujian: `pnpm test`, `pnpm typecheck`, `pnpm lint`, serta
`pnpm test:research-protocol` dengan `APP_MODE=DEVELOPMENT` dan `DATABASE_URL`
menuju database lokal **kosong** bernama `flubot_test_*`. Jalankan regresi assessment
di database kosong lain melalui `pnpm test:assessment`. Jangan memakai DB penelitian.

## Hambatan aktivasi nyata

**RESEARCH belum aktif.** Izin pemilik sudah ada; hambatannya bukan permintaan
pengesahan ulang. Jalur runtime masih membatasi mode DEVELOPMENT/run DRAFT.
Evaluator dan transisi penuh non-fixture masih UNAVAILABLE/UNASSESSABLE. Perlu
menyelesaikan mesin pembelajaran sesuai paket, lifecycle aktivasi, kontrol guru,
dan verifikasi end-to-end sebelum alur ini dapat dipakai untuk pengambilan data.

Persetujuan lisan dosen pembimbing telah dilaporkan pemilik dan diterima sebagai
dasar persetujuan bahan; dokumen tertulis tambahan tidak lagi menjadi hambatan.
Catatan dan checksum: [ORAL_SUPERVISOR_APPROVAL.md](ORAL_SUPERVISOR_APPROVAL.md).
Hambatan yang tersisa adalah implementasi dan verifikasi teknis, bukan permintaan
pengesahan ulang atau pengunggahan bukti tertulis.
