import { z } from "zod";

// Source: docs/materi/RUBRIK_PENILAIAN.md, supplied 18 December 2026.
// These are data-quality checks, never a conceptual mastery score.
export const observationRubricVersion = "observation-2026-12-18";
export const tableIds = [
  "A1",
  "A2",
  "A3",
  "A4",
  "A5",
  "B1",
  "B2",
  "C1",
  "C2",
  "C3",
  "C4",
] as const;
const number = z.number().finite().nonnegative();
export const observationRowSchema = z
  .object({
    h: number.optional(),
    bottom: number.optional(),
    pressure: number.optional(),
    density: number.optional(),
    volume: number.optional(),
    displaced: number.optional(),
    mass: number.optional(),
    weight: number.optional(),
    buoyancy: number.optional(),
    a1: number.optional(),
    a2: number.optional(),
    f1: number.optional(),
    f2: number.optional(),
    p1: number.optional(),
    p2: number.optional(),
    label: z.string().trim().max(100).optional(),
    areaDescription: z.enum(["sempit", "sedang", "lebar"]).optional(),
    state: z.enum(["terapung", "melayang", "tenggelam"]).optional(),
    direction: z.enum(["naik", "turun"]).optional(),
    fullySubmerged: z.boolean().optional(),
    pressureCalculated: z.boolean().optional(),
    otherForce: z.string().trim().max(200).optional(),
  })
  .strict();
export const observationTableSchema = z
  .object({
    table: z.enum(tableIds),
    rows: z.array(observationRowSchema).max(5),
    constants: z
      .object({
        depth: number.optional(),
        a1: number.optional(),
        f1: number.optional(),
      })
      .strict()
      .default({}),
  })
  .strict();
export type ObservationTable = z.infer<typeof observationTableSchema>;
type Row = z.infer<typeof observationRowSchema>;
export type ObservationIssue = {
  row: number | null;
  code: string;
  message: string;
  kind: "MISSING" | "RECHECK" | "MISCONCEPTION";
};
const counts = {
  A1: 5,
  A2: 3,
  A3: 4,
  A4: 3,
  A5: 3,
  B1: 3,
  B2: 3,
  C1: 3,
  C2: 3,
  C3: 3,
  C4: 3,
};
const near = (a: number, b: number, tolerance: number) =>
  Math.abs(a - b) <= tolerance + 1e-9;
const relative = (a: number, b: number, percent: number) =>
  near(a, b, Math.max(Math.abs(b) * percent, 0.005));

/** `rechecked` comes from persisted server history, never a student request flag.
 * Only complete data can advance after the one recheck; missing fields never pass.
 * A5/B2 are optional and never prevent completion of the investigation.
 */
