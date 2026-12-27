import { z } from "zod";

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9._-]{2,63}$/);
export const loginInput = z
  .object({
    username: usernameSchema,
    password: z.string().min(1).max(128),
  })
  .strict();
export const roles = ["STUDENT", "TEACHER", "RESEARCHER", "ADMIN"] as const;
export const roleSchema = z.enum(roles);
export type Role = z.infer<typeof roleSchema>;
export const roleHome: Record<Role, string> = {
  STUDENT: "/siswa",
  TEACHER: "/guru",
  RESEARCHER: "/peneliti",
  ADMIN: "/admin",
};
