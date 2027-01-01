# Tahap 9 — Posttest, hasil dan tindak lanjut

Jalankan dengan **Docker saja**. Tahap ini memakai mesin tes existing (autosave,
revision/ack, batas waktu server, transaksi, worker). Tidak ada paket soal alternatif
atau pembahasan aktual yang dibuat oleh aplikasi atau AI.

## Memperbarui aplikasi

Dari root project, setelah menyimpan pekerjaan:

```sh
docker compose --env-file .env.docker up -d --build --wait
```

Service migrasi menjalankan 0006 bila belum terpasang dan 0007 untuk Tahap 9.
Jangan menjalankan `npm run dev` bersamaan. Database penelitian tidak diaktifkan.
Migrasi tidak mengubah hasil tes lama; snapshot perlakuan attempt lama tetap tidak
tersedia, bukan diisi dengan tebakan.

## Mencoba posttest

1. Siapkan akun, kelas dan enrollment DEVELOPMENT sesuai `AUTH.md`. Siswa harus
   sudah mengumpulkan pretest (atau waktunya habis). Selesai belajar **bukan syarat**.
2. Pengelola mengimpor instrumen dan membuat konfigurasi POST melalui prosedur
   `ASSESSMENT.md`. Gunakan pasangan pre/post yang sesuai; durasi wajib eksplisit.
   Contoh bentuk `private-materials/posttest-config.json` (ganti semua placeholder
   dengan ID dan jadwal yang benar):

   ```json
   {
     "runId": "UUID-RUN-DEVELOPMENT",
     "phase": "POST",
     "instrumentId": "UUID-INSTRUMEN-POST",
     "allowOwnerDraft": true,
     "durationSeconds": 120,
     "opensAt": "2026-12-10T08:00:00+07:00",
     "closesAt": "2026-12-10T09:00:00+07:00"
   }
   ```

   **120 detik hanya contoh uji DEVELOPMENT**, bukan durasi penelitian. Tanggal
   contoh harus diganti dengan jadwal uji Anda. `allowOwnerDraft` hanya untuk draf
   pemilik pada run fixture, bukan bukti validasi penelitian.

   ```sh
   docker compose --env-file .env.docker exec -T app pnpm assessment:configure < ./private-materials/posttest-config.json
   ```

3. Login guru `/guru` atau peneliti `/peneliti`. Bagian **Pembukaan posttest**
   menampilkan kelas dalam cakupan izin. Tetapkan awal/akhir di dalam rentang
   konfigurasi pengelola. Isian memakai zona waktu perangkat; server menyimpan
   timestamp absolut. Guru tidak bisa membuka kelas guru lain.
4. Jadwal yang telah ditetapkan bersifat tetap. Pengulangan request identik aman;
   perubahan jadwal ditolak. Instrumen/durasi juga tetap. Untuk percobaan berbeda,
   buat run DEVELOPMENT baru; jangan mengubah hasil atau jadwal melalui SQL.
5. Siswa membuka `/siswa/tes` pada jadwal tersebut. Posttest belum bisa dimulai
   sebelum guru/peneliti menetapkan pembukaan kelas, termasuk pada konfigurasi POST
   lama. Attempt yang sudah dibuat tetap bisa diakses sesuai deadline tersimpan.
6. Setelah submit/deadline, siswa melihat halaman Perkembangan Konsep dengan
   perbandingan kategori PRETEST → POSTTEST pada tiga konsep. SC menampilkan
   kegiatan selesai, LK penguatan bersama guru, dan MSC remediasi ulang jika
   paket alternatif tersedia. Bahan yang belum tersedia ditandai menunggu.
   Hasil tetap bisa dibuka setelah jadwal tutup, termasuk attempt yang timeout.
   Sesuai permintaan pemilik pada 31 Desember 2026, ringkasan kategori POST juga
   tersedia untuk protokol penelitian; pembatasan hasil PRE mandiri dan kunci
   jawaban/pembahasan protokol penelitian tetap berlaku. Hasil utama tidak diubah
   oleh tindak lanjut. Data PRE yang tidak tersedia ditampilkan apa adanya.

