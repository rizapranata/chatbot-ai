# Kontrak API FluBot — Tahap 4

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
Tahap 4 menambahkan `assessments` (daftar tes milik siswa) dan `plans` (rencana per
enrollment dari hasil pretest final). Rencana berisi kegiatan tanpa kategori/kunci.
Progres learning tetap null sampai mesin kegiatan tersedia, bukan dari timestamp sesi.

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

## Assessment — Tahap 4

Sesi STUDENT wajib (401 tanpa sesi, 403 peran lain). Akses hanya enrollment/attempt
pemilik sesi; ID di luar scope 404. Mode RESEARCH 409 ASSESSMENT_BLOCKED sampai
bahan/protokol tersedia. GET juga memeriksa deadline dan dapat memfinalisasi attempt.
POST/PATCH wajib Origin yang sama AUTH_BASE_URL, application/json, maksimum 8192 byte.

| Method/path | Input / hasil `data` |
| --- | --- |
| GET /api/assessments | Array `{enrollmentId,classCode,runCode,phase,attemptId,status,ready,reason}` |
| GET /api/assessments?id=UUID | AttemptView milik siswa, setelah pemeriksaan deadline |
| POST /api/assessments | `{enrollmentId,phase:"PRE" atau "POST"}` → start/resume AttemptView |
| PATCH /api/assessments?id=UUID | Salah satu command berikut → AttemptView dengan ack revision |

Command strict:

```json
{"action":"save","revision":0,"itemId":"slot-1","response":{"answer":"a","reason":null,"confident":null}}
```

```json
{"action":"navigate","revision":1,"index":1}
```

```json
{"action":"submit","revision":30}
```

Index 0–14; save hanya untuk butir aktif. Navigate keluar butir membutuhkan tiga tier
lengkap; submit semua butir lengkap. Revision usang 409 REVISION_CONFLICT; tidak lengkap
422 INCOMPLETE_RESPONSE; opsi/input tak valid 400 INVALID_INPUT; konfigurasi belum siap
409 ASSESSMENT_BLOCKED. Setelah final, command tidak bermutasi dan mengembalikan hasil
final (200), termasuk autosave terlambat; client wajib memeriksa status sebelum ack UI.

AttemptView: `{id,phase,status,revision,deadline,serverNow,currentIndex,fixture,
instrumentStatus,items,responses,plan}`. `status` OPEN/SUBMITTED/TIMED_OUT. Item hanya
`{id,prompt,answers:[{id,text}],reasons:[{id,text}]}`. Responses adalah map ID butir ke
tiga tier. Setelah final items=[] dan responses={}. Plan `{concept,title,activity,
available:false}` tidak mengandung kategori, subtype, skor atau kunci. Tidak ada
endpoint API impor/validasi/configuration/release guru pada tahap ini.

## Adendum R01/R06

AttemptView items menambah `sourceNumber?:number` dan
`reference?:{sourceNumber:number,prompt:string}` untuk konteks nomor sumber.
Tidak ada key, completeness, scoringVersion, provenance/checksum atau kategori pada DTO siswa.
Schema/import dan konfigurasi hanya CLI: allowOwnerDraft=true memungkinkan draf asli
dengan form metadata diuji pada run/enrollment fixture DEVELOPMENT. Tidak membuka API
CRUD/configuration atau akses RESEARCH. Versi scoring dipilih/disimpan server saat start,
bukan request client; command yang mengirim field tambahan tetap ditolak.

## Pembelajaran — Tahap 5 (DEVELOPMENT fixture saja)

Semua endpoint memakai sesi STUDENT, no-store, request ID dan envelope/error existing.
RESEARCH, akun/run/enrollment non-fixture, kelompok CONTROL, pretest asli tanpa
paket target/rubrik, atau konfigurasi belum tersedia: 409 LEARNING_BLOCKED.
Tidak ada endpoint evaluator, restart, set-stage, CRUD hasil atau perubahan jalur.

