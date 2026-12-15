# Alur non-fixture DEVELOPMENT — 10B

Dukungan ini mempertahankan `APP_MODE=DEVELOPMENT` dan run `DRAFT`. Non-fixture
menandai asal data, bukan izin penelitian atau bukti validasi ahli. Tidak ada
konversi akun, kelas, materi, enrollment, run, hasil atau sesi existing.

**Batas utama:** evaluator semantik belum disetujui. Siswa dapat menjalankan tes,
memulai sesi sesuai hasil pretest, menyimpan/mengirim bukti dan memakai dialog
ketika prasyaratnya tersedia. Pengiriman bukti non-fixture dicatat
`UNASSESSABLE`; tahap, penguasaan, prediksi dan kuota bantuan tidak diubah.
Sesi tetap pada orientasi atau refleksi awal. Seluruh delapan tahap non-fixture
belum dapat dituntaskan. Alat/media non-fixture tidak menerima tindakan; rentang
simulasi fixture tidak dipakai pada peserta non-fixture. Ini bukan penyelesaian
K01–K07/M04 maupun evaluator fallback.

## Persiapan pengelola

Gunakan aplikasi dengan migrasi sampai `0011`. Migrasi `0010` mengganti constraint
fixture-only pada konfigurasi pembelajaran dengan kecocokan flag dan payload.
Migrasi additive `0011` menambah audit provisioning append-only; tidak mengubah
record existing, tidak melakukan backfill, dan tidak membuat akun/run.
Readiness aplikasi mensyaratkan tabel audit tersebut. Seluruh perintah provisioning tetap khusus
operator lokal melalui stdin; tidak ada endpoint pendaftaran atau role baru.

1. Sediakan akun guru baru melalui `pnpm auth:provision < akun-baru.json` dengan
   field existing `username`, `password`, `role: "TEACHER"`, ditambah
   `fixture: false`. Password tidak ditulis ke argumen perintah atau log.
   Field fixture yang tidak diberikan tetap berarti `true` untuk kompatibilitas
   skrip fixture lama. Akun terprovision tidak ditimpa atau di-reset.
2. Buat run/kelas melalui
   `pnpm development:configure class < kelas-baru.json`.
   Input: `runCode`, `classCode`, `teacherAccountId`, `fixture: false`.
   Guru harus aktif, non-fixture, dan sudah memiliki kredensial login. Hasil memuat `runId`, `classId`, status DRAFT.
   Replay pasangan kode yang sama mengembalikan ID yang sama; kelas berbeda
   pemilik/flag ditolak. Tidak ada opsi aktivasi run.
3. Provision akun siswa baru dengan `fixture: false`, `role: "STUDENT"`,
   `classId` hasil langkah sebelumnya dan `group` eksplisit
   (`EXPERIMENTAL` atau `CONTROL`). Akun, enrollment, kelas dan run harus
   kompatibel. Remediasi kontrol tetap ditolak. Akun RESEARCHER non-fixture
   dapat diprovision melalui CLI yang sama, tanpa assignment kelas.
4. Impor instrumen melalui [ASSESSMENT.md](ASSESSMENT.md). Instrumen non-fixture
   DRAFT harus berupa form PRE/POST yang sesuai dan memakai opt-in konfigurasi
   `allowOwnerDraft: true`. VALIDATED hanya boleh memakai bukti validasi sah.
   Instrumen sintetis ditolak pada run non-fixture. Durasi, waktu mulai dan akhir
   **wajib diberikan pengelola**; tidak disediakan nilai default penelitian.
5. Konfigurasikan PRE sebelum paket pembelajaran. Jalankan
   `pnpm development:configure learning < pembelajaran.json`.
   Input tingkat atas: `runId`, `opensAt`, `closesAt`, `package`.
   Jendela pembelajaran harus satu tanggal Asia/Jakarta dan akhir sesudah awal.
   Konfigurasi immutable; retry identik aman, isi berbeda ditolak. Gunakan run
   baru untuk konfigurasi baru, bukan mengedit sesi atau hasil existing.

### Bootstrap operator dan batas kewenangan 10B.2

Keputusan pengguna 13 Desember 2026: **tetap kontrak 10B.1**. Operator adalah
akses mesin/CLI tepercaya, bukan role aplikasi. RESEARCHER hanya memakai
dashboard untuk materi dan bind; TEACHER/STUDENT tidak mendapat endpoint
provisioning. Tidak ada registrasi publik, promosi role, reset sandi, pindah
kelas/guru/group, atau enrollment tambahan lewat reprovision akun berkredensial.

