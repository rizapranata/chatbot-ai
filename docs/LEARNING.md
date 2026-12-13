# Mesin pembelajaran — Tahap 5

Pembaruan 10B (13 Desember 2026): jalur non-fixture DEVELOPMENT tersedia dengan
prasyarat dan batas evaluator eksplisit. Lihat [panduan 10B](DEVELOPMENT_NON_FIXTURE.md).
Instruksi fixture di bawah tetap khusus data sintetis; RESEARCH tidak diaktifkan.

Pembaruan Tahap 6: alat, pengamatan dan gate video kini tersedia menurut
[INVESTIGATION.md](INVESTIGATION.md). Video tanpa konfigurasi tetap unavailable.

Status 5 Desember 2026: mesin deterministik dan penyimpanan tersedia untuk uji
DEVELOPMENT berlabel. Belum siap untuk penelitian. Tidak ada AI, sumber materi
baru, atau perubahan hasil tes. K01–K07 tetap terbuka; M04 sementara. Hanya R01/R06
yang telah disetujui; usulan R09 tidak diterapkan.

## Cara mencoba

1. Gunakan database DEVELOPMENT dan akun/enrollment fixture menurut AUTH.md.
   Perbarui aplikasi Docker dengan
   `docker compose --env-file .env.docker up -d --build --wait`.
   Migrasi 0004 dijalankan service migrate. Jangan menghapus volume.
   Native: `pnpm db:migrate`, kemudian `pnpm dev`.
2. Impor instrumen **sintetis** dan konfigurasi PRE menurut ASSESSMENT.md,
   lalu selesaikan pretest. Draf soal asli non-fixture belum dapat dipasangkan
   dengan target/rubrik sintetis, meskipun pretest draf dapat dicoba.
3. Buat `private-instruments/learning-config.json` menggunakan template di bawah.
   Ganti waktu dengan jadwal uji eksplisit yang masih berlaku dan berada pada satu
   tanggal Asia/Jakarta. Akhir harus sesudah awal. Ini bukan durasi penelitian.
4. Konfigurasikan sekali, kemudian buka `/siswa/belajar` sebagai siswa:

```sh
docker compose --env-file .env.docker exec -T app pnpm learning:fixture < private-instruments/learning-config.json
```

```json
{
  "runId": "00000000-0000-4000-8000-000000000004",
  "fixture": true,
  "opensAt": "GANTI-DENGAN-ISO-8601-BESERTA-OFFSET",
  "closesAt": "GANTI-DENGAN-ISO-8601-BESERTA-OFFSET"
}
```

ID tersebut adalah run fixture bawaan; sesuaikan bila enrollment memakai run lain.
Native: `pnpm learning:fixture < private-instruments/learning-config.json`.
Tidak ada seed otomatis. Konfigurasi immutable: mencoba jadwal berbeda memerlukan
run fixture baru; jangan mengedit hasil/progres lama. Jika POST telah dibuka,
aktivitas belajar menjadi hanya-baca. Tidak ada perpanjangan otomatis.

Pilih kelas, lalu mulai/lanjutkan. Isian disimpan otomatis setelah jeda 900 ms;
tunggu revisi/ack sebelum menutup halaman. JSON pengamatan yang belum valid belum
dikirim. Tombol Simpan tersedia. Kirim bukti melakukan evaluasi dan transisi
server. Saat konflik/koneksi gagal, form berhenti dan meminta muat status server;
isian lokal tidak dianggap tersimpan. Resume mempertahankan bantuan dan riwayat.

Evaluator fixture hanya mengenali kosakata uji persis: `keliru`, `lemah`, `ambigu`,
`tidak relevan`. Teks lain yang lengkap dianggap benar **hanya untuk pengujian**;
ini bukan penilaian bahasa alami atau kebenaran fisika. Pada orientasi/prediksi,
`keliru` yang lengkap tetap diterima tanpa koreksi. Isian `sesuai` dapat menguji
alur benar. Angka x 0–10 dan satuan u/v adalah sintetis, bukan rentang tesis.

Jalur refleksi/penerapan dapat selesai dalam UI fixture. Jalur penyelidikan
berhenti setelah pengamatan bila bukti video belum tersedia. Konfigurasi native dan pencatatan
pengamatan Tahap 6 dijelaskan di INVESTIGATION.md. Tidak ada tombol skip/presenter atau klaim video selesai dari client.
Delapan tahap lengkap diuji di domain dengan bukti media sintetis internal.

## Matriks dan pemisahan data

| Tahap | Bukti wajib | Lanjutan normal |
| --- | --- | --- |
| Orientasi | Pendapat dan alasan; tidak wajib benar | Masalah |
| Masalah | Variabel bebas, diamati, pertanyaan | Prediksi |
| Prediksi | Dugaan dan alasan; tidak wajib benar | Penyelidikan |
| Penyelidikan | ≥3 nilai bebas berbeda, satuan, kontrol, rentang; bukti video server | Analisis |
| Analisis | Pola dan perbandingan prediksi | Kesimpulan |
| Kesimpulan | Konsep dan alasan | Prediksi target berikut, atau refleksi |
| Refleksi | Refleksi dan alasan | Penerapan |
| Penerapan | Jawaban dan alasan; maksimum 5 pertanyaan/subkonsep | Pertanyaan berikut, subkonsep berikut, atau selesai |