| Method | Path | Input / hasil |
| --- | --- | --- |
| GET | /api/learning | Daftar enrollment milik siswa (id, kode kelas); bukan jaminan dapat dimulai |
| POST | /api/learning | `{enrollmentId}`; mulai sekali atau resume sesi existing |
| GET | /api/learning?id=UUID | DTO sesi milik siswa; jadwal tutup menjadi hanya-baca |
| PATCH | /api/learning?id=UUID | `{action:"save"\|"submit",commandId:UUID,revision,questionId,evidence}` |

POST/PATCH memerlukan Origin yang cocok, body maksimum 8 KiB dan schema strict.
Evidence hanya field tahap dari kontrak `src/features/learning/contracts.ts`;
observations adalah `{x,y,unitX,unitY}[]` maksimum 30. Tidak menerima role, stage,
category, confident, evaluation, videoCompleted atau hasil nilai dari client.

Save menyimpan draft tanpa evaluasi; submit mengevaluasi fixture di server dan
memutuskan transisi. Ack berisi revisi baru. Revision/questionId usang atau commandId
sama dengan payload berbeda: 409 REVISION_CONFLICT. Retry identik idempotent,
mengembalikan state terkini. Sesi final atau jadwal tertutup tidak menerima tulisan.
401 tanpa sesi, 403 peran/Origin salah, 404 sesi bukan miliknya, 400 input invalid.

DTO whitelist: id, revision, fixture, writable, status aktivitas, concept (nama),
stage, targetNumber, questionId, prompt, fields, draft, feedback, clarifications,
hints, explanationShown dan history. Tidak menyertakan hasil tes, kategori/jalur,
penguasaan, kunci, plan internal maupun evaluasi mentah. Riwayat maksimal 100 kiriman;
event lengkap tetap disimpan server. Tidak tersedia klaim video selesai dari browser.
Detail gate dan alur uji: [LEARNING.md](LEARNING.md).

### Tahap 6: aksi media pada sesi belajar

PATCH learning juga menerima strict `{action:"media",revision,commandId,questionId,
media:{kind,...}}`. Jenis/field: configure(f1,a1), manual-configure(control),
area(a2), record, manual-record(x,y,unitX,unitY), pump, lower, reset, seal,
link-opened, playback(position), media-failed(resource:simulation|video).
Role, ownership, Origin, jadwal dan locking sama dengan aksi pembelajaran.
Semua aksi terbatas INVESTIGATION. Client tidak dapat mengirim nilai hasil,
config/batch ID, status completed atau memilih tahap.

DTO menambah `investigation` (null di tahap lain): batch aktif, archiveCount,
reading hasil server, tautan PhET, video setelah seal dan status fallback false.
Arsip lengkap tetap server. State/event menyimpan config/version/units/timestamps.
Video configured native harus mempunyai durasi sumber eksplisit; server memeriksa
coverage berurutan + waktu, external tidak bisa melaporkan playback selesai.
Submit investigation memakai evidence `{}` dan hanya lolos dengan bukti batch
server lengkap. Save/submit observasi generik lama ditolak, bukan jalur bypass.
Detail: [INVESTIGATION.md](INVESTIGATION.md).

## POST /api/materials/search — Tahap 7

Memerlukan sesi aktif dan Origin aplikasi. Body ketat:
`{ "runId": "UUID", "query": "teks", "concept": "HYDROSTATIC", "stage": "ANALYSIS" }`.
Concept/stage mengikuti enum domain; client tidak dapat memilih indeks atau versi.
Guru dibatasi run kelasnya; siswa dibatasi subkonsep/tahap sesi pembelajaran server
(ANALYSIS, CONCLUSION, REFLECTION, APPLICATION). Peneliti memakai cakupan existing.

Envelope data berisi `status: NO_CORPUS | NO_MATCH | FOUND`, `hits`, dan `indexId`
jika indeks tersedia. Hit hanya chunkId, documentId, title, version, page, text,
score. Tidak ada generasi jawaban. Audit privat menyimpan query, konteks dan referensi
hasil. 400 input invalid; 401 tanpa sesi; 403 akses/tahap/Origin ditolak; 404 run
hilang; 503 embeddings gagal atau model/dimensi berbeda. Semua respons no-store
serta request ID. Impor, review, publikasi dan binding hanya CLI, bukan API guru.

