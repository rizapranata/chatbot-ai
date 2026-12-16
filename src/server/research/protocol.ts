import { createHash } from "node:crypto";
import { z } from "zod";

// Approved by the owner on 15 December 2026. A protocol is not expert validation.
export const RESEARCH_PROTOCOL = "confirmation-2026-12-15" as const;
export const researchProtocol = {
  version: RESEARCH_PROTOCOL,
  assessmentSeconds: 45 * 60,
  studyGroup: "EXPERIMENTAL",
  video: "OPTIONAL_AFTER_POST",
  retentionYearsAfterThesisApproval: 5,
  loadTarget: 40,
} as const;
export const approvedProtocol = (version: unknown) => version === RESEARCH_PROTOCOL;
export type OptionOrder = Record<string, { answers: string[]; reasons: string[] }>;

// The random seed is generated once on the server, stored privately with the attempt.
// Sorting independent SHA-256 keys makes replay deterministic without client authority.
export function seededOrder(ids: string[], seed: string, scope: string): string[] {
  return [...ids].sort((a,b) => {
    const key = (id: string) => createHash("sha256").update(`${seed}:${scope}:${id}`).digest("hex");
    return key(a).localeCompare(key(b));
  });
}
export const meetingSchema = z.object({
  opensAt: z.iso.datetime({ offset: true }),
  closesAt: z.iso.datetime({ offset: true }),
}).strict();
export type Meeting = z.infer<typeof meetingSchema>;
export function validMeetings(windows: Meeting[]) {
  const day = (value: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date(value));
  return windows.length >= 1 && windows.length <= 2 && windows.every((w,i) => {
    const start = Date.parse(w.opensAt), end = Date.parse(w.closesAt);
    return Number.isFinite(start) && Number.isFinite(end) && end > start &&
      end - start <= (i === 0 ? 90 : 20) * 60000 && day(w.opensAt) === day(w.closesAt) &&
      (i === 0 || start >= Date.parse(windows[i-1].closesAt));
  });
}
export function insideMeeting(time: Date, windows: Meeting[] | null | undefined) {
  return !windows || windows.some(w => +time >= Date.parse(w.opensAt) && +time < Date.parse(w.closesAt));
}
