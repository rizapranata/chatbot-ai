import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { createActivitySchema } from "../src/features/activities/contracts";
const valid = () => ({ requestId: randomUUID(), name: "Kegiatan baru", learningSourceRunId: randomUUID(), preInstrumentId: randomUUID(), postInstrumentId: randomUUID(), materialIndexId: randomUUID(), allowOwnerDraft: false, copyDialogue: false, copyFollowup: false,
  pre: { opensAt: "2035-01-01T08:00:00+07:00", closesAt: "2035-01-01T09:00:00+07:00", durationMinutes: 45 },
  meetings: [{ opensAt: "2035-01-01T09:00:00+07:00", closesAt: "2035-01-01T10:00:00+07:00" }],
  post: { opensAt: "2035-01-01T10:00:00+07:00", closesAt: "2035-01-01T11:00:00+07:00", durationMinutes: 45 } });
it("accepts explicit ordered schedules and compares different offsets by instant", () => {
  const v = valid(); expect(createActivitySchema.safeParse(v).success).toBe(true);
  expect(createActivitySchema.safeParse({ ...v, pre: { ...v.pre, closesAt: "2035-01-01T02:00:00Z" } }).success).toBe(true);
});
it("rejects overlapping phases, short test windows and missing timezones", () => {
  const v = valid();
  for (const patch of [{ pre: { ...v.pre, closesAt: "2035-01-01T09:01:00+07:00" } }, { post: { ...v.post, opensAt: "2035-01-01T09:59:00+07:00" } }, { pre: { ...v.pre, durationMinutes: 61 } }, { pre: { ...v.pre, opensAt: "2035-01-01T08:00:00" } }]) expect(createActivitySchema.safeParse({ ...v, ...patch }).success).toBe(false);
});
it("rejects overlapping continuation meetings and client-supplied configuration payloads", () => {
  const v = valid();
  expect(createActivitySchema.safeParse({ ...v, meetings: [...v.meetings, { opensAt: "2035-01-01T09:50:00+07:00", closesAt: "2035-01-01T10:00:00+07:00" }] }).success).toBe(false);
  expect(createActivitySchema.safeParse({ ...v, payload: { approved: true } }).success).toBe(false);
  expect(createActivitySchema.safeParse({ ...v, postInstrumentId: v.preInstrumentId }).success).toBe(false);
});
