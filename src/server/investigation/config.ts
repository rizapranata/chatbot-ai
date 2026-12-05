import { z } from "zod";
import type { Concept } from "../../features/assessment/contracts";
const https = z
  .url()
  .refine(
    (v) =>
      new URL(v).protocol === "https:" &&
      !new URL(v).username &&
      !new URL(v).password,
    "HTTPS URL without credentials required",
  );
const video = z.discriminatedUnion("mode", [
  z
    .object({
      mode: z.literal("external"),
      url: https,
      title: z.string().min(1).max(200),
      version: z.string().min(1),
      sourceReference: z.string().min(1),
    })
    .strict(),
  z
    .object({
      mode: z.literal("native"),
      url: https,
      title: z.string().min(1).max(200),
      version: z.string().min(1),
      sourceReference: z.string().min(1),
      durationSeconds: z.number().finite().positive().max(7200),
    })
    .strict(),
]);
export const mediaConfigSchema = z
  .object({
    HYDROSTATIC: video.optional(),
    PASCAL: video.optional(),
    ARCHIMEDES: video.optional(),
  })
  .strict();
export type MediaConfig = z.infer<typeof mediaConfigSchema>;
// Existing wireframe references; no additional physics sources. Bounds are synthetic test settings.
export const simulationLinks: Record<Concept, string | null> = {
  HYDROSTATIC: "https://phet.colorado.edu/en/simulations/under-pressure",
  PASCAL: null,
  ARCHIMEDES: "https://phet.colorado.edu/en/simulations/buoyancy",
};
export const manualFixture = { min: 0, max: 10, unitX: "u", unitY: "v" };
