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
    ? defaultActivityTemplate({
        ...catalog,
        templates: catalog.templates.filter(
          (t) => t.protocol === "confirmation-2026-12-15",
        ),
      })
    : undefined;
  const needsConsent = !!(
    catalog &&
    template &&
    activityNeedsDraftConsent(catalog, template)
  );
  useEffect(() => {
    let active = true;
    Promise.all([
      api<ResearchSchedule | null>("?workspace=1"),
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
  }, [revision]);
  function prepare(form: HTMLFormElement) {
    try {
      if (!template || !current) throw Error("Data jadwal belum siap. Muat ulang halaman lalu coba lagi.");
      const invalid = Array.from(form.elements).find(element => element instanceof HTMLInputElement && !element.validity.valid) as HTMLInputElement | undefined;
      if (invalid) {
        const stage = invalid.closest("fieldset")?.querySelector("legend")?.textContent ?? "Jadwal";
        const point = invalid.closest(".schedule-date-time")?.querySelector(".schedule-time-label")?.textContent?.toLowerCase() ?? "";
        throw Error(`${stage}: lengkapi ${invalid.type === "date" ? "tanggal" : "jam"} ${point} dengan nilai yang valid.`);
      }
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
        name: current.code,
        learningSourceRunId: template.id,
        preInstrumentId: template.preInstrumentId,
        postInstrumentId: template.postInstrumentId,
        materialIndexId: template.materialIndexId,
        allowOwnerDraft: false,
        copyDialogue: true,
        copyFollowup: template.hasFollowup,
        pre: { ...window("pre"), durationMinutes: 45 },
        post: { ...window("post"), durationMinutes: 45 },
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
      await api("", { ...review, allowOwnerDraft: needsConsent && consent });
      setReview(null);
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
      ) : current.scheduled ? (
        <>
          <section className="dash-panel">
            <h2>Jadwal penelitian tersimpan</h2>
            <p>Jadwal ini berlaku untuk seluruh kelas dan peserta yang terdaftar dalam penelitian saat ini. Akses posttest dibuka per kelas melalui tabel Pembukaan posttest di bawah.</p>
            <dl>
              {[
                ["Pretest", current.pre],
                ...current.meetings.map(
                  (m, i) => [`Pembelajaran ${i + 1}`, m] as const,
                ),
                ["Posttest", current.post],
              ].map(([label, w]) => {
                const window = w as ResearchSchedule["pre"];
                return (
                  <div key={String(label)}>
                    <dt>{String(label)}</dt>
                    <dd>
                      {window
                        ? `${time(window.opensAt)} – ${time(window.closesAt)} WIB`
                        : "Belum tersedia"}
                    </dd>
                  </div>
                );
              })}
            </dl>
            <p>
              Pretest dan posttest masing-masing 45 menit. Jadwal tersimpan
              dipertahankan untuk menjaga riwayat penelitian.
            </p>
            <Link className="dash-button" href="/peneliti/kelas">
              Buka kelas untuk melihat progres →
            </Link>
          </section>
          <PosttestSchedule />
        </>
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
              <legend>Atur tanggal dan jam</legend>
              <p className="schedule-form-hint">Isi tanggal dan jam mulai serta selesai pada setiap tahap. Semua waktu menggunakan WIB (UTC+7). Jadwal dapat diedit sebelum disimpan.</p>
              {fields("pre", "1. Pretest · 45 menit")}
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
              {fields("post", "3. Posttest · 45 menit")}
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
                Jadwal tidak dapat diubah setelah disimpan. Kelas, peserta, dan
                riwayat sebelumnya tetap tersimpan.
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
    </>
  );
}
