import { canManageResearch } from "../../features/auth/capabilities";
import type { Database } from "../db/connection";
import type { Environment } from "../../config/env";
import { requireDevelopmentDatabase } from "../../config/env";
import { requireIdentity, type Identity } from "../auth/identity";
import { AppError } from "../http/errors";
import { transaction, mode } from "../assessment/service";
import { configurationState } from "./core";
import { dialogueSetup } from "./dialogue";
import { instrumentSchema } from "../assessment/instrument";
import { packageSchema } from "../learning/plan";
import { validationReferences } from "../research/validation";
import { approvedProtocol } from "../research/protocol";

export async function readRunReadiness(
  db: Database,
  env: Environment,
  identity: Identity | null,
) {
  const actor = requireIdentity(identity);
  if (actor.role !== "TEACHER" && !canManageResearch(actor.role))
    throw new AppError("FORBIDDEN", 403);
  requireDevelopmentDatabase(env);
  return transaction(db, async (c) => {
    await mode(c, env);
    const runs = (
      await c.query(
        `SELECT r.id FROM research_runs r WHERE NOT r.is_fixture AND
      ($1::boolean OR EXISTS(SELECT 1 FROM classes cl WHERE cl.research_run_id=r.id AND cl.teacher_account_id=$2 AND NOT cl.is_fixture)) ORDER BY r.code`,
        [canManageResearch(actor.role), actor.id],
      )
    ).rows;
    const instruments =
      canManageResearch(actor.role)
        ? (
            await c.query(
              "SELECT id,payload FROM instrument_versions WHERE NOT fixture ORDER BY code,version",
            )
          ).rows.flatMap((row) => {
            const p = instrumentSchema.safeParse(row.payload);
            if (!p.success || p.data.fixture || !p.data.form) return [];
            return [
              {
                id: row.id as string,
                code: p.data.code,
                version: p.data.version,
                phase: p.data.form.phase,
                status: p.data.status,
                pairId: p.data.form.pairId,
                validationReferences: validationReferences(p.data.validation),
              },
            ];
          })
        : [];
    const reports = [];
    for (const { id } of runs) {
      const s = await configurationState(c, id);
      const pack = packageSchema.safeParse(s.learning?.payload);
      const dialog = await dialogueSetup(
        c,
        id,
        pack.success ? pack.data.version : "",
      );
      const index = (
        await c.query(
          "SELECT i.id,i.code,i.version,i.fixture FROM run_material_indexes b JOIN material_indexes i ON i.id=b.index_id WHERE b.run_id=$1",
          [id],
        )
      ).rows[0];
      const classrooms = (
        await c.query(
          `SELECT cl.id,COALESCE(cl.name,cl.code) AS code,rel.opens_at,rel.closes_at,
        (a.enabled AND a.role='TEACHER' AND NOT a.is_fixture AND a.auth_user_id IS NOT NULL AND NOT cl.is_fixture) AS teacher_ready
        FROM classes cl JOIN accounts a ON a.id=cl.teacher_account_id LEFT JOIN posttest_releases rel ON rel.class_id=cl.id
        WHERE cl.research_run_id=$1 AND ($2::boolean OR cl.teacher_account_id=$3) ORDER BY cl.code`,
          [id, canManageResearch(actor.role), actor.id],
        )
      ).rows;
      const classStates: Awaited<ReturnType<typeof configurationState>>[] = [];
      for (const classroom of classrooms) classStates.push(await configurationState(c,id,classroom.id));
      const allScheduled = classStates.length > 0 && classStates.every(r => r.assessmentReady && r.learningReady);
      const classSchedules = (await c.query("SELECT * FROM class_schedules WHERE class_id=ANY($1::uuid[])",[classrooms.map(r => r.id)])).rows;
      const requirements = [
        {
          code: "RUN",
          ready: s.runReady,
          reason:
            "Run harus non-fixture DRAFT; aktivasi penelitian tidak tersedia.",
          action: "Peneliti membuat kegiatan melalui Kelola Kegiatan.",
        },
        {
          code: "CLASSES",
          ready:
            classrooms.length > 0 && classrooms.every((r) => r.teacher_ready),
          reason:
            "Kelas membutuhkan guru aktif non-fixture yang sudah diprovision untuk login.",
          action: "Peneliti membuat kelas dan menambahkan akun siswa yang tersedia melalui Kelola Kelas.",
        },
        {
          code: "PRE",
          ready: s.preReady,
          reason:
            "PRE membutuhkan versi asli sesuai fase, bukti validasi atau opt-in DRAFT, durasi dan jendela eksplisit.",
          action:
            "Peneliti memilih instrumen dan jadwal baru melalui Kelola Kegiatan.",
        },
        {
          code: "POST",
          ready: s.postReady,
          reason:
            "POST membutuhkan versi asli sesuai fase, bukti validasi atau opt-in DRAFT, durasi dan jendela eksplisit.",
          action:
            "Peneliti memilih instrumen dan jadwal baru melalui Kelola Kegiatan.",
        },
        {
          code: "PAIR",
          ready: s.pair,
          reason:
            "PRE/POST harus berbeda, pairId sama, slot/subkonsep/nomor sumber cocok, nomor 8→9 berurutan dan teks soal berbeda. Metadata bukan bukti paralel empiris.",
          action:
            "Sediakan pasangan instrumen melalui assessment:import; editor instrumen tidak tersedia.",
        },
        {
          code: "ORDER",
          ready: allScheduled,
          reason:
            "Pembukaan PRE ≤ pembelajaran < POST; PRE < POST. Cutoff kegiatan tetap pembukaan POST masing-masing kelas.",
          action:
            "Peneliti menyiapkan jadwal melalui Kelola Kegiatan. Jadwal dapat diubah sebelum kelas terkunci atau POST dirilis.",
        },
        {
          code: "LEARNING",
          ready: s.learningReady,
          reason:
            "Paket membutuhkan mapping lengkap, enam prompt awal, versi/referensi review, jumlah penerapan, rentang dan jendela pertemuan eksplisit.",
          action:
            "Peneliti memilih paket tersedia melalui Kelola Kegiatan; paket baru tetap disiapkan melalui prosedur impor.",
        },
        {
          code: "MATERIAL_INDEX",
          ready: !!index && !index.fixture,
          reason:
            "Indeks materi non-fixture harus sudah dikaitkan; binding bersifat immutable.",
          action:
            "Peneliti melengkapi review, publikasi, indeks dan binding melalui Kelola Materi.",
        },
        {
          code: "DIALOGUE",
          ready: dialog.ready,
          reason:
            dialog.reason +
            (dialog.missing.length
              ? ` Belum tersedia: ${dialog.missing.join(", ")}.`
              : ""),
          action:
            "Operator mengimpor naskah bersumber dan bukti ahli melalui dialogue:configure.",
        },
        {
          code: "FULL_LEARNING",
          ready: false,
          reason:
            "Evaluator dan transisi seluruh tahap non-fixture belum diimplementasikan. UNASSESSABLE tidak meloloskan tahap.",
          action:
            "Implementasikan paket remediasi yang disahkan dan verifikasi bukti validasinya.",
        },
        {
          code: "PROTOCOL",
          ready: approvedProtocol(s.run.protocol_version),
          reason:
            "JAWABAN_KONFIRMASI telah disahkan pemilik. Run baru harus menyimpan versi protokol tersebut.",
          action:
            "Gunakan protocolVersion confirmation-2026-12-15 saat provisioning; run lama tetap memakai versi asal.",
        },
        {
          code: "RESEARCH_APPROVAL",
          ready: false,
          reason:
            "Arah aktivasi telah disetujui pemilik; persetujuan lisan pembimbing telah dilaporkan pemilik. Implementasi runtime RESEARCH dan pengujian alur lengkap belum selesai.",
          action:
            "Selesaikan jalur penelitian; catat persetujuan lisan sesuai versi bahan sebelum aktivasi operasional.",
        },
      ];
      const assessment = (a: typeof s.pre) =>
        a
          ? {
              id: a.id,
              instrumentId: a.instrument_id,
              durationSeconds: a.duration_seconds,

              allowOwnerDraft: a.allow_owner_draft,
            }
          : null;
      reports.push({
        id: id as string,
        code: s.run.code as string,
        requirements,
        capabilities: {
          assessment: classStates.length > 0 && classStates.every(r => r.assessmentReady),
          learning: allScheduled,
          dialogue: dialog.ready,
          fullLearning: false,
          research: false,
        },
        pre: assessment(s.pre),
        post: assessment(s.post),
        learning:
          pack.success && s.learning
            ? {
                id: s.learning.id,
                version: pack.data.version,
                reviewReference: pack.data.reviewReference,
                questions: Object.keys(pack.data.prompts ?? {}),
                targets: pack.data.targets.map((t) => ({
                  id: t.id,
                  concept: t.concept,
                })),
                mediaConfigured: !!pack.data.media,

              }
            : null,
        index: index
          ? {
              id: index.id as string,
              code: index.code as string,
              version: index.version as number,
            }
          : null,
        dialogue: dialog.config
          ? {
              version: dialog.config.version,
              rubricVersion: dialog.config.rubricVersion,
              reviewedBy: dialog.config.reviewedBy,
              expertEvidence: dialog.config.expertEvidence,
            }
          : null,
        classes: classrooms.map((r) => ({
          schedule: classSchedules.find(s => s.class_id === r.id) as {pre_opens:string;pre_closes:string;post_opens:string;post_closes:string;learning_opens:string;learning_closes:string;meeting_windows:{opensAt:string;closesAt:string}[]|null}|undefined,
          ready: classStates[classrooms.indexOf(r)].assessmentReady && classStates[classrooms.indexOf(r)].learningReady,
          id: r.id as string,
          code: r.code as string,
          opensAt: r.opens_at?.toISOString() ?? null,
          closesAt: r.closes_at?.toISOString() ?? null,
        })),
      });
    }
    const now = (await c.query("SELECT clock_timestamp() AS now")).rows[0]
      .now as Date;
    return {
      checkedAt: now.toISOString(),
      role: actor.role,
      instruments,
      reports,
    };
  });
}
export type RunReadiness = Awaited<ReturnType<typeof readRunReadiness>>;
