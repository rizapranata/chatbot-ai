# Persetujuan lisan pembimbing yang dilaporkan pemilik

Dicatat 18 Desember 2026 (Asia/Jakarta), berdasarkan pernyataan langsung pemilik
aplikasi dalam percakapan: materi pendukung telah disahkan/tervalidasi secara
lisan oleh dosen pembimbing, dan pemilik meminta penyelesaian menuju RESEARCH.

Dasar persetujuan: **ORAL_SUPERVISOR**, dilaporkan oleh pemilik aplikasi. Nama
pembimbing, tanggal pelaksanaan validasi, tanda tangan, laporan statistik dan
sertifikat tertulis tidak diberikan dan tidak direka. Tanggal di atas adalah
tanggal pencatatan pernyataan, bukan tanggal pelaksanaan validasi.

Pernyataan ini diterima sebagai dasar persetujuan bahan. Dokumen tertulis tambahan
tidak lagi menjadi syarat buatan aplikasi untuk melanjutkan pekerjaan. Ketersediaan
bahan, persetujuan pengguna, dan keberhasilan teknis tetap dicatat terpisah.

Daftar checksum bahan yang tersedia saat pernyataan dicatat ada di
[evidence/oral-approval/materials.json](evidence/oral-approval/materials.json).
Daftar tersebut merupakan inventaris versi berkas, bukan hasil penilaian ahli
independen oleh asisten. Bahan yang berubah setelahnya tidak otomatis mewarisi
checksum persetujuan versi lama.

Untuk instrumen, kontrak aplikasi kini dapat menerima persetujuan lisan yang
secara eksplisit diikat ke checksum isi soal, pilihan, kunci, dan metadata sumber.
Jalur laporan empiris lama tetap tersedia. Tidak ada nilai Aiken V, KR-20, jumlah
validator, atau ukuran sampel yang dibuat untuk memenuhi format lama.

**Status operasional:** pencatatan persetujuan ini tidak mengubah APP_MODE,
database_environment, atau status run. Aktivasi yang berfungsi masih memerlukan
penyelesaian dan pengujian jalur pembelajaran non-fixture serta lifecycle RESEARCH.
Tidak ada klaim bahwa aplikasi sudah aktif hanya karena persetujuan sudah dicatat.

## Hasil implementasi

Versi PRE dan POST 3 dengan dasar `ORAL_SUPERVISOR` telah disiapkan di direktori
privat `private-instruments/oral-approval-2026-12-18/`; berkas sumber versi lama
tidak ditimpa. Belum diimpor ke database operasional atau dilekatkan ke run aktif.
Checksum isi terikat pada soal/pilihan/kunci/metadata; perubahan isi membatalkan
kecocokan persetujuan. Label siswa membedakan persetujuan lisan dari jalur
laporan empiris.

Domain 111/111 dan typecheck lulus. Lint tanpa error dengan satu warning existing
pada script bukti browser. Kegagalan awal canonical checksum dan hasil perbaikannya
disimpan di [bukti](evidence/oral-approval/verification.json).
