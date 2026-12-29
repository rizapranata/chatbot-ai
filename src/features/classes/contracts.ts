import { z } from "zod";
export const createClassSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    researchRunId: z.uuid().optional(),
    teacherAccountId: z.uuid(),
  })
  .strict();
export const addParticipantsSchema = z
  .object({
    accountIds: z
      .array(z.uuid())
      .min(1)
      .max(100)
      .transform((ids) => [...new Set(ids)]),
    group: z.enum(["EXPERIMENTAL", "CONTROL"]),
  })
  .strict();
export const pageSchema = z.coerce.number().int().min(1).max(100000).default(1);
export type ClassSummary = {
  id: string;
  name: string;
  runCode: string;
  teacher: string;
  participants: number;
  readiness: string;
};
export type ClassDetail = ClassSummary & {
  experimentalOnly: boolean;
  membershipLocked?: boolean;
  members: { id: string; username: string; group: string }[];
  hasMore: boolean;
};
export type ClassOptions = {
  currentResearch?: { id: string; code: string; scheduled: boolean } | null;
  runs: { id: string; code: string; fixture: boolean; expired: boolean }[];
  teachers: { id: string; username: string; fixture: boolean }[];
};
export type StudentChoice = {
  id: string;
  username: string;
  reason: string | null;
};
