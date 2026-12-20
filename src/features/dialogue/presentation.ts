import type { ChatTurn } from "./contracts";

export function turnMessage(turn: ChatTurn, now = Date.now()): string {
  if (turn.status === "QUEUED" || turn.status === "RUNNING") {
    const delayed = now - Date.parse(turn.createdAt) >= 30000;
    if (delayed) return "Balasan membutuhkan waktu lebih lama. Pesanmu masih diproses; kamu tidak perlu mengirim ulang. Kamu boleh membatalkan jika tidak ingin menunggu.";
    return turn.status === "QUEUED"
      ? "Pesanmu sedang mengantre. Tunggu sebentar, ya…"
      : "FluBot sedang menyiapkan balasan…";
  }
  if (turn.status === "EXPIRED") return "Batas waktu tunggu habis sebelum balasan tersedia. Pesan ini tidak mengurangi kesempatan bantuanmu. Coba kirim lagi; jika terulang, minta guru memeriksa layanan FluBot.";
  if (turn.status === "STALE") return "Kegiatan atau sesi berubah sebelum balasan selesai. Pesan ini tidak mengurangi kesempatan bantuanmu. Periksa kegiatan yang aktif sebelum bertanya lagi.";
  if (turn.status === "CANCELLED") return "Permintaan dibatalkan. Kesempatan bantuanmu tidak berkurang.";
  return turn.reply?.trim() || "Balasan belum tersedia. Coba lagi atau mintalah bantuan guru.";
}

export function turnModeLabel(turn: ChatTurn): string | null {
  if (turn.status !== "DONE") return null;
  if (turn.mode === "PROCESS_ONLY" || turn.mode === "FIXED_PROCESS" || turn.mode === "FIXED_VALIDATED") return "Arahan kegiatan";
  if (turn.mode === "OLLAMA_VALIDATED") return "Bantuan FluBot";
  return "Bantuan terbatas";
}