export function checkObservationTable(input: unknown, rechecked = false) {
  const data = observationTableSchema.parse(input),
    { table, rows, constants } = data;
  const issues: ObservationIssue[] = [];
  const add = (
    row: number | null,
    code: string,
    message: string,
    kind: ObservationIssue["kind"] = "RECHECK",
  ) => issues.push({ row, code, message, kind });
  const optional = table === "A5" || table === "B2";
  const maxRows = table === "B1" ? 4 : counts[table];
  if (rows.length < counts[table] || rows.length > maxRows)
    add(
      null,
      "ROW_COUNT",
      `Isi ${counts[table]} baris wajib${table === "B1" ? "; baris keempat opsional" : ""}.`,
      "MISSING",
    );
  const fields: Record<typeof table, (keyof Row)[]> = {
    A1: ["h", "bottom", "pressure"],
    A2: ["h", "pressure", "label", "areaDescription"],
    A3: ["h", "pressure", "label"],
    A4: ["h", "density", "pressure", "label"],
    A5: ["h", "pressure", "label"],
    B1: ["a2", "f2", "p1", "p2", "direction"],
    B2: ["f1", "a1", "a2", "f2", "p1", "p2"],
    C1: ["mass", "density", "state", "weight", "buoyancy", "displaced"],
    C2: ["fullySubmerged", "buoyancy", "weight", "otherForce"],
    C3: ["volume", "mass", "displaced", "buoyancy", "fullySubmerged"],
    C4: ["density", "buoyancy", "state", "fullySubmerged"],
  };
  const valid = rows.map((r, i) => {
    const missing = fields[table].filter(
      (k) => r[k] === undefined || r[k] === "",
    );
    for (const k of missing)
      add(
        i + 1,
        `MISSING_${k}`,
        `Lengkapi ${k} pada baris ${i + 1}.`,
        "MISSING",
      );
    return !missing.length;
  });
  if (table === "A1" && !constants.depth)
    add(null, "DEPTH_REQUIRED", "Isi kedalaman total kolam D.", "MISSING");
  if (table === "B1" && (!constants.a1 || !constants.f1))
    add(
      null,
      "FIXED_VARIABLES_REQUIRED",
      "Isi F1 dan A1 pada variabel tetap.",
      "MISSING",
    );
  if (
    table === "B1" &&
    constants.a1 &&
    constants.f1 &&
    (constants.a1 < 5 ||
      constants.a1 > 20 ||
      constants.f1 < 10 ||
      constants.f1 > 100)
  )
    add(null, "FIXED_RANGE", "Periksa rentang A1 5–20 cm² dan F1 10–100 N.");
  const same = (
    key: keyof Row,
    tolerance: number,
    code: string,
    message: string,
    subset = rows,
  ) => {
    const values = subset.map((r) => r[key]);
    if (
      values.every((v) => typeof v === "number") &&
      Math.max(...(values as number[])) - Math.min(...(values as number[])) >
        tolerance + 1e-9
    )
      add(null, code, message);
  };
  rows.forEach((r, i) => {
    if (!valid[i]) return;
    const row = i + 1;
    if (table.startsWith("A")) {
      if (r.h! > 3)
        add(row, "DEPTH_RANGE", "Periksa kedalaman dari permukaan (0–3 m).");
      const rho = table === "A4" ? r.density! : 1000;
      if (!near(r.pressure!, (rho * 9.8 * r.h!) / 1000, 0.5))
        add(
          row,
          "PRESSURE_READING",
          "Baca ulang tekanan dan kedalaman dari permukaan; atmosfer dimatikan.",
        );
      if (
        table === "A1" &&
        constants.depth &&
        !near(r.h! + r.bottom!, constants.depth, 0.1)
      )
        add(
          row,
          "DEPTH_SUM",
          "Periksa jumlah kedalaman dari permukaan dan jarak dari dasar terhadap D.",
        );
      if (table === "A4") {
        if (!near(r.h!, 2, 0.05))
          add(row, "FIXED_DEPTH", "Samakan kedalaman titik ukur pada 2,00 m.");
        const rhoByLabel: Record<string, number> = {
          bensin: 700,
          air: 1000,
          madu: 1420,
        };
        const expected = rhoByLabel[r.label!.toLowerCase()];
        if (expected === undefined || r.density !== expected)
          add(
            row,
            "LIQUID_DENSITY",
            "Cocokkan nama dan massa jenis zat cair dengan simulasi.",
          );
      }
    }
    if (table === "B1" || table === "B2") {
      const a1 = table === "B1" ? constants.a1 : r.a1,
        f1 = table === "B1" ? constants.f1 : r.f1;
      if (!a1 || !f1 || !r.a2) {
        add(row, "POSITIVE_INPUTS", "Gaya dan luas pengisap harus positif.");
        return;
      }
      if (r.a2 < 20 || r.a2 > 200)
        add(row, "AREA_RANGE", "Pilih A2 dalam rentang 20–200 cm².");
      if (
        (r.a1 !== undefined && r.a1 !== a1) ||
        (r.f1 !== undefined && r.f1 !== f1)
      )
        add(
          row,
          "FIXED_VARIABLES_CHANGED",
          "F1 dan A1 harus tetap dalam satu batch B1.",
        );
      if (!relative(r.f2!, (f1 * r.a2) / a1, 0.01))
        add(
          row,
          "OUTPUT_FORCE",
          "Periksa ulang bacaan F2 dan pasangan gaya/luas.",
        );
      if (!relative(r.p1!, f1 / a1, 0.01) || !relative(r.p2!, f1 / a1, 0.01))
        add(
          row,
          "PRESSURE_PAIR",
          "Tunjukkan gaya dan luas yang dipakai untuk menghitung setiap tekanan.",
          "MISCONCEPTION",
        );
      if (r.f2 === r.p2 || f1 === r.p1)
        add(
          row,
          "FORCE_PRESSURE_CONFUSION",
          "Periksa nama besaran dan satuannya pada kolom gaya dan tekanan.",
          "MISCONCEPTION",
        );
      if (table === "B1" && r.direction === "turun")
        add(
          row,
          "PISTON_DIRECTION",
          "Amati ulang arah pengisap besar ketika pengisap kecil ditekan.",
          "MISCONCEPTION",
        );
    }
    if (table === "C1") {
      const mass = [2, 5, 8][i],
        state = ["terapung", "melayang", "tenggelam"][i];
      if (mass === undefined) return;
      if (r.mass !== mass || r.density !== mass / 0.005)
        add(
          row,
          "BODY_SETUP",
          "Gunakan benda 5 L dengan massa 2, 5, dan 8 kg.",
        );
      if (r.state !== state)
        add(
          row,
          "BODY_STATE",
          "Amati keadaan benda setelah diam.",
          "MISCONCEPTION",
        );
      if (
        !relative(r.weight!, r.mass! * 9.8, 0.02) ||
        !relative(r.buoyancy!, Math.min(r.mass! * 9.8, 49), 0.02)
      )
        add(
          row,
          "STATIC_FORCE",
          "Baca ulang vektor gaya setelah benda diam; bedakan gaya apung dan gaya dari dasar.",
          "MISCONCEPTION",
        );
      if (!near(r.displaced!, Math.min(r.mass!, 5), 0.1))
        add(
          row,
          "DISPLACED_VOLUME",
          "Baca ulang volume zat cair yang dipindahkan.",
        );
    }
    if (table === "C2") {
      if (!r.fullySubmerged)
        add(
          row,
          "FULL_SUBMERSION",
          "Pastikan seluruh bagian benda berada di bawah permukaan.",
        );
      if (!relative(r.buoyancy!, 49, 0.02) || !relative(r.weight!, 78.4, 0.02))
        add(
          row,
          "DEPTH_FORCE",
          "Baca ulang gaya pada benda 8 kg, 5 L yang tercelup penuh.",
        );
      // Free-text names of supporting forces require semantic review, not a keyword score.
    }
    if (table === "C3") {
      if (!r.volume || r.volume > 10 || r.volume < 1 || !r.mass)
        add(
          row,
          "BODY_RANGE",
          "Periksa volume 1–10 L dan massa benda yang positif.",
        );
      if (!r.fullySubmerged)
        add(
          row,
          "FULL_SUBMERSION",
          "Pilih bahan lebih berat daripada air atau tahan benda di bawah permukaan.",
        );
      if (
        !near(r.displaced!, r.volume!, 0.1) ||
        !relative(r.buoyancy!, 9.8 * r.volume!, 0.02)
      )
        add(
          row,
          "VOLUME_FORCE",
          "Baca ulang volume dipindahkan dan gaya apung saat tercelup penuh.",
        );
    }
    if (table === "C4") {
      if (!r.density)
        add(row, "LIQUID_DENSITY", "Isi massa jenis zat cair yang positif.");
      if (
        !r.fullySubmerged ||
        !relative(r.buoyancy!, r.density! * 9.8 * 0.005, 0.02)
      )
        add(
          row,
          "HELD_FORCE",
          "Baca gaya saat benda 5 kg, 5 L masih ditahan tercelup penuh, sebelum dilepas.",
        );
      const expected =
        r.density! < 1000
          ? "tenggelam"
          : r.density! > 1000
            ? "terapung"
            : "melayang";
      if (r.state !== expected)
        add(
          row,
          "RELEASED_STATE",
          "Amati kembali keadaan benda setelah dilepas.",
          "MISCONCEPTION",
        );
    }
  });
  if (["A2", "A4", "A5"].includes(table))
    same(
      "h",
      0.05,
      "CONTROL_DEPTH",
      "Samakan kedalaman titik ukur antarbaris.",
    );
  if (
    table === "A4" &&
    new Set(rows.map((r) => r.label?.toLowerCase())).size !== 3
  )
    add(null, "DISTINCT_LIQUIDS", "Catat bensin, air, dan madu.", "MISSING");
  if (
    table === "A2" &&
    new Set(rows.map((r) => r.label?.toLowerCase())).size !== 3
  )
    add(
      null,
      "DISTINCT_VESSELS",
      "Catat tiga bentuk wadah berbeda.",
      "MISSING",
    );
  if (table === "A2")
    same(
      "pressure",
      1,
      "VESSEL_PRESSURE",
      "Baca ulang tekanan pada kedalaman sama di tiga wadah.",
    );
  if (table === "A5")
    same(
      "pressure",
      0.5,
      "POSITION_PRESSURE",
      "Baca ulang tekanan di kiri, tengah, dan kanan pada kedalaman sama.",
    );
  if (
    table === "A1" &&
    rows.length >= 2 &&
    rows.every((r) => r.h !== undefined && r.pressure !== undefined)
  ) {
    const sorted = [...rows].sort((a, b) => a.h! - b.h!);
    if (sorted.every((r, i) => !i || r.pressure! < sorted[i - 1].pressure!))
      add(
        null,
        "DEPTH_COLUMNS_SWAPPED",
        "Periksa dari mana penggaris diukur; simpan data untuk pembandingan saat analisis.",
        "MISCONCEPTION",
      );
  }
  if (table === "A3" && valid.slice(0, 4).every(Boolean) && rows.length >= 4) {
    if (!(rows[0].h! < rows[1].h! && rows[1].h! < rows[2].h!))
      add(
        null,
        "VOLUME_DEPTH_SEQUENCE",
        "Periksa kenaikan kedalaman pada baris sedikit, sedang, banyak.",
      );
    if (
      !near(rows[3].h!, rows[1].h!, 0.05) ||
      !near(rows[3].pressure!, rows[1].pressure!, 0.5)
    )
      add(
        4,
        "KEY_COMPARISON",
        "Samakan h baris keempat dengan baris kedua, lalu baca P.",
      );
  }
  if (
    table === "B1" &&
    new Set(rows.map((r) => r.a2).filter((v) => v !== undefined)).size < 3
  )
    add(
      null,
      "DISTINCT_A2",
      "Catat sedikitnya tiga nilai A2 berbeda.",
      "MISSING",
    );
  if (table === "B2") {
    same("a1", 0, "CONTROL_A1", "Tetapkan A1 untuk tabel gaya masukan.");
    same("a2", 0, "CONTROL_A2", "Tetapkan A2 untuk tabel gaya masukan.");
  }
  if (table === "C3" && rows.every((r) => r.volume && r.mass)) {
    const densities = rows.map((r) => r.mass! / r.volume!);
    if (!densities.every((d) => near(d, densities[0], 1e-9)))
      add(
        null,
        "SAME_MATERIAL",
        "Gunakan bahan sama: perbandingan massa terhadap volume tetap.",
      );
  }
  const incomplete = issues.some((i) => i.kind === "MISSING");
  const status = optional
    ? "OPTIONAL"
    : incomplete
      ? "INCOMPLETE"
      : issues.length && !rechecked
        ? "RECHECK"
        : issues.length
          ? "RECORDED_WITH_NOTES"
          : "COMPLETE";
  return {
    rubricVersion: observationRubricVersion,
    table,
    status,
    canProceed: optional || (!incomplete && (!issues.length || rechecked)),
    issues,
    semanticReviewRequired: table === "C2" && rows.length > 0,
    pressureCalculated: rows
      .map((r, i) => (r.pressureCalculated ? i + 1 : null))
      .filter((i): i is number => i !== null),
    units: {
      h: "m",
      bottom: "m",
      pressure: "kPa",
      density: "kg/m³",
      volume: "L",
      displaced: "L",
      mass: "kg",
      weight: "N",
      buoyancy: "N",
      a1: "cm²",
      a2: "cm²",
      f1: "N",
      f2: "N",
      p1: "N/cm²",
      p2: "N/cm²",
    },
  };
}

