import type { Monitoring } from "./service";
// Quote every field and neutralize spreadsheet formulas, including leading whitespace/control bytes.
export function csvCell(value: unknown) {
  let text =
    value == null
      ? ""
      : value instanceof Date
        ? value.toISOString()
        : typeof value === "object"
          ? JSON.stringify(value)
          : String(value);
  if (/^[\s\u0000-\u001f]*[=+\-@]/u.test(text) || /^[\t\r\n]/u.test(text))
    text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
export function exportCsv(data: Monitoring, kind: "tests" | "summary") {
  const common = [
    "export_version",
    "generated_at",
    "mode",
    "run",
    "class",
    "code",
    "group",
    "fixture",
    "flags",
    "class_schedule",
    "posttest_release",
  ];
  const base = (p: Monitoring["participants"][number]) => [
    data.version,
    data.generatedAt,
    data.mode,
    data.classroom.run_code,
    data.classroom.code,
    p.code,
    p.group,
    p.fixture,
    p.flags,
    data.classSchedule ?? null,
    data.release,
  ];
  const rows: unknown[][] = [];
  if (kind === "tests") {
    rows.push([
      ...common,
      "phase",
      "status",
      "instrument_code",
      "instrument_version",
      "instrument_checksum",
      "instrument_status",
      "scoring_version",
      "item_order",
      "item_id",
      "answer",
      "reason",
      "confident",
      "category",
      "subtype",
      "completeness",
      "concept",
      "started_at",
      "deadline",
      "finalized_at",
      "duration_seconds",
      "treatment_snapshot",
    ]);
    for (const p of data.participants)
      for (const phase of ["PRE", "POST"]) {
        const t = p.tests.find((t) => t.phase === phase);
        if (!t) {
          rows.push([...base(p), phase, "NOT_STARTED"]);
          continue;
        }
        for (const id of t.item_order) {
          const r = t.responses[id],
            result = t.results?.items.find((i) => i.id === id);
          const completeness =
            !r || (r.answer == null && r.reason == null && r.confident == null)
              ? "UNANSWERED"
              : r.answer != null &&
                  r.reason != null &&
                  typeof r.confident === "boolean"
                ? "COMPLETE"
                : "INCOMPLETE";
          rows.push([
            ...base(p),
            phase,
            t.status,
            t.instrument_code,
            t.instrument_version,
            t.instrument_checksum,
            t.instrument_status,
            t.scoring_version,
            t.item_order,
            id,
            r?.answer,
            r?.reason,
            r?.confident,
            result?.category,
            result?.subtype,
            completeness,
            result?.concept,
            t.started_at,
            t.deadline,
            t.finalized_at,
            t.finalized_at
              ? (new Date(t.finalized_at).getTime() -
                  new Date(t.started_at).getTime()) /
                1000
              : null,
            t.treatment_snapshot,
          ]);
        }
      }
  } else {
    rows.push([
      ...common,
      "pretest",
      "posttest",
      "categories",
      "learning_status",
      "stage",
      "content_version",
      "machine_version",
      "plan",
      "mastery",
      "help_budgets",
      "predictions",
      "investigations",
      "stage_events",
      "ai_modes",
      "notes",
      "followups",
      "participation",
    ]);
    for (const p of data.participants)
      rows.push([
        ...base(p),
        p.tests.find((t) => t.phase === "PRE")?.status ?? "NOT_STARTED",
        p.tests.find((t) => t.phase === "POST")?.status ?? "NOT_STARTED",
        p.tests.map((t) => ({ phase: t.phase, results: t.results })),
        p.learning?.state.status ?? "NOT_STARTED",
        p.learning?.state.stage,
        p.learning?.content_version,
        p.learning?.state.machineVersion,
        p.learning?.plan,
        p.learning?.state.mastery,
        p.learning?.state.budgets,
        p.learning?.state.predictions,
        p.learning?.state.investigations,
        p.events,
        p.turns.map((t) => ({ id: t.id, ai_mode: t.ai_mode })),
        p.notes,
        p.followups,
        p.participation,
      ]);
  }
  const width = rows[0].length;
  return (
    "\uFEFF" +
    rows
      .map((row) =>
        Array.from({ length: width }, (_, i) => csvCell(row[i])).join(","),
      )
      .join("\r\n") +
    "\r\n"
  );
}