Pada mesin operator yang diizinkan, konfigurasi `APP_MODE=DEVELOPMENT`,
`DATABASE_URL` loopback ke database DEVELOPMENT yang telah diverifikasi,
`AUTH_BASE_URL` sesuai origin aplikasi, dan `AUTH_SECRET` privat. Ikuti prosedur
backup/upgrade sebelum menjalankan `pnpm db:migrate` pada tujuan yang diizinkan.
Jangan memakai seed fixture setelah memasukkan data non-fixture. Implementasi
10B.2 hanya menerapkan migrasi ke database pengujian terisolasi.

Siapkan JSON privat dengan permission `0600` di luar Git; kirim melalui stdin,
bukan argumen shell, URL, atau log. Gunakan sandi unik 12–128 karakter yang
disediakan operator. Bentuk input berikut adalah **template**, bukan akun siap pakai:

```json
{"fixture":false,"username":"<username-guru>","password":"<sandi-unik>","role":"TEACHER"}
```

Jalankan `pnpm auth:provision < /lokasi-privat/guru.json` dan gunakan `id` hasilnya:

```json
{"fixture":false,"runCode":"<kode-run-baru>","classCode":"<kode-kelas>","teacherAccountId":"<id-guru>"}
```

Jalankan `pnpm development:configure class < /lokasi-privat/kelas.json`.
Satu transaksi membuat run DRAFT beserta kelas; kode run existing hanya dipakai
jika non-fixture DRAFT. `runId`/`classId` dikembalikan. Untuk kelas tambahan,
gunakan kode run sama dan kode kelas baru; guru harus ditetapkan eksplisit.
Selanjutnya jalankan `pnpm auth:provision < /lokasi-privat/siswa.json` dengan:

```json
{"fixture":false,"username":"<username-siswa>","password":"<sandi-unik>","role":"STUDENT","classId":"<id-kelas>","group":"EXPERIMENTAL"}
```

Pilih `EXPERIMENTAL` atau `CONTROL` dari assignment yang disetujui; tidak ada
default kelompok. Untuk bootstrap peneliti gunakan input akun dengan
`role: "RESEARCHER"`, `fixture: false`, tanpa classId/group. Login lewat halaman
normal; kredensial tidak otomatis membuat sesi login.

Username dinormalisasi menjadi lowercase/trim dan harus unik. Permintaan akun
yang berulang ditolak tanpa mengubah hash sandi atau assignment. Jangan mengganti
username sekadar mengatasi respons yang hilang: operator memeriksa hasil/audit
terlebih dahulu. Replay kelas identik mengembalikan ID sama; pemilik berbeda
ditolak. Lock transaksi menyerialkan provisioning akun/kelas bersamaan. Kegagalan
membatalkan akun, kredensial, enrollment dan audit dalam transaksi tersebut.

`provisioning_audits` mencatat aksi berhasil `ACCOUNT_PROVISIONED`, `RUN_CREATED`,
`CLASS_CREATED`, waktu, ID subjek, provenance, role/relasi yang relevan, dan kanal
`OPERATOR_CLI`. Replay kelas tidak menggandakan audit. Audit tidak menyimpan
username, password, hash password atau body permintaan. UPDATE/DELETE ditolak.
Kegagalan CLI mengembalikan exit nonzero dengan pesan generik tanpa input;
audit sukses bukan log percobaan gagal atau identitas orang pemegang akses mesin.
Atribusi operator manusia tetap melalui akses/log mesin tepercaya. Audit materi
menggunakan `material_jobs` existing (aktor sesi, command, hasil/status/error).

Langkah 5 Kelola Materi mengurutkan run kompatibel lebih dahulu dan menampilkan
kelas yang memakai indeks bersama. Run fixture, bukan DRAFT, atau sudah terikat
menampilkan alasan dan tidak dapat dikirim lewat tombol bind. Server memeriksa
ulang sebelum antrean dan saat worker berjalan; unique/trigger binding tetap
mencegah penggantian. Replay job/indeks yang sama aman; indeks berbeda ditolak.
Indeks false tidak dapat dipasang ke fixture, dan jalur fixture CLI tetap terpisah.

Field `package`:

| Field | Isi yang harus disediakan |
| --- | --- |
| `fixture` | `false` |
| `version` | Versi eksplisit selain `stage5-synthetic-v1` |
| `evaluator` | `UNAVAILABLE`; tidak ada opsi yang mengesahkan evaluator |
| `reviewReference` | Rujukan peninjauan/asal paket DEVELOPMENT yang nyata; bukan pengganti bukti ahli |
| `targets` | ID target, subkonsep, `itemIds`, prioritas prasyarat, tingkat kognitif, nomor sumber; seluruh butir PRE harus terpetakan tepat satu kali ke konsep yang sama |
| `applicationCount` | Jumlah eksplisit 1–5, cukup untuk target tiap subkonsep; bukan jumlah yang ditentukan aplikasi |
| `range` | `min`, `max`, `unitX`, `unitY` eksplisit dari paket pengelola; tidak mengaktifkan alat non-fixture |
| `prompts` | Peta `questionId` → pertanyaan yang disediakan pengelola; bukan pertanyaan buatan AI |
| `media` | Opsional, format existing; keberadaan konfigurasi tidak membuktikan pemutaran atau membuka tahap |

Enam prompt awal wajib tersedia, yaitu kombinasi `HYDROSTATIC`, `PASCAL`,
`ARCHIMEDES` dengan `shared:ORIENTATION:0` dan `shared:REFLECTION:0`.
Contoh **nama field**, bukan isi materi: `HYDROSTATIC:shared:ORIENTATION:0`.
Pertanyaan/pemetaan/prioritas yang belum tersedia harus disiapkan pihak yang
berwenang; jangan menyalin fixture atau menjadikan `reviewReference` pengesahan ahli.

## Materi dan dialog

Unggah/review/publikasi/indeks/pengaitan melalui Kelola Materi Peneliti menurut
[MATERIALS.md](MATERIALS.md). Pilih run non-fixture baru yang kompatibel. Pengaitan
versi immutable. Materi terikat saja belum membuat dialog siap.

Siapkan konfigurasi `pnpm dialogue:configure < dialog.json` menurut
[DIALOGUE.md](DIALOGUE.md): `fixture: false`, `runId` dan `indexId` terikat,
model/digest lokal, versi naskah, `rubricVersion` sama dengan `package.version`,
reviewer/bukti yang sah, unit pertanyaan dan kutipan sumber yang sesuai.
Jangan mengarang naskah atau bukti validasi untuk membuka tombol. Konfigurator
menolak rubricVersion yang tidak cocok dengan paket pembelajaran non-fixture.

UI dan server memeriksa indeks serta konfigurasi dialog. Tanpa prasyarat, tombol
chat dinonaktifkan dengan alasan. Orientasi/prediksi hanya mendapat pesan proses,
tanpa koreksi konsep. Pada refleksi, respons dipilih dari naskah yang disetujui dan
sumber terikat; output invalid atau sumber tidak cukup tidak diterima. Dialog
memakai maksimum dua klarifikasi dan **tidak menilai atau meloloskan tahap**.
Label fixture dalam DTO/audit mengikuti sesi, tidak selalu `true`.

## Alur siswa dan posttest

Login → `/siswa/tes` → pretest final → `/siswa/belajar` → pilih kelas yang siap.
Kartu kelas menampilkan prasyarat yang belum terpenuhi. Di sesi tersedia status
ack/revisi, proses, error, alasan tindakan dinonaktifkan, serta batas evaluator.
Isian lokal belum tersimpan tidak disebut aman di server. Muat ulang setelah
konflik membuang isian lokal sesuai label tombol. Retry server memakai commandId
+ hash dan revision; hasil tes dan peristiwa tetap immutable.

Pengiriman bukti non-fixture menyimpan bukti dan hasil UNASSESSABLE, bukan
penilaian kata `keliru`/`sesuai` oleh evaluator fixture. Tidak ada lompatan tahap,
restart, perubahan jalur atau override guru. Materi/rubrik belum lengkap tetap
terlihat sebagai hambatan.

POST dikonfigurasi dengan durasi/jadwal eksplisit dan dibuka guru kelasnya atau
peneliti melalui UI existing. PRE harus final, tetapi remediasi selesai bukan
syarat. Snapshot perlakuan tidak lengkap tetap tercatat. Jendela POST konfigurasi
existing menutup penulisan kegiatan; tidak diperpanjang otomatis. Pembahasan dan
followup tetap mengikuti prasyarat konten existing, tidak dihasilkan dari AI;
paket followup non-fixture belum diperluas pada 10B.

## Batas akses siswa — 10B.4

