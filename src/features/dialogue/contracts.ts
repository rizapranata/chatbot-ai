import { z } from "zod";
export const sendSchema = z
  .object({
    sessionId: z.uuid(),
    commandId: z.uuid(),
    revision: z.number().int().nonnegative(),
    message: z.string().trim().min(1).max(1500),
  })
  .strict();
  
export type ChatTurn = {
  id: string;
  commandId: string;
  message: string;
  status: string;
  reply: string | null;
  mode: string | null;
  createdAt: string;
  assessment: "UNASSESSABLE";
  fixture: boolean;
};
