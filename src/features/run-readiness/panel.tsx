"use client";
import { canManageResearch } from "@/features/auth/capabilities";
import { AdminReadiness } from "./admin-readiness";
import { TeacherReadiness } from "./teacher-readiness";
import { DialoguePreparation } from "./dialogue-preparation";
import { PackagePreparation } from "./package-preparation";
import { useState } from "react";
import Link from "next/link";
import { ClassScheduleSummary } from "./schedule-summary";
import type { RunReadiness } from "@/server/run-readiness/service";
import { PosttestSchedule } from "@/features/assessment/components/posttest-schedule";

function Preparation({
  run,
  instruments,
}: {
  run: RunReadiness["reports"][number];
  instruments: RunReadiness["instruments"];
}) {
  const [phase, setPhase] = useState<"PRE" | "POST">("PRE");
  const [output, setOutput] = useState("");
  const [error, setError] = useState("");
  const candidates = instruments.filter((i) => i.phase === phase);
  function prepare(form: HTMLFormElement) {
    setError("");
    setOutput("");
    const data = new FormData(form);
    const opensAt = String(data.get("opensAt")),
      closesAt = String(data.get("closesAt"));
    if (
      !/[+-]\d\d:\d\d$|Z$/.test(opensAt) ||
      !/[+-]\d\d:\d\d$|Z$/.test(closesAt) ||
      !Number.isFinite(Date.parse(opensAt)) ||
      !(Date.parse(closesAt) > Date.parse(opensAt))
    ) {
      setError("Isi waktu ISO dengan offset, dan waktu akhir sesudah awal.");
      return;
    }
    const selected = candidates.find((i) => i.id === data.get("instrumentId"));
    if (
      !selected ||
      (selected.status === "DRAFT" && !data.get("allowOwnerDraft"))
    ) {
      setError(
        "Pilih versi sesuai fase dan berikan opt-in eksplisit bila DRAFT.",
      );
      return;
    }
    setOutput(
      JSON.stringify(
        {
          runId: run.id,
          phase,
          instrumentId: selected.id,
          allowOwnerDraft: !!data.get("allowOwnerDraft"),
          durationSeconds: Number(data.get("durationSeconds")),
          opensAt,
          closesAt,
        },
        null,
        2,
      ),
    );
  }
  return (
    <details>
      <summary>Siapkan pilihan instrumen dan jadwal untuk operator</summary>
      <p>
        Form ini menyiapkan berkas, belum menyimpan konfigurasi. Operator
        menjalankan <code>pnpm assessment:configure</code> melalui stdin privat.
        Server memeriksa pasangan dan jadwal saat impor. Versi yang belum
        tersedia harus diimpor melalui <code>assessment:import</code>; tidak ada
        editor instrumen baru.
      </p>
      <form
        onChange={() => setOutput("")}
        onSubmit={(e) => {
          e.preventDefault();
          prepare(e.currentTarget);
        }}
        className="readiness-form"
      >
        <label>
          Fase
          <select
            value={phase}
            onChange={(e) => {
              setPhase(e.target.value as "PRE" | "POST");
              setOutput("");
            }}
          >
            <option>PRE</option>
            <option>POST</option>
          </select>
        </label>
        <label>
          Versi instrumen
          <select name="instrumentId" required key={phase} defaultValue="">
            <option value="">Pilih versi asli yang diimpor</option>
            {candidates.map((i) => (
              <option value={i.id} key={i.id}>
                {i.code} v{i.version} · {i.status} · pasangan {i.pairId}
              </option>
            ))}
          </select>
        </label>
        {!candidates.length && (
          <p>
            Belum ada versi non-fixture untuk fase ini. Peneliti menyediakan
            bahan; operator mengimpornya.
          </p>
        )}
        <label>
          <input type="checkbox" name="allowOwnerDraft" /> Izinkan DRAFT pemilik
          khusus DEVELOPMENT (bukan validasi penelitian)
        </label>
        <label>
          Durasi eksplisit (detik)
          <input
            name="durationSeconds"
            type="number"
            min="1"
            max="86400"
            required
          />
        </label>
        <label>
          Mulai (ISO, offset wajib)
          <input
            name="opensAt"
            type="text"
            placeholder="YYYY-MM-DDTHH:mm:ss+07:00"
            required
          />
        </label>
        <label>
          Selesai (ISO, offset wajib)
          <input
            name="closesAt"
            type="text"
            placeholder="YYYY-MM-DDTHH:mm:ss+07:00"
            required
          />
        </label>
        <button
          className="dash-button"
          disabled={
            !!(phase === "PRE" ? run.pre : run.post) || !candidates.length
          }
        >
          Siapkan berkas konfigurasi
        </button>
        {(phase === "PRE" ? run.pre : run.post) && (
          <p>
            Fase ini sudah dikunci. Perubahan memerlukan run baru melalui
            operator.
          </p>
        )}
      </form>
      {error && <p role="alert">{error}</p>}
      {output && (
        <div>
          <p role="status">
            Berkas siap ditinjau operator; belum diimpor atau disetujui.
          </p>
          <pre className="readiness-json">{output}</pre>
          <a
            className="dash-button"
            download={`assessment-${phase}.json`}
            href={`data:application/json;charset=utf-8,${encodeURIComponent(output)}`}
          >
            Unduh untuk operator
          </a>
        </div>
      )}
    </details>
  );
}