Server memeriksa ulang identitas/enrollment aktif dan konsistensi kelas/run pada
mulai, resume, save/submit, dialog dan retrieval. Sesi belajar harus tetap terikat
pada PRE final dengan versi instrumen konfigurasi run, paket dan rencana awalnya.
Siswa CONTROL tetap dapat mengikuti PRE/POST sesuai jadwal dan release, tetapi
remediasi tidak tersedia bagi kelompok tersebut.

- `LEARNING_PRE_REQUIRED`: selesaikan PRE pada run yang benar; bila sudah final,
  minta operator memeriksa versi instrumen dan hasilnya. Jangan menyalin hasil
  dari run atau siswa lain.
- `LEARNING_PACKAGE_REQUIRED`: minta pengelola memeriksa paket, pasangan instrumen,
  urutan jadwal serta pin sesi. Konfigurasi immutable; tidak ada override tahap.
- `LEARNING_MEDIA_UNAVAILABLE`: media non-fixture belum disetujui. Media demo atau
  penambahan prompt tidak membuka tahap selanjutnya.

Pencatatan awal tidak mensyaratkan model/evaluator tersedia. Dialog memiliki
prasyarat indeks/naskah/sumber tersendiri dan tidak menggantikan evaluator.
`UNASSESSABLE` berarti belum dapat dinilai, bukan salah, lulus, ataupun mastery.
Setelah cutoff POST, sesi belajar yang sah tetap dapat dibaca; penulisan dan
retrieval materi belajar ditutup. Membuka ulang assessment tidak mereset deadline.

## Verifikasi ulang

`pnpm test:development` memerlukan `DATABASE_URL` ke PostgreSQL/pgvector **kosong**
bernama `flubot_test_*`, `APP_MODE=DEVELOPMENT`. Suite menolak database terisi,
menjalankan migrasi, membuat akun/instrumen/PDF sintetis untuk menguji jalur
non-fixture, memakai storage sementara lalu membersihkannya. Bukti review dalam
harness adalah marker tes, bukan validasi ahli penelitian. Model/embedding pada
tes disuntikkan secara sintetis, bukan pengukuran kualitas Ollama aktual.

Hasil pemeriksaan yang benar-benar dijalankan dan batas browser/deployment ada di
[IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md). Jangan menjalankan suite
mutasi pada database aplikasi. Tidak ada migrasi, provisioning atau konfigurasi
terhadap database pengguna yang dijalankan sebagai bagian implementasi 10B.

Uji migrasi additive: `node --import tsx scripts/verify-provisioning-upgrade.ts`
memerlukan database `flubot_test_*` kosong. Harness memakai ledger migrasi
0000–0010, memasukkan relasi dan pin sintetis, lalu membandingkan seluruh baris
existing sesudah 0011 dan replay. Jangan menjalankannya pada database aplikasi.

## Dashboard konfigurasi dan kesiapan — 10B.3

Buka **Konfigurasi & kesiapan** dari navigasi peneliti atau guru:
`/peneliti/konfigurasi` dan `/guru/konfigurasi`. Peneliti melihat semua run
non-fixture dalam database yang diizinkan; guru hanya run dan kelas miliknya.
Siswa tidak mendapat akses. Pilih run lalu gunakan **Periksa ulang** setelah
operator mengimpor konfigurasi. Daftar server memuat prasyarat terpenuhi/belum
terpenuhi, alasan, versi yang diperiksa, referensi validasi, dan langkah perbaikan.
Tidak perlu membuka database atau Developer Tools.

Kewenangan 10B.1 tetap berlaku. Peneliti dapat memilih versi instrumen yang telah
diimpor, memasukkan durasi/jadwal ber-offset dan opt-in DRAFT, lalu mengunduh
berkas untuk operator. Paket pembelajaran asli dapat dipilih dari berkas JSON
untuk melengkapi run/jadwal dan diunduh. Penyusunan ini lokal di browser, **belum
menyimpan konfigurasi**; operator tetap menjalankan CLI existing melalui stdin.
Tidak ada endpoint mutasi konfigurasi ilmiah, editor instrumen, atau hak baru
untuk guru. Bahan yang belum tersedia ditampilkan sebagai dependensi, tidak
diganti dengan contoh. Materi/binding memakai Kelola Materi; release memakai
panel POST existing dengan otorisasi kelas yang sama.

Sebelum PRE baru dapat dimulai, kedua konfigurasi PRE/POST harus tersedia dan
kompatibel: non-fixture, fase sesuai, opt-in DRAFT atau bukti VALIDATED, versi
berbeda, pairId sama, slot/konsep/nomor sumber sama, teks berbeda, dan pengelompokan
nomor sumber 8→9 berurutan. Pemeriksaan yang sama berlaku pada daftar tes,
release POST dan mulai POST, bukan hanya tombol UI. Impor konfigurasi kedua
menolak pasangan salah dan jadwal terbalik. Impor assessment dan learning
mengunci run selama transaksi agar konfigurasi serentak tidak melewati validasi.

