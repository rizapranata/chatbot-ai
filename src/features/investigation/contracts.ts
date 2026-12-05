import { z } from "zod";
import type { Concept } from "../assessment/contracts";
const number = z.number().finite();
export const mediaActionSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("configure"),
      f1: number.positive(),
      a1: number.positive(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("manual-configure"),
      control: z.string().trim().min(1).max(500),
    })
    .strict(),
  z.object({ kind: z.literal("area"), a2: number.positive() }).strict(),
  z.object({ kind: z.literal("record") }).strict(),
  z
    .object({
      kind: z.literal("manual-record"),
      x: number,
      y: number,
      unitX: z.string(),
      unitY: z.string(),
    })
    .strict(),
  z.object({ kind: z.literal("pump") }).strict(),
  z.object({ kind: z.literal("lower") }).strict(),
  z.object({ kind: z.literal("reset") }).strict(),
  z.object({ kind: z.literal("seal") }).strict(),
  z.object({ kind: z.literal("link-opened") }).strict(),
  z
    .object({ kind: z.literal("playback"), position: number.nonnegative() })
    .strict(),
  z
    .object({
      kind: z.literal("media-failed"),
      resource: z.enum(["simulation", "video"]),
    })
    .strict(),
]);
export type MediaAction = z.infer<typeof mediaActionSchema>;
export type Observation = {
  x: number;
  y: number;
  unitX: string;
  unitY: string;
  at: string;
  p1?: number;
  p2?: number;
  f2?: number;
};
export type VideoEvidence = {
  status:
    | "UNAVAILABLE"
    | "READY"
    | "LINK_OPENED"
    | "PLAYING"
    | "COMPLETED"
    | "FAILED";
  method: "NONE" | "EXTERNAL_LINK" | "PLAYER_COVERAGE";
  openedAt?: string;
  startedAt?: string;
  lastAt?: string;
  lastPosition: number;
  covered: number;
  completedAt?: string;
};
export type Batch = {
  id: string;
  configId: string;
  version: "hydraulic-v1" | "manual-v1";
  createdAt: string;
  archivedAt?: string;
  source: "simulation" | "manual";
  control: string;
  units: Record<string, string>;
  model?: {
    loadKg: number;
    gravity: number;
    strokeCm: number;
    maxLiftCm: number;
  };
  f1?: number;
  a1?: number;
  a2?: number;
  lift: number;
  pumps: number;
  rows: Observation[];
  sealedAt?: string;
  video: VideoEvidence;
  incidents: { resource: string; at: string }[];
};
export type InvestigationState = { active?: Batch; archives: Batch[] };
export type InvestigationView = {
  concept: Concept;
  fixture: true;
  batch: Batch | null;
  archiveCount: number;
  simulationUrl: string | null;
  video: {
    url: string;
    title: string;
    mode: "external" | "native";
    durationSeconds?: number;
  } | null;
  fallbackAvailable: false;
  manual: { min: number; max: number; unitX: string; unitY: string };
  reading: { p1: number; p2: number; f2: number; canLift: boolean } | null;
};