export function ReadinessPanel({ data }: { data: RunReadiness }) {
  const [selected, setSelected] = useState(data.reports[0]?.id ?? "");
  const run = data.reports.find((r) => r.id === selected);
  const time = (iso: string) =>
    new Date(iso).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" });
  if (data.role === "TEACHER") return <TeacherReadiness data={data} />;
  if (data.role === "ADMIN") return (
    <AdminReadiness data={data} run={run} onSelect={setSelected}>
      {run && <ConfigurationDetails key={run.id} run={run} data={data} />}
    </AdminReadiness>
  );
  return (
    <>
      <section className="dash-panel">
        <h1>Konfigurasi & kesiapan run</h1>
        <p>
          DEVELOPMENT · non-fixture · DRAFT. Pemeriksaan teknis tidak memberikan
          persetujuan penelitian. Konfigurasi tersimpan dan sumber terikat tidak
          dapat diganti; versi baru memerlukan run baru.
        </p>
        <p>
          Diperiksa server: {time(data.checkedAt)} WIB. Status ini bukan izin
          permanen; tindakan memeriksa ulang waktu, kewenangan dan prasyarat
          peserta.
        </p>
        <button
          className="dash-button"
          onClick={() => window.location.reload()}
        >
          Periksa ulang
        </button>
        <label className="readiness-select">
          Run dalam cakupan Anda
          <select
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
          >
            {data.reports.map((r) => (
              <option key={r.id} value={r.id}>
                {r.code}
              </option>
            ))}
          </select>
        </label>
        {!run && (
          <p>
            Belum ada run non-fixture dalam cakupan Anda. Operator perlu
            menyiapkan run DRAFT dan kelas melalui CLI.
          </p>
        )}
      </section>
      {run && (
        <>
          <section className="dash-panel">
            <h2>{run.code} · prasyarat</h2>
            <p>
              Siap berarti prasyarat konfigurasi terpenuhi. Tes tetap menunggu
              jendela, enrollment dan release; pencatatan awal juga memerlukan
              PRE final serta kelompok EXPERIMENTAL.
            </p>
            <ul>
              {run.requirements.map((r) => (
                <li key={r.code} className="readiness-item">
                  <strong>
                    {r.ready ? "Terpenuhi" : "Belum terpenuhi"} · {r.code}
                  </strong>
                  <p>{r.reason}</p>
                  {!r.ready && <p>{r.action}</p>}
                </li>
              ))}
            </ul>
          </section>
          <ConfigurationDetails run={run} data={data} />
          <section className="dash-panel">
            <h2>Release per kelas</h2>
            <ul>
              {run.classes.map((c) => (
                <li key={c.id}>
                  {c.code}:{" "}
                  {c.opensAt
                    ? `${time(c.opensAt)} — ${time(c.closesAt!)} WIB`
                    : "belum dirilis"}
                </li>
              ))}
            </ul>
            <p>
              Gunakan panel existing di bawah. Pembelajaran yang belum selesai
              tidak memblokir POST.
            </p>
          </section>
        </>
      )}
      <PosttestSchedule />
    </>
  );
}

