import type { ScheduleWindow } from "../scheduling/schedule";

export function assessmentSchedule<T extends ScheduleWindow & { phase?: string; released?: boolean }>(entry: T, now: number) {
  const opens = entry.opensAt ? Date.parse(entry.opensAt) : NaN;
  const closes = entry.closesAt ? Date.parse(entry.closesAt) : NaN;
  if (Number.isFinite(closes) && now >= closes) {
    return { state: "ended", label: "Sesi sudah berakhir" } as const;
  }
  if (!Number.isFinite(opens) || !Number.isFinite(closes) || closes <= opens) {
    return { state: "unscheduled", label: "Jadwal belum tersedia" } as const;
  }
  if (now < opens) {
    const seconds = Math.ceil((opens - now) / 1000);
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const parts = [days ? `${days} hari` : "", hours ? `${hours} jam` : "", minutes ? `${minutes} menit` : ""].filter(Boolean);
    if (!parts.length) parts.push(`${seconds} detik`);
    return { state: "upcoming", label: `Dimulai dalam ${parts.join(" ")}` } as const;
  }
  if (entry.phase === "POST" && entry.released === false) {
    return { state: "waiting", label: "Menunggu pembukaan guru" } as const;
  }
  return { state: "open", label: "Jadwal sedang berlangsung" } as const;
}
