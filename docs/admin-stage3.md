# Tahap 3 — Layanan dan API akun Admin

Implementasi 28 Desember 2026. UI formulir akun tetap tahap berikutnya.

## API

Semua endpoint memerlukan sesi ADMIN. Mutasi wajib JSON dengan Origin aplikasi yang tepat. Respons `no-store`, input strict dan ukuran body dibatasi. Tidak ada endpoint sign-up publik baru.

| Endpoint | Input / hasil |
| --- | --- |
| `GET /api/admin/accounts?q=&page=1` | Cari nama/username; 20 akun per halaman, `hasMore` |
| `POST /api/admin/accounts` | Guru: `role: TEACHER`, `name`, `username`, `password`; siswa: `role: STUDENT` dengan tambahan `classId` |
| `GET /api/admin/accounts/:id` | ID, nama, username, role, enabled, fixture, createdAt |
| `PATCH /api/admin/accounts/:id` | `{action: "disable"}` atau `{action: "reset-password", password}` |

Mutasi sukses hanya mengembalikan `{id}` dalam envelope `data`. Target hanya siswa/guru, termasuk akun nonaktif pada daftar/detail. Tidak tersedia hard delete, promosi role, re-enable, atau pemindahan enrollment. Username dinormalisasi dengan kontrak login yang sama; duplikasi menghasilkan 409 tanpa mengganti akun lama. Password 12–128 karakter, tidak di-trim.

## Transaksi dan keanggotaan

- Nama disimpan pada `auth_user.name`. Hash memakai `hashPassword` dari Better Auth, dengan format kredensial yang sama dengan login aplikasi. Tidak memanggil provisioning DEVELOPMENT atau membuka sign-up.
- Profil, kredensial, akun domain, enrollment dan audit menggunakan satu transaksi Drizzle/PostgreSQL. Advisory lock provisioning yang sudah ada menserialisasi username dengan bootstrap/provisioning lama; constraint unik database tetap berlaku.
- Registrasi membuat akun non-fixture. Kelas/run harus non-fixture, run DRAFT, guru aktif/non-fixture dengan kredensial login. Server menolak grup dari klien dan menentukan EXPERIMENTAL dari protokol `confirmation-2026-12-15`. Protokol lain ditolak sampai aturan penempatan kelompoknya tersedia.
- Tolak pendaftaran jika PRE/pembelajaran/POST sudah dibuka, atau kelas memiliki attempt, learning session, maupun participation record. Jadwal saat ini masih per run; pembatasan jadwal mengikuti cakupan tersebut. Constraint `(account_id, research_run_id)` mempertahankan satu kelas per siswa per pelaksanaan.
- Selama validasi dan insert, transaksi mengambil SHARE lock pada tabel jadwal/partisipasi serta row lock kelas/run/guru. Ini menjaga konsistensi dengan writer lama tanpa merombak semua alur pada tahap ini. Hash dihitung sebelum lock. Konsekuensinya, pendaftaran singkat dapat menunda write aktivitas kelas lain; protokol lock per kelas menyeluruh tetap bagian tahap keanggotaan/jadwal berikutnya. Ini bukan implementasi latch keanggotaan permanen untuk seluruh jalur mutasi lama.
- Reset/disable mengunci akun target, mengubah hash/status, menghapus seluruh sesi target dan menulis audit dalam satu transaksi. Login HTTP menggunakan advisory lock username yang sama sampai penerbitan sesi selesai. Login password lama yang berlomba dengan reset tidak meninggalkan sesi yang berlaku setelah reset. Sesi Admin tidak diganti/dihapus.
- Audit hanya channel ADMIN_UI, actorId Admin, aksi, subjectId, fixture, dan waktu database. Tidak menyimpan nama, password, hash, token, cookie atau request body.

## Penyerahan password

Admin menetapkan password unik melalui input rahasia, lalu menyerahkannya langsung kepada pemilik akun yang identitasnya telah diverifikasi: secara tatap muka atau kanal privat terenkripsi yang disepakati institusi. Jangan kirim lewat grup, log, tiket publik, file akun, atau URL. Transport aplikasi operasional wajib HTTPS sesuai konfigurasi autentikasi RESEARCH.

API tidak mengembalikan password, termasuk pada respons registrasi/reset. Daftar/detail tidak bisa menampilkannya kembali. UI tahap berikutnya wajib memakai input password, tidak menyimpan di local/session storage, dan membersihkan state setelah sukses. Jika password hilang atau penyerahan gagal, lakukan reset baru; tidak ada pemulihan plaintext atau pengiriman pesan otomatis. Tahap ini belum menyediakan alur wajib ganti password pada login pertama.

## Verifikasi

- `pnpm test`: 31 file / 167 pengujian lulus.
- `pnpm test:admin-accounts`: 11 pengujian integrasi PostgreSQL/pgvector pada database kosong sintetis, mencakup akses tanpa login/non-Admin, registrasi dan login nyata, username normalisasi/duplikasi bersamaan, input/grup/kelas tidak sah, guru nonaktif, fixture, kelas terkunci, satu enrollment per run, rollback kegagalan kredensial/domain/enrollment/audit, pagination, detail aman, pencabutan sesi, audit gagal saat reset/disable, sesi Admin tetap aktif, dan reset bersamaan dengan login.
- `pnpm test:admin`: 8 pengujian regresi tahap 2 lulus.
- `pnpm test:auth`: 15 pengujian autentikasi dan scope lulus.
- `pnpm typecheck`, ESLint file berubah, dan `git diff --check`: lulus.
- Suite autentikasi lama diperbaiki konfigurasi alias `@` serta dua ekspektasi dashboard: field konsep sudah tersedia dan nama PASCAL bukan kategori SC.

Database pengujian menggunakan cluster PostgreSQL sementara terpisah karena Docker Desktop gagal merespons. Tidak ada migrasi operasional, deploy, atau commit. Tidak dilakukan build produksi maupun pengujian UI/browser pada tahap layanan/API ini.

## File utama

`src/server/admin/{accounts,http}.ts`, `src/app/api/admin/accounts/{route.ts,[id]/route.ts}`, penguncian login di `src/server/auth/http.ts`, kode error, `tests/admin-accounts.integration.test.ts`, konfigurasi/script tes, serta perbaikan konfigurasi/ekspektasi tes autentikasi lama. Tidak memerlukan perubahan schema atau migrasi baru.