Snapshot `treatment_snapshot.treatment_complete` diambil **saat mulai posttest**.
Nilai true mensyaratkan aktivitas selesai dan seluruh penyelidikan yang diwajibkan
jalurnya memiliki minimal tiga pengamatan berbeda yang telah diselesaikan.
Snapshot baru memakai versi observations-only-v2 tanpa syarat video.
SC tidak diwajibkan penyelidikan. Status mastery bukan syarat completion;
UNMASTERED/ADVANCED_WITH_SUPPORT tidak menghalangi posttest. Tidak ada sesi belajar
berarti false. Batas akhir perlakuan existing tetap mengikuti awal jendela POST
pengelola, walaupun kelas dibuka lebih lambat; release kelas tidak memperpanjang
perlakuan.

## Paket pembahasan/penguatan/alternatif — khusus pengelola teknis

Tanpa paket, UI menampilkan **menunggu konten**. Tidak perlu membuat paket kosong
untuk menjalankan posttest. Paket aktual memerlukan persetujuan ahli, instrumen POST
VALIDATED, dan sumber PDF PUBLISHED terikat indeks run. Fixture berlabel hanya untuk
pengujian, tidak dapat dipakai sebagai validasi aktual.

CLI menerima JSON pada `private-materials/posttest-content.json`:

- `runId`, `instrumentId`, `version`, `fixture`.
- `validation`: `expertApproval`, `approvedAt` (ISO timestamp), `evidenceReference`.
- `discussions`: daftar `{itemId, explanation: {sourceId, text}}`.
- `reinforcement`: daftar `{concept, content: {sourceId, text}}`.
- `alternatives`: daftar `{concept, phenomenon: {sourceId, text}, activity:
  {sourceId, text}, durationSeconds, items: [...]}`.

`sourceId` adalah ID chunk dari indeks aktif run (hasil pencarian materi Tahap 7),
bukan nama PDF atau URL. `text` harus kutipan persis dari chunk PDF terbit tersebut,
dengan pemetaan subkonsep yang cocok. Kecocokan teks tidak menggantikan review ahli.
Kunci instrumen/evaluasi tetap terpisah dari corpus materi.

Setiap alternatif berisi **tepat dua** item dengan bentuk existing instrumen:
`id`, `concept`, `prompt`, `answers: [{id,text}, ...]`, `reasons: [{id,text}, ...]`,
`key: {answer,reason}`. Keduanya harus untuk satu subkonsep, ID unik, opsi/kunci
valid, dan fenomena/soal berbeda dari tes utama; persetujuan ahli memastikan
perbedaan makna dan kesesuaian indikator. Jangan membuat soal dengan AI.
`concept` memakai HYDROSTATIC, PASCAL atau ARCHIMEDES. Durasi evaluasi alternatif
wajib ditentukan pemilik, terpisah dari durasi POST.

```sh
docker compose --env-file .env.docker exec -T app pnpm posttest:content < ./private-materials/posttest-content.json
```

Satu paket terikat per run dan immutable; impor ulang identik mengembalikan ID sama.
Paket boleh hanya mencakup bagian yang sudah tersedia; bagian lain tetap menunggu.
Untuk koreksi paket gunakan versi dan run DEVELOPMENT baru. Tidak ada upload guru.

MSC dapat membaca fenomena/kegiatan alternatif lalu menyatakan telah mengikuti
kegiatan sebelum memulai evaluasi. Pernyataan ini bukan bukti otomatis penguasaan
atau pengamatan. Waktu mulai tersimpan; evaluasi dua butir hanya satu attempt per
posttest/subkonsep, termasuk bila timeout. Reload/dua tab tidak menambah kesempatan.
LK mendapat teks penguatan bila tersedia, tanpa evaluasi ulang otomatis dan tanpa
perubahan menjadi SC. Hasil tindak lanjut tidak mengganti skor efektivitas utama;
hasil yang belum tuntas diarahkan ke guru.

## Batas dan verifikasi

K03 belum diselesaikan. Tes kontrol dalam DEVELOPMENT mengikuti konfigurasi dan
release kelas, tetapi remediasi kontrol sebelum posttest tetap diblokir. RESEARCH
masih diblokir seluruhnya hingga keputusan akses kontrol dan gate riset disetujui;
flag mode tidak dapat melewati gate tersebut. K01/K02 dan keputusan lain tidak diubah.

Suite unit: `pnpm test`; integrasi khusus: `pnpm test:posttest` pada database test
**kosong** dengan nama `flubot_test_*`, bukan database aplikasi. Suite tersebut
membuat PDF dan embedding sintetis berlabel untuk pengujian, bukan materi tesis.
Browser/mobile serta kapasitas kelas perlu verifikasi manual sebelum pelaksanaan.
