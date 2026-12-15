export type ErrorCode =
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
  const known = error instanceof AppError;
  const code: ErrorCode = known ? error.code : "INTERNAL_ERROR";
  // Whitelist only. Never serialize SQL, stack, URL, input or driver error text.
  console.error(JSON.stringify({ event: "request_failed", requestId, code }));
  return Response.json(
    { error: { code, message: messages[code] }, requestId },
    {
      status: known ? error.status : 500,
      headers: {
        "X-Request-ID": requestId,
        "Cache-Control": "no-store",
        ...(code === "RATE_LIMITED" ? { "Retry-After": "60" } : {}),
      },
    },
  );
}
