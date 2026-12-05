import { randomUUID } from "node:crypto";
import { AppError } from "../http/errors";
import type { Concept } from "../../features/assessment/contracts";
import {
  mediaActionSchema,
  type MediaAction,
  type Batch,
  type InvestigationState,
  type InvestigationView,
} from "../../features/investigation/contracts";
import { manualFixture, simulationLinks, type MediaConfig } from "./config";
function refuse(): never {
  throw new AppError("INVALID_INPUT", 400);
}

export function hydraulic(f1: number, a1: number, a2: number) {
  if (
    ![f1, a1, a2].every(Number.isFinite) ||
    f1 < 10 ||
    f1 > 500 ||
    a1 < 1 ||
    a1 > 50 ||
    a2 <= a1 ||
    a2 > 500
  )
    refuse();
  const p1 = f1 / (a1 * 1e-4),
    f2 = p1 * (a2 * 1e-4);
  return { p1, p2: p1, f2, canLift: f2 >= 50 };
}

export function investigationView(
  state: InvestigationState | undefined,
  concept: Concept,
  config: MediaConfig,
): InvestigationView {
  const b = state?.active;
  return {
    concept,
    fixture: true,
    batch: b ?? null,
    archiveCount: state?.archives.length ?? 0,
    simulationUrl: simulationLinks[concept],
    video: b?.sealedAt && config[concept] ? config[concept] : null,
    fallbackAvailable: false,
    manual: manualFixture,
    reading: b?.source === "simulation" ? hydraulic(b.f1!, b.a1!, b.a2!) : null,
  };
}

export function applyMedia(
  previous: InvestigationState | undefined,
  concept: Concept,
  config: MediaConfig,
  input: MediaAction,
  at: string,
): InvestigationState {
  const action = mediaActionSchema.parse(input),
    s = structuredClone(previous ?? { archives: [] }),
    video = config[concept];
  let b = s.active;
  if (action.kind === "configure" || action.kind === "manual-configure") {
    if (b) refuse();
    if ((action.kind === "configure") !== (concept === "PASCAL")) refuse();
    if (action.kind === "configure")
      hydraulic(action.f1, action.a1, action.a1 + 1);
    b = {
      id: randomUUID(),
      configId: randomUUID(),
      version: concept === "PASCAL" ? "hydraulic-v1" : "manual-v1",
      source: concept === "PASCAL" ? "simulation" : "manual",
      createdAt: at,
      units:
        concept === "PASCAL"
          ? {
              f1: "N",
              a1: "cm²",
              a2: "cm²",
              p1: "Pa",
              p2: "Pa",
              f2: "N",
              lift: "cm",
            }
          : { x: manualFixture.unitX, y: manualFixture.unitY },
      control:
        action.kind === "configure"
          ? "F1/A1 dikunci; beban ilustratif 5 kg; langkah 10 cm"
          : action.control,
      lift: 0,
      pumps: 0,
      rows: [],
      incidents: [],
      video: {
        status: video ? "READY" : "UNAVAILABLE",
        method: "NONE",
        lastPosition: 0,
        covered: 0,
      },
    };
    if (action.kind === "configure")
      Object.assign(b, {
        f1: action.f1,
        a1: action.a1,
        a2: action.a1 + 1,
        model: { loadKg: 5, gravity: 10, strokeCm: 10, maxLiftCm: 30 },
      });
    s.active = b;
    return s;
  }
  if (!b) refuse();
  if (action.kind === "reset") {
    b.archivedAt = at;
    s.archives.push(b);
    delete s.active;
    return s;
  }
  if (action.kind === "media-failed") {
    b.incidents.push({ resource: action.resource, at });
    if (action.resource === "video")
      b.video = {
        status: "FAILED",
        method: b.video.method,
        lastPosition: 0,
        covered: 0,
      };
    return s;
  }
  if (action.kind === "seal") {
    if (
      b.sealedAt ||
      b.rows.length < 3 ||
      new Set(b.rows.map((r) => r.x)).size < 3
    )
      refuse();
    b.sealedAt = at;
    return s;
  }
  if (action.kind === "link-opened" || action.kind === "playback") {
    if (!b.sealedAt || !video || b.video.status === "FAILED") refuse();
    if (action.kind === "link-opened") {
      if (!b.video.openedAt) b.video.openedAt = at;
      if (b.video.status !== "COMPLETED") b.video.status = "LINK_OPENED";
      b.video.method =
        video.mode === "external" ? "EXTERNAL_LINK" : "PLAYER_COVERAGE";
      return s;
    }
    if (
      video.mode !== "native" ||
      !b.video.openedAt ||
      action.position > video.durationSeconds
    )
      refuse();
    if (b.video.status === "COMPLETED") return s;
    const p = action.position,
      v = b.video,
      elapsed = v.lastAt ? (Date.parse(at) - Date.parse(v.lastAt)) / 1000 : 0,
      delta = p - v.lastPosition;
    // Contiguous coverage from zero, bounded by server wall time. A seek cannot earn skipped coverage.
    if (!v.lastAt) {
      if (p !== 0) refuse();
      v.startedAt = at;
      v.lastAt = at;
      v.lastPosition = 0;
      v.status = "PLAYING";
      return s;
    }
    if (
      p > (Date.parse(at) - Date.parse(v.startedAt!)) / 1000 + 0.25 ||
      delta < 0 ||
      delta > 6 ||
      delta > elapsed + 0.25 ||
      p > v.covered + 6
    )
      refuse();
    v.covered = p;
    v.lastPosition = p;
    v.lastAt = at;
    v.status = "PLAYING";
    if (v.covered >= video.durationSeconds) {
      v.status = "COMPLETED";
      v.completedAt = at;
    }
    return s;
  }
  if (b.sealedAt) refuse();
  if (action.kind === "manual-record") {
    const r = manualFixture;
    if (
      b.source !== "manual" ||
      action.x < r.min ||
      action.x > r.max ||
      action.unitX !== r.unitX ||
      action.unitY !== r.unitY ||
      b.rows.some((r) => r.x === action.x) ||
      b.rows.length >= 30
    )
      refuse();
    b.rows.push({
      x: action.x,
      y: action.y,
      unitX: action.unitX,
      unitY: action.unitY,
      at,
    });
    return s;
  }
  if (b.source !== "simulation") refuse();
  if (action.kind === "area") {
    hydraulic(b.f1!, b.a1!, action.a2);
    b.a2 = action.a2;
    b.lift = 0;
    b.pumps = 0;
  } else if (action.kind === "lower") {
    b.lift = 0;
    b.pumps = 0;
  } else if (action.kind === "pump") {
    const reading = hydraulic(b.f1!, b.a1!, b.a2!);
    if (reading.canLift) {
      b.lift = Math.min(30, b.lift + (10 * b.a1!) / b.a2!);
      b.pumps++;
    }
  } else if (action.kind === "record") {
    if (b.rows.some((r) => r.x === b.a2) || b.rows.length >= 30) refuse();
    const r = hydraulic(b.f1!, b.a1!, b.a2!);
    b.rows.push({
      x: b.a2!,
      y: r.f2,
      unitX: "cm²",
      unitY: "N",
      p1: r.p1,
      p2: r.p2,
      f2: r.f2,
      at,
    });
  }
  return s;
}
export function investigationComplete(b: Batch | undefined) {
  return Boolean(
    b?.sealedAt &&
    b.rows.length >= 3 &&
    b.video.status === "COMPLETED" &&
    b.video.method === "PLAYER_COVERAGE",
  );
}