export const requiredObservationTables = {
  HYDROSTATIC: ["A1", "A2", "A3", "A4"],
  PASCAL: ["B1"],
  ARCHIMEDES: ["C1", "C2", "C3", "C4"],
} as const;
const optionalObservationTables = {
  HYDROSTATIC: ["A5"],
  PASCAL: ["B2"],
  ARCHIMEDES: [],
} as const;
/** Checks the entire concept so an optional or duplicate table cannot replace a required one. */
export function checkObservationSet(
  concept: keyof typeof requiredObservationTables,
  input: unknown,
  recheckedTables: ReadonlySet<string> = new Set(),
) {
  const tables = z.array(observationTableSchema).max(5).parse(input);
  const required: readonly string[] = requiredObservationTables[concept];
  const allowed: readonly string[] = [
    ...required,
    ...optionalObservationTables[concept],
  ];
  if (
    new Set(tables.map((t) => t.table)).size !== tables.length ||
    tables.some((t) => !allowed.includes(t.table))
  )
    throw new Error("Duplicate or unrelated observation table");
  const missing = required.filter((id) => !tables.some((t) => t.table === id));
  const reports = tables.map((t) =>
    checkObservationTable(t, recheckedTables.has(t.table)),
  );
  return {
    rubricVersion: observationRubricVersion,
    concept,
    missing,
    reports,
    canProceed: missing.length === 0 && reports.every((r) => r.canProceed),
    semanticReviewRequired: reports.some((r) => r.semanticReviewRequired),
  };
}
