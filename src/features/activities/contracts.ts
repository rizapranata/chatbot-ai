import { z } from "zod";

const windowSchema = z
  .object({
    opensAt: z.iso.datetime({ offset: true }),
    closesAt: z.iso.datetime({ offset: true }),
  })
  .strict()
  .refine(
    (w) => Date.parse(w.closesAt) > Date.parse(w.opensAt),
    "Waktu tutup harus setelah waktu buka.",
  );
const assessmentWindow = z
  .object({
    opensAt: z.iso.datetime({ offset: true }),
    closesAt: z.iso.datetime({ offset: true }),
    durationMinutes: z.number().int().min(1).max(1440),
  })
  .strict()
  .refine(
    (w) =>
      Date.parse(w.closesAt) - Date.parse(w.opensAt) >=
      w.durationMinutes * 60000,
    "Rentang tes harus mencukupi durasi pengerjaan.",
  );

export const createActivitySchema = z
  .object({
    requestId: z.uuid(),
    targetRunId: z.uuid().optional(),
    classIds: z.array(z.uuid()).min(1).max(100).refine(ids => new Set(ids).size === ids.length).optional(),
    expectedRevisions: z.record(z.uuid(),z.number().int().min(0)).optional(),
    name: z.string().trim().min(3).max(100),
    learningSourceRunId: z.uuid(),
    preInstrumentId: z.uuid(),
    postInstrumentId: z.uuid(),
    materialIndexId: z.uuid(),
    allowOwnerDraft: z.boolean(),
    copyDialogue: z.boolean(),
    copyFollowup: z.boolean(),
    pre: assessmentWindow,
    post: assessmentWindow,
    meetings: z.array(windowSchema).min(1).max(2),
  })
  .strict()
  .superRefine((v, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    if (v.preInstrumentId === v.postInstrumentId)
      fail("Pilih versi pretest dan posttest yang berbeda.");
    if (Date.parse(v.pre.closesAt) > Date.parse(v.meetings[0].opensAt))
      fail("Pretest harus ditutup sebelum pembelajaran dimulai.");
    for (let i = 1; i < v.meetings.length; i++) {
      if (
        Date.parse(v.meetings[i].opensAt) <
        Date.parse(v.meetings[i - 1].closesAt)
      )
        fail("Pertemuan tidak boleh tumpang tindih.");
    }
    if (Date.parse(v.meetings.at(-1)!.closesAt) > Date.parse(v.post.opensAt))
      fail("Pembelajaran harus selesai sebelum posttest dibuka.");
  });
export type CreateActivity = z.infer<typeof createActivitySchema>;
export type ActivityWindow = { opensAt: string; closesAt: string };
export type ActivitySummary = {
  id: string;
  name: string;
  classes: number;
  pre: ActivityWindow | null;
  post: ActivityWindow | null;
  state: "EXPIRED" | "ENROLLMENT_CLOSED" | "SCHEDULED" | "OPEN" | "INCOMPLETE";
};
export type ActivityCatalog = {
  instruments: {
    id: string;
    label: string;
    phase: "PRE" | "POST";
    pairId: string;
    status: string;
  }[];
  materials: { id: string; label: string }[];
  templates: {
    id: string;
    name: string;
    packageVersion: string;
    reviewReference: string;
    protocol: string | null;
    preInstrumentId: string | null;
    postInstrumentId: string | null;
    materialIndexId: string | null;
    preMinutes: number;
    postMinutes: number;
    allowOwnerDraft: boolean;
    hasDialogue: boolean;
    hasFollowup: boolean;
  }[];
};
export const activityStateLabels: Record<ActivitySummary["state"], string> = {
  EXPIRED: "Jadwal berakhir",
  ENROLLMENT_CLOSED: "Pretest berakhir · kelas baru ditutup",
  SCHEDULED: "Terjadwal",
  OPEN: "Dalam rentang kegiatan",
  INCOMPLETE: "Konfigurasi belum lengkap",
};
