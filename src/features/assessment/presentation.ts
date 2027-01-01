import type { AssessmentEntry, AttemptView } from "./contracts";

export function assessmentAction(entry: AssessmentEntry, now: number) {
  const expired = !!entry.closesAt && now >= Date.parse(entry.closesAt);
  if (entry.phase === "POST" && entry.attemptId && !entry.resultsRestricted &&
    (entry.status === "SUBMITTED" || entry.status === "TIMED_OUT")) {
    return { disabled: false, label: "Lihat hasil & tindak lanjut", description: "Hasil posttest tersimpan." };
  }
  if (expired || entry.status === "TIMED_OUT") {
    return {
      disabled: true,
      label: expired ? "Jadwal tes berakhir" : "Waktu tes habis",
      description: expired
        ? "Rentang waktu tes telah berakhir. Hubungi guru jika Anda belum mengikuti tes."
        : "Waktu pengerjaan tes telah habis. Hanya jawaban yang tersimpan yang dicatat.",
    };
  }
  if (entry.attemptId && entry.status === "SUBMITTED") {
    return {
      disabled: false,
      label: entry.resultsRestricted
        ? "Lihat status pengumpulan"
        : entry.phase === "POST"
          ? "Lihat hasil & tindak lanjut"
          : "Lihat rencana kegiatan",
      description: "Tes sudah dikumpulkan.",
    };
  }
  const continuing = !!entry.attemptId && entry.status === "OPEN";
  return {
    disabled: !entry.ready,
    label: continuing ? "Lanjutkan tes" : "Mulai tes sekarang",
    description:
      continuing && entry.ready
        ? "Tes sudah dimulai; waktu tetap berjalan."
        : entry.reason,
  };
}

export function assessmentCompletion(status: AttemptView["status"]) {
  return status === "TIMED_OUT"
    ? {
        title: "Waktu tes berakhir",
        description:
          "Waktu tes telah berakhir. Bagian yang belum dijawab tetap dicatat sebagai belum terjawab.",
        restricted:
          "Hanya jawaban yang tersimpan yang dicatat. Hasil dan pembahasan dikelola guru dan peneliti.",
      }
    : {
        title: "Pengumpulan tercatat",
        description: "Jawaban Anda telah dikumpulkan dan tidak dapat diubah.",
        restricted:
          "Tes terkirim. Hasil dan pembahasan dikelola guru dan peneliti.",
      };
}
