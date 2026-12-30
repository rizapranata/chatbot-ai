"use client";
import Link from "next/link";
import { ScheduleDateTime } from "./schedule-date-time";
import { useEffect, useRef, useState } from "react";
import {
  createActivitySchema,
  type ActivityCatalog,
  type CreateActivity,
} from "../activities/contracts";
import {
  activityNeedsDraftConsent,
  defaultActivityTemplate,
} from "../activities/defaults";
import { PosttestSchedule } from "../assessment/components/posttest-schedule";
import type { ResearchSchedule } from "./schedule-contracts";

async function api<T>(query: string, body?: CreateActivity): Promise<T> {
  const r = await fetch(
    `/api/activities${query}`,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : { cache: "no-store" },
  );
  const json = await r.json();
  if (!r.ok) throw Error(json.error?.message ?? "Jadwal belum dapat dimuat.");
  return json.data;
}
const time = (value: string) =>
  new Date(value).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" });

export function ResearchSchedulePage() {
  const [current, setCurrent] = useState<ResearchSchedule | null>(null);
  const [runId, setRunId] = useState("");
  const [savedMessage, setSavedMessage] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [catalog, setCatalog] = useState<ActivityCatalog | null>(null);
  const [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const [revision, setRevision] = useState(0),
    [busy, setBusy] = useState(false);
  const [continuation, setContinuation] = useState(false),
    [consent, setConsent] = useState(false);
  const [review, setReview] = useState<CreateActivity | null>(null);
  const receipt = useRef<{ signature: string; id: string } | null>(null);
  const lock = useRef(false);
  const feedback = useRef<HTMLDivElement>(null);
  const reviewPanel = useRef<HTMLElement>(null);
  useEffect(() => {
    const target = error ? feedback.current : review ? reviewPanel.current : null;
    target?.focus();
    target?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [error, review]);
  const template = catalog
    ? (current?.scheduled ? catalog.templates.find(t => t.id === current.id) : undefined) ?? defaultActivityTemplate({
        ...catalog,
        templates: catalog.templates.filter(
          (t) => t.protocol === "confirmation-2026-12-15",
        ),
      })
    : undefined;
  const needsConsent = !!(
    !current?.scheduled && catalog &&
    template &&
    activityNeedsDraftConsent(catalog, template)
  );
  useEffect(() => {
    let active = true;
    Promise.all([
      api<ResearchSchedule | null>(`?workspace=1${runId ? `&runId=${encodeURIComponent(runId)}` : ""}`),
      api<ActivityCatalog>("?catalog=1"),
    ])
      .then(([research, choices]) => {
        if (active) {
          setCurrent(research);
          setCatalog(choices);
          setError("");
        }
      })
      .catch((e) => {
        if (active)
          setError(e instanceof Error ? e.message : "Gagal memuat jadwal.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [revision,runId]);
  function prepare(form: HTMLFormElement) {
    try {
      if (!template || !current) throw Error("Data jadwal belum siap. Muat ulang halaman lalu coba lagi.");
      const invalid = Array.from(form.elements).find(element => element instanceof HTMLInputElement && !element.validity.valid) as HTMLInputElement | undefined;
      if (invalid) {
        const stage = invalid.closest("fieldset")?.querySelector("legend")?.textContent ?? "Jadwal";
        const point = invalid.closest(".schedule-date-time")?.querySelector(".schedule-time-label")?.textContent?.toLowerCase() ?? "";
        throw Error(`${stage}: lengkapi ${invalid.type === "date" ? "tanggal" : "jam"} ${point} dengan nilai yang valid.`);
      }
      if (!selected.length) throw Error("Pilih minimal satu kelas yang memiliki peserta aktif dan belum terkunci.");
      const data = new FormData(form);
      const window = (prefix: string) => ({
        opensAt: new Date(
          `${data.get(`${prefix}Start`)}:00+07:00`,
        ).toISOString(),
        closesAt: new Date(
          `${data.get(`${prefix}End`)}:00+07:00`,
        ).toISOString(),
      });
      const fields = {
        targetRunId: current.id,
        classIds: selected,
        expectedRevisions: Object.fromEntries(current.classes.filter(c => selected.includes(c.id)).map(c => [c.id,c.revision])),
        name: current.code,
        learningSourceRunId: template.id,
        preInstrumentId: template.preInstrumentId,
        postInstrumentId: template.postInstrumentId,
        materialIndexId: template.materialIndexId,
        allowOwnerDraft: current.scheduled ? template.allowOwnerDraft : false,
        copyDialogue: true,
        copyFollowup: template.hasFollowup,
        pre: { ...window("pre"), durationMinutes: template.preMinutes },
        post: { ...window("post"), durationMinutes: template.postMinutes },
        meetings: [
          window("learning"),
          ...(continuation ? [window("continuation")] : []),
        ],
      };
      const signature = JSON.stringify(fields);
      if (receipt.current?.signature !== signature)
        receipt.current = { signature, id: crypto.randomUUID() };
      const result = createActivitySchema.safeParse({
        ...fields,
        requestId: receipt.current!.id,
      });
      if (!result.success) {
        const issue = result.error.issues[0];
        const stage = issue?.path[0] === "pre" ? "Pretest: " : issue?.path[0] === "post" ? "Posttest: " : "";
        throw Error(stage + (issue?.message === "Rentang tes harus mencukupi durasi pengerjaan." ? "Waktu selesai harus minimal 45 menit setelah waktu mulai." : issue?.message ?? "Periksa jadwal."));
      }
      if (Date.parse(result.data.pre.opensAt) <= Date.now())
        throw Error("Jadwal pretest harus di masa depan.");
      const dayInWib = (value: string) =>
        new Date(value).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
      result.data.meetings.forEach((meeting, index) => {
        const label = index === 0 ? "Pembelajaran" : "Lanjutan pembelajaran";
        const maxMinutes = index === 0 ? 90 : 20;
        if (Date.parse(meeting.closesAt) - Date.parse(meeting.opensAt) > maxMinutes * 60000)
          throw Error(`${label}: waktu selesai harus maksimal ${maxMinutes} menit setelah waktu mulai.`);
        if (dayInWib(meeting.opensAt) !== dayInWib(meeting.closesAt))
          throw Error(`${label}: waktu mulai dan selesai harus pada tanggal yang sama dalam WIB.`);
      });
      setError("");
      setConsent(false);
      setReview(result.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Lengkapi jadwal dalam WIB.");
    }
  }
  async function save() {
    if (!review || lock.current || (needsConsent && !consent)) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await api("", { ...review, allowOwnerDraft: current?.scheduled ? review.allowOwnerDraft : needsConsent && consent });
      setSavedMessage(`Jadwal tersimpan untuk ${review.classIds?.length ?? 0} kelas.`);
      setReview(null);
      setSelected([]);
      setLoading(true);
      setRevision((v) => v + 1);
    } catch (e) {
      setReview(null);
      setConsent(false);
      setError(e instanceof Error ? e.message : "Gagal menyimpan jadwal.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const fields = (prefix: string, label: string) => (
    <fieldset className="activity-time-field">
      <legend>{label}</legend>
      <div className="activity-time-grid">
        <ScheduleDateTime name={`${prefix}Start`} label="Mulai" />
        <ScheduleDateTime name={`${prefix}End`} label="Selesai" />
      </div>
    </fieldset>
  );
  return (
    <>
      <header className="class-page-header">
        <p className="eyebrow">Langkah 2 dari 3</p>
        <h1>Jadwal</h1>
        <p>
          Atur waktu pretest, pembelajaran Fluida Statis, dan posttest untuk
          kelas yang telah disiapkan.
        </p>
      </header>
      {error && (!current || current.scheduled || !template) && (
        <p role="alert">
          {error}{" "}
          <button onClick={() => setRevision((v) => v + 1)}>Muat ulang</button>
        </p>
      )}
      {current && <label>Pelaksanaan penelitian
        <select value={current.id} disabled={busy} onChange={e => {setRunId(e.target.value);setSelected([]);setReview(null);setSavedMessage("");setLoading(true);}}>
          {current.runs.map(r => <option key={r.id} value={r.id}>{r.code}</option>)}
        </select>
      </label>}
      {savedMessage && <p role="status">{savedMessage}</p>}
      {loading ? (
        <p role="status">Memuat jadwal…</p>
      ) : !current ? (
        <section className="dash-panel">
          <h2>Siapkan kelas terlebih dahulu</h2>
          <p>Buat kelas dan tambahkan peserta sebelum mengatur jadwal.</p>
          <Link className="dash-button primary" href="/peneliti/kelas">
            Kelas &amp; peserta →
          </Link>
        </section>
      ) : !template ? (
        <section className="dash-panel">
          <h2>Bahan pembelajaran belum siap</h2>
          <p>
            Kelas dan peserta sudah dapat disiapkan. Pengelola teknis perlu
            melengkapi paket Fluida Statis sebelum jadwal disimpan.
          </p>
          <details>
            <summary>Bantuan persiapan</summary>
            <Link href="/peneliti/konfigurasi">Periksa kesiapan bahan</Link>
          </details>
        </section>
      ) : (
        <section className="dash-panel">
          <p>
            Jadwal ini berlaku untuk kelas dalam penelitian saat ini. Soal,
            materi, dan chatbot disiapkan otomatis. Semua waktu dalam WIB.
          </p>
          <form
            key={current.id}
            className="activity-form research-schedule-form"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              prepare(e.currentTarget);
            }}
          >
            <fieldset
              disabled={busy || !!review}
              className="activity-form-fields"
            >
              <legend>Pilih kelas dan atur waktu</legend>
              <p>Pelaksanaan: {current.code}. Pilih minimal satu kelas. Kelas kosong dan kelas terkunci tidak dapat dijadwalkan.</p>
              {current.classes.map(c => <label className="class-choice" key={c.id}>
                <input type="checkbox" checked={selected.includes(c.id)} disabled={c.locked || c.members === 0}
                  onChange={e => setSelected(ids => e.target.checked ? [...ids,c.id] : ids.filter(id => id !== c.id))} />
                <span><strong>{c.name}</strong> · Guru {c.teacher} · {c.members} anggota aktif{c.locked ? " · Terkunci" : ""}
                  <small>{c.participants.join(", ") || "Belum ada peserta"}</small></span>
              </label>)}
              <p className="schedule-form-hint">Isi tanggal dan jam mulai serta selesai pada setiap tahap. Semua waktu menggunakan WIB (UTC+7). Jadwal dapat diedit sebelum disimpan.</p>
              {fields("pre", `1. Pretest · ${template.preMinutes} menit`)}
              {fields("learning", "2. Pembelajaran · maksimal 90 menit")}
              <label className="class-choice">
                <input
                  type="checkbox"
                  checked={continuation}
                  onChange={(e) => setContinuation(e.target.checked)}
                />
                Tambahkan lanjutan pembelajaran (maksimal 20 menit sebelum
                posttest)
              </label>
              {continuation && fields("continuation", "Lanjutan pembelajaran")}
              {fields("post", `3. Posttest · ${template.postMinutes} menit`)}
            </fieldset>
            {error && <div ref={feedback} tabIndex={-1} className="schedule-error" role="alert"><strong>Jadwal belum dapat dilanjutkan.</strong><p>{error}</p></div>}
            {!review && <p className="schedule-form-hint">Langkah berikutnya: tinjau ringkasan, lalu tekan Simpan jadwal. Data belum tersimpan saat mengisi formulir.</p>}
            {!review && (
              <button className="dash-button primary" type="submit">
                Tinjau jadwal
              </button>
            )}
          </form>
          {review && (
            <section className="class-review" ref={reviewPanel} tabIndex={-1} aria-label="Tinjauan jadwal">
              <h2>Periksa jadwal sebelum menyimpan</h2>
              <p>{current.classes.filter(c => review.classIds?.includes(c.id)).map(c => `${c.name} (${c.members} peserta)`).join("; ")}</p>
              {[
                { label: "Pretest", ...review.pre },
                ...review.meetings.map((m, i) => ({
                  label: `Pembelajaran ${i + 1}`,
                  ...m,
                })),
                { label: "Posttest", ...review.post },
              ].map((w) => (
                <p key={w.label}>
                  <strong>{w.label}:</strong> {time(w.opensAt)} –{" "}
                  {time(w.closesAt)} WIB
                </p>
              ))}
              <p>
                Jadwal dapat diubah sebelum kegiatan dimulai atau pembukaan posttest dicatat. Peserta mengikuti keanggotaan aktif kelas sampai terkunci.
              </p>
              {needsConsent && (
                <label className="class-choice">
                  <input
                    type="checkbox"
                    checked={consent}
                    disabled={busy}
                    onChange={(e) => setConsent(e.target.checked)}
                  />
                  Soal masih draf. Saya mengizinkan uji coba DEVELOPMENT ini;
                  persetujuan ini bukan validasi instrumen.
                </label>
              )}
              <button disabled={busy} onClick={() => setReview(null)}>
                Ubah jadwal
              </button>{" "}
              <button
                className="dash-button primary"
                disabled={busy || (needsConsent && !consent)}
                onClick={() => void save()}
              >
                {busy ? "Menyimpan…" : "Simpan jadwal"}
              </button>
            </section>
          )}
        </section>
      )}
      {current && !loading && <section className="dash-panel">
        <h2>Jadwal per kelas · WIB</h2>
        {current.classes.map(c => <article key={c.id}>
          <h3>{c.name} · {c.teacher}</h3>
          {!c.revision ? <p>Belum dijadwalkan — akses kegiatan belum tersedia.</p> :
            <dl>{[["Pretest",c.pre],...c.meetings.map((m,i) => [`Pertemuan ${i+1}`,m]),["Posttest",c.post]].map(([label,w]) => {
              const window = w as ResearchSchedule["pre"];
              return <div key={String(label)}><dt>{String(label)}</dt><dd>{window ? `${time(window.opensAt)} – ${time(window.closesAt)} WIB` : "Belum tersedia"}</dd></div>;
            })}</dl>}
        </article>)}
      </section>}
      <PosttestSchedule key={revision} />
    </>
  );
}