Urutan pembukaan yang diperiksa adalah PRE ≤ learning < POST dan PRE < POST.
Jendela dapat tumpang tindih: peserta tetap wajib menyelesaikan PRE sebelum
learning, dan akhir efektif penulisan learning adalah nilai lebih awal antara
akhir learning dan pembukaan konfigurasi POST. Release kelas yang lebih lambat
tidak memperpanjang learning. Ini tidak mensyaratkan kegiatan/evaluator/video
selesai untuk mengikuti POST. Paket learning, pemetaan, enam prompt dan jendela
satu hari Jakarta diperiksa ulang saat menentukan kemampuan menulis evidence.

Readiness dialog run memeriksa naskah bersumber untuk refleksi awal ketiga
subkonsep; readiness sesi memeriksa pertanyaan/tahap aktual. Karena itu satu sesi
bisa memiliki sumber yang cukup sementara cakupan seluruh run belum lengkap.
Tahap terlindungi tetap hanya pesan proses. Model/antrean dan keluaran masih
mengikuti guard worker existing; konfigurasi dialog bukan bukti model sedang
tersedia atau evaluator telah disetujui. Referensi media saja tidak mengaktifkan
media non-fixture. Full learning dan persetujuan penelitian tetap diblokir.

Tidak ada migrasi baru. Trigger immutable existing tetap melindungi instrumen,
assessment/learning/dialogue config, binding dan release; perubahan memerlukan
versi/run baru, bukan mengubah sumber atau menghitung ulang hasil lama. Attempt
existing tetap dapat diakses; konfigurasi lama yang tidak memenuhi pemeriksaan
baru tidak mendapat izin memulai tindakan baru. Seluruh bahan dalam tes adalah
sintetis pada database terisolasi, bukan konfigurasi penelitian.


## Penyediaan dialog — 10B.5

Di dashboard peneliti tersedia **Siapkan naskah dialog untuk operator**: baca JSON
lokal, periksa pin dan pratinjau, lalu unduh. Operator memakai subcommand
`dialogue:configure sources`, `validate`, lalu `import` melalui stdin privat.
Lihat [prosedur, kontrak review bahasa dan batas kualitas](DIALOGUE.md#tahap-10b5--penyiapan-non-fixture-oleh-pengelola).
Naskah Indonesia dan review kesesuaian terhadap sumber wajib dinyatakan; PDF Inggris
boleh dipakai dengan kutipan asli. Pratinjau bukan retrieval/model nyata. Tidak ada
penerjemahan otomatis, aktivasi evaluator atau perubahan hak pengelola.


## Serah terima operasional — 10B.6

Rangkaian konfigurasi sampai POST telah diverifikasi dalam lingkungan terisolasi.
Gunakan [matriks dan prosedur 10B.6](STAGE_10B_HANDOFF.md) untuk memilih suite,
menyiapkan browser sintetis, membedakan actual/stub, menjalankan worker serta
menyimpan bukti. Jangan menjalankan harness pada database aplikasi atau melewati
pemeriksaan database kosong. Build, cold-start model dan suite ber-timeout pendek
sebaiknya dijalankan berurutan pada mesin terbatas; kegagalan tetap dicatat sebelum
memilih pengulangan yang beralasan.

Sesudah impor, periksa kesiapan, login siswa, tunggu ack sebelum reload dan periksa
revision/counter. Retry memakai commandId yang sama; jangan membuat versi/run baru
hanya karena respons belum diterima. Restart worker bukan restart jalur siswa.
Impor/pin/release immutable tidak diperbaiki melalui UPDATE manual. Jika bahan
atau model tidak tersedia, pertahankan pesan keterbatasan dan pencatatan
UNASSESSABLE; jangan memasang provider sintetis untuk pemakaian penelitian.

10B menyediakan jalur DEVELOPMENT terbatas. Evaluator/media/paket seluruh tahap
masih menunggu bahan dan persetujuan, bukan otomatis dibuka oleh selesainya 10B.6.
Masuk uji teknis Tahap 11 tidak mengubah DRAFT menjadi ACTIVE dan tidak menggantikan
validasi ahli, keputusan penelitian, benchmark ataupun backup/restore.