Urutan hidrostatika → Pascal → Archimedes tetap. SC hanya refleksi/penerapan.
MSC dideduplikasi menurut target, urutan prasyarat → C4 → nomor sumber; orientasi
+masalah sekali, prediksi–kesimpulan per target. LK satu penyelidikan konsep inti
dengan indikator asal disimpan. Pemetaan dan prioritas saat ini sintetis.

- Hasil tes tetap di assessment_attempts; plan adalah snapshot server, tidak
  mengubah kategori/nilai. Tidak ada label SC/MSC/LK atau kunci dalam DTO siswa.
- Aktivitas IN_PROGRESS/COMPLETED/BLOCKED terpisah dari penguasaan
  UNKNOWN/MASTERED/SUPPORTED/UNMASTERED/UNASSESSABLE dan outcome transisi
  PASSED/ADVANCED_WITH_SUPPORT/UNMASTERED/UNASSESSABLE.
- Dua klarifikasi per questionId terpisah dari tiga petunjuk per
  tahap/subkonsep/target. Setelah batas klarifikasi, jawaban memerlukan bantuan
  kelengkapan; penjelasan setelah petunjuk, lalu satu kesempatan menjelaskan ulang.
  Bukti mentah evaluator tetap tersimpan untuk audit. Bantuan tidak dihapus oleh
  jawaban benar kemudian atau resume.
- Setelah bantuan: jawaban keliru lengkap dapat maju WITH_SUPPORT; penerapan
  UNMASTERED; tetap tidak relevan UNASSESSABLE untuk peninjauan. Kekurangan bukti
  struktural tidak diloloskan. Kegagalan jalur penguatan SC diblokir K01/K02,
  tanpa downgrade/restart atau inferensi keyakinan chat.
- Posttest terjadwal tetap boleh diikuti ketika belajar belum selesai/terblokir.
  UI release guru belum tersedia; jadwal fixture melalui CLI yang sudah ada.

## Penyimpanan dan batas modul

`src/server/learning`: plan, evaluator, machine, service, admin, HTTP.
`src/features/learning`: kontrak DTO dan UI. Route Handler hanya adapter.
Tidak menambah dependency. Mesin `stage5-v1`, paket `stage5-synthetic-v1`.

Migrasi 0004 menambah learning_configs (immutable), learning_sessions (snapshot
plan/state/revision), learning_events (append-only). Prediksi lengkap pertama
tersimpan bersama waktu dan tidak dapat ditimpa. Event mencatat evidence,
evaluasi, bantuan dalam state, scope, from/to, outcome, versi evaluator dan waktu.
State final immutable. Seluruh event tetap tersimpan; UI menampilkan 100 kiriman
terakhir. Dashboard penelitian/ekspor review guru akan membaca event pada tahapnya.

Transaksi mengunci enrollment lalu sesi. Revision + questionId mencegah dua tab
menimpa state; commandId dan hash payload mencegah retry menggandakan event.
Retry identik mengembalikan state terbaru, bukan mengevaluasi ulang. Server
memeriksa kepemilikan, role, mode, fixture, kelompok, jadwal dan status.

## Verifikasi dan batas

Jalankan `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm build`.
`pnpm test:learning` memerlukan DATABASE_URL ke database DEVELOPMENT **kosong**
bernama `flubot_test_*`; tes menjalankan migrasi/fixture dan menolak DB terisi.
Jangan arahkan tes ke database aplikasi. `test:auth:http` memakai production build
FLUBOT_VERIFY=1, database kosong lain, dan port 3110 khusus uji.

AC01–04/08–10 diuji pada domain, transaksi dan API, termasuk prediksi salah lengkap,
prioritas rubrik, bantuan, urutan target/subkonsep, outcome berbeda, akses lintas
pemilik/peran, lompatan tahap, restart, keyakinan/klaim evaluator/video dari client,
immutability dan posttest bagi peserta belum selesai. Evaluasi semantik, pengecualian
kesalahan teknis FP/FN, naskah/petunjuk tervalidasi, materi PDF, media/video dan
peninjauan guru operasional belum tersedia. Tidak mengaktifkan pengecualian teknis
secara tebakan atau menghapus target lain. RESEARCH ditolak dengan LEARNING_BLOCKED.

Uji browser nyata (autosave/navigasi keyboard/mobile), beban 35 siswa, image Docker
baru dan Windows belum dilakukan. Smoke HTTP bukan pengganti uji browser.
Tahap berikutnya: media/pengamatan/video Tahap 6 serta paket target/rubrik/naskah
tervalidasi; tetap jangan mengaktifkan penelitian sebelum seluruh gate terpenuhi.
