export type ErrorCode =
  | "USERNAME_CONFLICT"
  | "CLASS_LOCKED"
  | "ACTIVITY_SCHEDULE_INVALID"
  | "ACTIVITY_CONTENT_INVALID"
  | "ACTIVITY_NAME_CONFLICT"
  | "ACTIVITY_EXPIRED"
  | "CLASS_ASSIGNMENT_INVALID"
  | "CLASS_MEMBERSHIP_CONFLICT"
  | "CLASS_GROUP_INVALID"
  | "LEARNING_PRE_REQUIRED"
  | "LEARNING_PACKAGE_REQUIRED"
  | "LEARNING_MEDIA_UNAVAILABLE"
  | "LEARNING_BLOCKED"
  | "ASSESSMENT_BLOCKED"
  | "REVISION_CONFLICT"
  | "INCOMPLETE_RESPONSE"
  | "AUTHENTICATION_REQUIRED"
  | "SERVICE_UNAVAILABLE"
  | "INTERNAL_ERROR"
  | "FORBIDDEN"
  | "INVALID_INPUT"
  | "INVALID_CREDENTIALS"
  | "RATE_LIMITED"
  | "NOT_FOUND";
export class AppError extends Error {
  constructor(
    public readonly code: ErrorCode,
    public readonly status: number,
  ) {
    super(code);
  }
}

const messages: Record<ErrorCode, string> = {
  USERNAME_CONFLICT: "Username sudah digunakan.",
  CLASS_LOCKED: "Keanggotaan kelas terkunci karena kegiatan sudah dimulai atau partisipasi tercatat.",
  ACTIVITY_SCHEDULE_INVALID: "Periksa jadwal: pretest harus dimulai di masa depan, dilanjutkan pembelajaran, lalu posttest. Rentang tes harus cukup untuk durasinya. Protokol yang disetujui memerlukan tes 45 menit, pertemuan pertama maksimal 90 menit dan lanjutan maksimal 20 menit.",
  ACTIVITY_CONTENT_INVALID: "Konfigurasi belum cocok. Periksa pasangan instrumen, izin instrumen draf, paket pembelajaran, materi terbit, serta kecocokan naskah chatbot/tindak lanjut yang disalin.",
  ACTIVITY_NAME_CONFLICT: "Nama kegiatan sudah digunakan. Gunakan nama berbeda untuk pelaksanaan baru.",
  ACTIVITY_EXPIRED: "Pendaftaran kelas untuk jadwal ini sudah ditutup. Periksa halaman Jadwal. Setelah penelitian berakhir, kelas baru akan terhubung ke persiapan penelitian berikutnya.",
  CLASS_ASSIGNMENT_INVALID: "Akun harus aktif, memiliki akses masuk, dan sesuai jenis data pelaksanaan. Muat ulang pilihan akun.",
  CLASS_MEMBERSHIP_CONFLICT: "Siswa sudah berada di kelas lain pada pelaksanaan ini. Tidak ada peserta yang ditambahkan; periksa kembali pilihan Anda.",
  CLASS_GROUP_INVALID: "Protokol pelaksanaan ini hanya menerima kelompok eksperimen.",
  LEARNING_PRE_REQUIRED:
    "Selesaikan PRE dengan versi instrumen yang ditetapkan pada run. Jika sudah selesai, minta pengelola memeriksa kecocokan hasil PRE.",
  LEARNING_PACKAGE_REQUIRED:
    "Paket atau tahap sesi tidak sesuai konfigurasi run. Hubungi pengelola; tahap tidak dapat diloloskan otomatis.",
  LEARNING_MEDIA_UNAVAILABLE:
    "Media non-fixture belum disetujui. Minta pengelola melengkapi konfigurasi media; media demo tidak dapat digunakan.",
  LEARNING_BLOCKED:
    "Kegiatan belum dapat dilanjutkan. Periksa jadwal, hasil pretest, bahan, dan keputusan yang belum tersedia.",
  ASSESSMENT_BLOCKED:
    "Tes belum tersedia. Periksa instrumen, durasi dan jadwal dengan pengelola.",
  REVISION_CONFLICT:
    "Data berubah di tab lain. Muat versi terbaru sebelum melanjutkan.",
  INCOMPLETE_RESPONSE:
    "Lengkapi jawaban, alasan dan keyakinan sebelum melanjutkan.",
  AUTHENTICATION_REQUIRED: "Autentikasi diperlukan.",
  SERVICE_UNAVAILABLE: "Layanan belum tersedia.",
  FORBIDDEN: "Akses tidak diizinkan.",
  INVALID_INPUT: "Periksa isian yang diberikan.",
  INVALID_CREDENTIALS: "Kode pengguna atau kata sandi tidak cocok.",
  RATE_LIMITED: "Terlalu banyak percobaan. Tunggu satu menit lalu coba lagi.",
  NOT_FOUND: "Data tidak ditemukan.",
  INTERNAL_ERROR: "Terjadi kesalahan internal.",
};

export function errorResponse(error: unknown, requestId: string): Response {
  // Drizzle wraps driver errors; inspect only the fixed constraint identifier.
  let cause = error;
  for (let i = 0; i < 4 && cause && typeof cause === "object"; i++) {
    if ("constraint" in cause && cause.constraint === "class_membership_locked") { error = new AppError("CLASS_LOCKED", 409); break; }
    cause = "cause" in cause ? cause.cause : null;
  }
  const known = error instanceof AppError ? error : null;
  const code: ErrorCode = known ? known.code : "INTERNAL_ERROR";
  // Whitelist only. Never serialize SQL, stack, URL, input or driver error text.
  console.error(JSON.stringify({ event: "request_failed", requestId, code }));
  return Response.json(
    { error: { code, message: messages[code] }, requestId },
    {
      status: known ? known.status : 500,
      headers: {
        "X-Request-ID": requestId,
        "Cache-Control": "no-store",
        ...(code === "RATE_LIMITED" ? { "Retry-After": "60" } : {}),
      },
    },
  );
}
