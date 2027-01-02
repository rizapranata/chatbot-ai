# Ruang Belajar — 1 Januari 2027

Mengikuti alur percakapan wireframe FluBot: satu panel, gelembung jawaban dan bantuan dalam urutan waktu, composer Jawaban/Minta petunjuk, serta Perjalanan konsep dan Target tahap ini.

- Autosave 900 ms berjalan tanpa menonaktifkan input. Versi edit lokal mencegah respons lama menimpa ketikan baru; satu permintaan penyimpanan berjalan pada satu waktu.
- Simpan draft mempertahankan isian. Kirim jawaban mengosongkan draft server setelah pencatatan dalam transaksi yang sama dengan event; riwayat tetap muncul setelah reload. Kegagalan pengiriman mempertahankan isian.
- Draft Pendapat/Alasan lama digabung dengan label tanpa dipotong. Input percakapan menerima hingga 16.000 karakter untuk menampung draft beberapa field lama (masing-masing hingga 4.000 karakter).
- Fixture sintetis mempertahankan field terstruktur untuk evaluator uji. Alat penyelidikan tetap menggunakan aksi media. Jawaban non-fixture tetap belum dinilai dan tidak meloloskan tahap.

Validasi:

- TypeScript dan ESLint pada berkas implementasi serta tes baru: lulus.
- 40 tes unit/UI/domain: lulus.
- 29 tes integrasi learning/development, termasuk submit/replay/reload: lulus. Dijalankan pada database sementara yang dihapus setelah pengujian; tidak mengubah data aplikasi aktif.
- `tests/browser/learning-conversation.js`: lulus untuk draft lama, fokus saat autosave, mengetik saat respons ditahan, simpan draft, gagal kirim, kirim berhasil, riwayat setelah reload, bantuan, hanya-baca, dan overflow seluler.
- Screenshot desktop 1440 px dan seluler 390 px diperiksa. Preview memakai komponen React aktual, adapter Next Link/search params, shell sederhana dan API simulasi. Ini bukan pengujian autentikasi Next.js atau model AI langsung.

Perubahan ini belum membangun ulang atau mengganti container aplikasi aktif.