## Dialog Sokratik — Tahap 8

`GET /api/dialogue?sessionId=UUID`: 50 giliran terakhir milik siswa, urutan waktu.
`POST /api/dialogue`: body ketat `{sessionId, commandId, revision, message}`;
message 1–1500 karakter. Respons 200 adalah ack QUEUED atau hasil command yang sama,
bukan tanda jawaban model sudah diterima. Poll GET untuk status berikutnya.
`DELETE /api/dialogue`: `{sessionId, commandId}` membatalkan QUEUED/RUNNING secara
persisten; pengulangan aman. Client tidak menentukan role, tahap, sumber, nilai atau model.

Semua membutuhkan sesi server, kepemilikan sesi belajar dan mode DEVELOPMENT.
POST/DELETE memerlukan Origin aplikasi. Jadwal, revisi, tahap dan kuota diputuskan
server. 401 tanpa sesi, 403 role/Origin, 404 sesi bukan miliknya, 409 jadwal/revisi/
kuota klarifikasi, 429 antrean penuh/pending sesi/rate limit, 400 input invalid.
Replay commandId+body yang sama tidak menggandakan jawaban atau bantuan.

DTO hanya id, commandId, message, status, reply, mode, createdAt, fixture dan
assessment=UNASSESSABLE. Status QUEUED/RUNNING/DONE/CANCELLED/STALE/EXPIRED.
Reply null sebelum selesai atau ketika respons terlambat. Tidak ada raw model output,
source text, kategori tes, penguasaan, rubrik atau auth session ID. Envelope requestId
serta no-store mengikuti kontrak existing. Config/audit lengkap hanya di server;
CLI pengaturan naskah: [DIALOGUE.md](DIALOGUE.md).

## Tahap 9: jadwal, hasil posttest, followup

Semua endpoint memakai sesi server, response envelope `{data,requestId}`, no-store,
dan error terstruktur existing. Mutasi memeriksa Origin; input tambahan ditolak.

| Endpoint | Metode | Kontrak / izin |
|---|---|---|
| `/api/posttest-schedules` | GET | Guru: kelas sendiri; peneliti: cakupan database. Daftar konfigurasi dan release kelas. Siswa 403. |
| `/api/posttest-schedules` | POST | `{classId,opensAt,closesAt}` ISO timestamp ber-offset. Dalam rentang konfigurasi POST. Release immutable; request identik idempotent; perubahan 409. |
| `/api/assessments` | POST | Existing `{enrollmentId,phase:"POST"}`; pretest final + release kelas aktif. Tidak mensyaratkan completion/video. Order/deadline dan treatment snapshot tersimpan. |
| `/api/posttest-results?id=…` | GET | Hanya pemilik posttest final. Ringkasan, treatmentComplete (null untuk attempt lama), pembahasan yang tersedia, status kegiatan tanpa label kategori. Tes OPEN ditolak. |
| `/api/followups` | POST | `{posttestId,concept,activityAcknowledged:true}`. Hanya pemilik, MSC server, paket alternatif tersedia. Satu attempt per posttest/subkonsep, termasuk timeout. |
| `/api/followups?id=…` | GET/PATCH | Pemilik; command save/navigate/submit sama dengan mesin tes, tetapi tepat 2 item. Navigasi di luar item ditolak. Revision/ack, transaksi, deadline, auto-final worker. |

DTO AttemptView menambah `treatmentComplete?: boolean` pada posttest baru; hasil
utama, snapshot, order dan deadline immutable. Field tersebut bukan syarat akses.
Kunci tidak muncul pada attempt OPEN; teks jawaban/alasan benar hanya muncul pada
hasil final untuk item yang punya pembahasan approved. Tidak ada hasil mentah atau
key alternatif pada payload evaluasi followup. Hasil followup berada pada tabel
`followup_attempts`, tidak pernah ditulis kembali ke `assessment_attempts`.

Paket konten melalui CLI developer `posttest:content` saja. `posttest_packages`
dan `posttest_releases` immutable. Konten hanya kutipan sumber terbit pada indeks
run; tidak ada generasi AI. RESEARCH masih gagal tertutup termasuk K03.