function ConfigurationDetails({ run, data }: {
  run: RunReadiness["reports"][number];
  data: RunReadiness;
}) {
  return <>
          <section className="dash-panel">
            <h2>Versi dan jadwal yang dikunci</h2>
            {(["pre", "post"] as const).map((phase) => {
              const c = run[phase];
              return (
                <div key={phase}>
                  <h3>{phase.toUpperCase()}</h3>
                  {c ? (
                    <p>
                      Instrumen {c.instrumentId} · {c.durationSeconds} detik ·{" "}

                      {c.allowOwnerDraft
                        ? "DRAFT diizinkan untuk DEVELOPMENT"
                        : "Tanpa opt-in DRAFT"}
                    </p>
                  ) : (
                    <p>Belum dikonfigurasi.</p>
                  )}
                </div>
              );
            })}
            {canManageResearch(data.role) && (
              <Preparation
                key={run.id}
                run={run}
                instruments={data.instruments}
              />
            )}
            {canManageResearch(data.role) && (
              <details>
                <summary>Referensi validasi versi instrumen tersedia</summary>
                {data.instruments.map((i) => (
                  <div key={i.id}>
                    <h3>
                      {i.code} v{i.version} · {i.phase} · {i.status}
                    </h3>
                    {i.validationReferences.length ? (
                      <ul>
                        {i.validationReferences.map((ref, n) => (
                          <li key={n}>{ref}</li>
                        ))}
                      </ul>
                    ) : (
                      <p>
                        Belum ada bukti validasi; DRAFT hanya dapat dipilih
                        dengan opt-in DEVELOPMENT.
                      </p>
                    )}
                  </div>
                ))}
              </details>
            )}
          </section>
          <section className="dash-panel">
            <h2>Paket kegiatan, subkonsep dan media</h2>
            {run.learning ? (
              <>
                <p>
                  Versi {run.learning.version} · referensi review:{" "}
                  {run.learning.reviewReference}
                </p>
<ClassScheduleSummary classes={run.classes} />
                <h3>Target</h3>
                <ul>
                  {run.learning.targets.map((t) => (
                    <li key={t.id}>
                      {t.concept} · {t.id}
                    </li>
                  ))}
                </ul>
                <h3>Pertanyaan yang tersedia</h3>
                <ul>
                  {run.learning.questions.map((q) => (
                    <li key={q}>{q}</li>
                  ))}
                </ul>
                <p>
                  Referensi media:{" "}
                  {run.learning.mediaConfigured
                    ? "tercantum"
                    : "belum dicantumkan"}
                  . Media non-fixture tetap belum diaktifkan.
                </p>
              </>
            ) : (
              <p>Paket kegiatan belum diimpor.</p>
            )}
            <p>
              Peneliti melengkapi paket asli: versi, referensi review, pemetaan
              seluruh butir PRE tepat satu kali, prioritas/subkonsep, enam
              prompt orientasi/refleksi, jumlah penerapan dan rentang bersatuan.
              Operator mengimpor melalui{" "}
              <code>pnpm development:configure learning</code> dengan runId{" "}
              <code>{run.id}</code>, opensAt, closesAt dan package. Evaluator
              harus UNAVAILABLE. Paket seluruh tahap dan media masih menunggu bahan serta persetujuan
              pengelola.
            </p>
            {canManageResearch(data.role) && (
              <PackagePreparation
                key={run.id}
                runId={run.id}
                locked={!!run.learning}
              />
            )}
          </section>
          <section className="dash-panel">
            <h2>Materi dan referensi dialog/rubrik</h2>
            {canManageResearch(data.role) && <DialoguePreparation key={run.id} runId={run.id} indexId={run.index?.id} rubricVersion={run.learning?.version} locked={!!run.dialogue} />}
            <p>
              Indeks terikat:{" "}
              {run.index
                ? `${run.index.code} v${run.index.version} (${run.index.id})`
                : "belum tersedia"}
              .
            </p>
            {canManageResearch(data.role) && (
              <Link className="dash-button" href="/peneliti/materi">
                Lengkapi materi dan kaitkan indeks
              </Link>
            )}
            {run.dialogue ? (
              <>
                <p>
                  Naskah {run.dialogue.version} · rubrik{" "}
                  {run.dialogue.rubricVersion} · peninjau{" "}
                  {run.dialogue.reviewedBy}
                </p>
                <ul>
                  {run.dialogue.expertEvidence.map((ref, n) => (
                    <li key={n}>{ref}</li>
                  ))}
                </ul>
              </>
            ) : (
              <p>
                Referensi konfigurasi dialog/rubrik dan bukti yang kompatibel
                belum tersedia.
              </p>
            )}
            <p>
              Operator memakai <code>pnpm dialogue:configure</code> setelah
              paket dan indeks terikat. Naskah, kutipan, reviewer dan bukti ahli
              harus disediakan pihak berwenang; keberadaan referensi tidak
              mengesahkan penelitian.
            </p>
          </section>
  </>;
}
