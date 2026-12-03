# Kontrak API FluBot — Tahap 2

Runtime Node.js; health dan login tersedia publik. Tidak ada endpoint seed, upload,
CRUD umum atau aktivasi penelitian. Semua respons aplikasi memakai envelope data/error,
requestId server dan Cache-Control: no-store.

## GET /api/health

Readiness teknis, bukan kelayakan penelitian. Memvalidasi environment, membuka koneksi
PostgreSQL, memeriksa marker mode database dan keberadaan tabel fondasi. Tidak memuat
fixture, menjalankan migrasi atau membuka ResearchRun. Tidak memerlukan autentikasi.

Respons 200:

```json
{"data":{"status":"ok"},"requestId":"UUID-server"}
```

Jika koneksi/schema/mode tidak cocok: 503 tanpa detail internal:

```json
{"error":{"code":"SERVICE_UNAVAILABLE","message":"Layanan belum tersedia."},"requestId":"UUID-server"}
```

Environment invalid menggagalkan startup Node. Bila environment menjadi invalid pada
saat request, health juga mengembalikan 503. Tidak ada hostname, port, URL koneksi,
credential, versi server, nama tabel, SQL atau stack pada respons maupun log error HTTP.

Setiap respons handler menggunakan `Cache-Control: no-store` dan `X-Request-ID` yang
sama dengan body. ID dibuat server untuk setiap request; header ID kiriman client
selalu diabaikan. Header/ID bukan bukti izin. Method lain pada `/api/health` mengikuti
405 bawaan Next.js (HEAD dapat mengikuti GET); envelope khusus hanya dijamin untuk GET.
Tidak ada CORS lintas-origin yang dibuka.

## GET /api/dashboard — Tahap 3

Sesi wajib; tanpa sesi 401. Role diambil dari akun server, bukan query atau header.
Response `{data,requestId}`, no-store. Tidak menerima pilihan role, kelas atau siswa.

Siswa: `{role:"STUDENT",memberships:[{id,classCode,runCode,fixture,startedAt,endedAt,learningProgress:null}]}`.
Hanya enrollment pemilik sesi. Timestamp milik sesi partisipasi, bukan progres tes.
`null` berarti belum tersedia, bukan 0%. Tidak mengirim kelompok, diagnosis/kategori,
kunci, jawaban, raw record atau agregat kelas. DTO dibuat melalui explicit projection.

Guru/peneliti: `{role,classrooms:[{id,code,runCode,fixture,participants}],participantCount,runs}`.
Guru hanya kelas dengan teacherAccountId dirinya; runs kosong. Peneliti seluruh kelas
pada database terkait serta runs `{id,code,status,fixture}`. participantCount adalah siswa
unik yang terdaftar dalam scope, bukan jumlah login atau angka demo. Kelas tanpa siswa
menghasilkan participants=0. Scope kosong menghasilkan array kosong dan hitungan 0.

Read model ini juga dipakai server-rendered dashboard; tidak ada akses DB dari client.
Fitur tes/learning belum tersedia, sehingga tidak menginferensikan hasil pretest atau
rencana dari startedAt/endedAt. Kontrak rencana kegiatan akan ditambahkan setelah data
attempt dan kegiatan server tersedia; kategori dan kunci tetap tidak boleh masuk DTO siswa.

## Auth

| Endpoint | Input / hasil | Penolakan |
| --- | --- | --- |
| POST /api/auth/sign-in/username | JSON strict `{username,password}`; `{data:{redirectTo},requestId}` dan Set-Cookie | 400 input, 401 kredensial/akun tidak aktif, 403 Origin, 429 throttle, 503 library tidak tersedia |
| GET /api/auth/session | Cookie; `{data:{id,username,role,expiresAt},requestId}` | 401 sesi tidak valid/berakhir |
| POST /api/auth/sign-out | Cookie dan Origin; `{data:{signedOut:true},requestId}` dan cookie dihapus | 403 Origin |

Origin POST harus sama persis AUTH_BASE_URL. Body login maksimum 2048 byte, username
ASCII dinormalisasi lowercase. Response tidak mengandung token library, password atau
identifier email internal. Redirect per role: STUDENT `/siswa`, TEACHER `/guru`,
RESEARCHER `/peneliti`. Tidak menerima role atau kelas dari input login.

Semua path/method auth lain ditolak 403, termasuk `/api/auth/sign-up/email`,
`/api/auth/register`, `/api/auth/sign-in/email`, endpoint admin dan get-session bawaan.
Pendaftaran undangan belum tersedia. Rate limit 5/username/menit dan 200 global/menit
menghasilkan 429 RATE_LIMITED dengan Retry-After: 60. Lihat AUTH.md untuk detail sesi.

## GET /api/classes/[id]

Sesi wajib. Siswa: kelas enrollment; guru: kelas milik sendiri; peneliti: semua kelas
dalam database terkait. Data `{id,code,researchRunId}`. Tidak punya sesi: 401; ID tidak
valid, tidak ada, atau di luar scope: 404. Belum ada endpoint pembuatan/perubahan kelas.

## GET /api/accounts/[id]

Sesi wajib. Akun sendiri, guru untuk siswa dalam kelasnya, atau peneliti.
Data `{id,username,role}`. Tidak punya sesi: 401; tidak ada/di luar scope/ID invalid: 404.
Role dan enabled dibaca ulang dari database, tidak dari header client atau cookie cache.
Method non-GET pada dua route read mengikuti 405 Next.js (HEAD dapat mengikuti GET).

## /api/* lainnya dan error

Catch-all tetap menolak semua method dengan 401 AUTHENTICATION_REQUIRED, bahkan bila
client membawa cookie. Contoh `/api/seed`, `/api/accounts`, `/api/research-runs`.
Route spesifik wajib mempunyai policy sendiri. Error terstruktur:

```json
{"error":{"code":"AUTHENTICATION_REQUIRED","message":"Autentikasi diperlukan."},"requestId":"UUID-server"}
```

Error tak terduga di wrapper menjadi 500 INTERNAL_ERROR tanpa SQL/stack/credential;
readiness gagal menjadi 503 SERVICE_UNAVAILABLE. Log hanya event, requestId dan code.
HEAD tidak mengandung body. Jangan memperlakukan header request ID sebagai bukti izin.

## Pola implementasi

`Route Handler → wrapper request ID/error → identitas server → service/policy → DB`.
Health merupakan pengecualian publik dengan output minimum. Policy deny-all lama hanya
untuk route belum diimplementasikan. Provisioning adalah CLI operator, bukan endpoint.
Mutasi fitur berikutnya memerlukan input, scope, revision/idempotency dan transaksi
sesuai use-case. Belum ada penerimaan nilai atau transisi penelitian dari client.
