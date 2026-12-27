import { z } from "zod";
import type { Concept } from "../../features/assessment/contracts";
// Compatibility for stored packages: discard retired video configuration.
export const mediaConfigSchema = z.object({}).strip();
export type MediaConfig = z.infer<typeof mediaConfigSchema>;
// Existing wireframe references; no additional physics sources. Bounds are synthetic test settings.
export const simulationLinks: Record<Concept, string | null> = {
  HYDROSTATIC: "https://phet.colorado.edu/en/simulations/under-pressure",
  PASCAL: null,
  ARCHIMEDES: "https://phet.colorado.edu/en/simulations/buoyancy",
};
export const manualFixture = { min: 0, max: 10, unitX: "u", unitY: "v" };
