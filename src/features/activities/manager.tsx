"use client";
import Link from "next/link";
import {
  activityNeedsDraftConsent,
  availableActivityTemplates,
  defaultActivityTemplate,
} from "./defaults";
import { useEffect, useRef, useState } from "react";
import {
  activityStateLabels,
  createActivitySchema,
  type ActivityCatalog,
  type ActivitySummary,
  type CreateActivity,
} from "./contracts";

async function api<T>(path: string, body?: CreateActivity): Promise<T> {
  const response = await fetch(
    `/api/activities${path}`,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : { cache: "no-store" },
  );
  const result = await response.json();
  if (!response.ok)
    throw new Error(result.error?.message ?? "Kegiatan belum dapat dimuat.");
  return result.data as T;
}
const time = (value: string) =>
  new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(value));
function TimeFields({
  prefix,
  label,
  duration,
}: {
  prefix: string;
  label: string;
  duration?: number;
}) {
  return (
    <fieldset className="activity-time-field">
      <legend>{label}</legend>
      <div className="activity-time-grid">
        <label htmlFor={`${prefix}-start`}>
          Mulai / buka akses
          <input
            id={`${prefix}-start`}
            name={`${prefix}Start`}
            type="datetime-local"
            required
          />
        </label>
        <label htmlFor={`${prefix}-end`}>
          Selesai / tutup akses
          <input
            id={`${prefix}-end`}
            name={`${prefix}End`}
            type="datetime-local"
            required
          />
        </label>
        {duration !== undefined && (
          <p className="activity-help">
            Durasi pengerjaan: {duration} menit per siswa.
          </p>
        )}
      </div>
    </fieldset>
  );
}
export function ActivityManager() {
  const [catalog, setCatalog] = useState<ActivityCatalog | null>(null);
  const [activities, setActivities] = useState<ActivitySummary[]>([]);
  const [page, setPage] = useState(1),
    [hasMore, setHasMore] = useState(false),
    [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const [creating, setCreating] = useState(false),
    [source, setSource] = useState("");
  const [draft, setDraft] = useState(false),
    [continuation, setContinuation] = useState(false);
  const [review, setReview] = useState<CreateActivity | null>(null),
    [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<{ id: string; name: string } | null>(null);
  const lock = useRef(false),
    receipt = useRef<{ signature: string; id: string } | null>(null);
  const selected = catalog?.templates.find((t) => t.id === source);
  const fixedDuration = selected?.protocol === "confirmation-2026-12-15";
  const pre = selected?.preInstrumentId;
  const post = selected?.postInstrumentId;
  const material = selected?.materialIndexId;
  const needsDraftConsent = !!(
    catalog &&
    selected &&
    activityNeedsDraftConsent(catalog, selected)
  );
  const availableTemplates = catalog ? availableActivityTemplates(catalog) : [];
  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const [list, choices] = await Promise.all([
          api<{ activities: ActivitySummary[]; hasMore: boolean }>(
            `?page=${page}`,
          ),
          api<ActivityCatalog>("?catalog=1"),
        ]);
        if (active) {
          setActivities(list.activities);
          setHasMore(list.hasMore);
          setCatalog(choices);
        }
      } catch (e) {
        if (active)
          setError(e instanceof Error ? e.message : "Gagal memuat kegiatan.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [page, revision]);
  function applyTemplate(id: string) {
    const t = id
      ? availableTemplates.find((t) => t.id === id)
      : catalog
        ? defaultActivityTemplate(catalog)
        : undefined;
    setSource(t?.id ?? "");
    setDraft(false);
    setError("");
    setReview(null);
    setSaved(null);
    setCreating(true);
    setContinuation(false);
  }
  function prepare(form: HTMLFormElement) {
    setError("");
    if (!selected || !availableTemplates.some((t) => t.id === selected.id)) {
      setError(
        "Paket penelitian belum lengkap. Periksa Konfigurasi & kesiapan terlebih dahulu.",
      );
      return;
    }
    const data = new FormData(form);
    const date = (name: string) => {
      const value = String(data.get(name) ?? "");
      // The form always uses Jakarta time, independent of the browser timezone.
      return new Date(
        `${value.length === 16 ? value + ":00" : value}+07:00`,
      ).toISOString();
    };
    try {
      const window = (prefix: string) => ({
        opensAt: date(`${prefix}Start`),
        closesAt: date(`${prefix}End`),
      });
      const fields = {
        name: String(data.get("name") ?? ""),
        learningSourceRunId: source,
        preInstrumentId: pre,
        postInstrumentId: post,
        materialIndexId: material,
        allowOwnerDraft: needsDraftConsent && draft,
        copyDialogue: selected.hasDialogue,
        copyFollowup: selected.hasFollowup,
        pre: {
          ...window("pre"),
          durationMinutes: fixedDuration ? 45 : selected.preMinutes,
        },
        post: {
          ...window("post"),
          durationMinutes: fixedDuration ? 45 : selected.postMinutes,
        },
        meetings: [
          window("learning"),
          ...(continuation ? [window("continuation")] : []),
        ],
      };
      const signature = JSON.stringify(fields);
      if (receipt.current?.signature !== signature)
        receipt.current = { signature, id: crypto.randomUUID() };
      const parsed = createActivitySchema.safeParse({
        ...fields,
        requestId: receipt.current!.id,
      });
      if (!parsed.success) {
        setError(parsed.error.issues[0]?.message ?? "Periksa isian kegiatan.");
        return;
      }
      if (Date.parse(parsed.data.pre.opensAt) <= Date.now()) {
        setError("Waktu mulai pretest harus berada di masa depan.");
        return;
      }
      setReview(parsed.data);
    } catch {
      setError("Lengkapi semua tanggal dan waktu kegiatan dalam WIB.");
    }
  }
  async function save() {
    if (!review || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await api<{ id: string; name: string }>("", review);
      setSaved(result);
      setReview(null);
      setCreating(false);
      setPage(1);
      setRevision((v) => v + 1);
      receipt.current = null;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menyimpan kegiatan.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <section className="dash-panel class-manager activity-manager">
      <header className="class-page-header">
        <p className="class-eyebrow">Persiapan pelaksanaan</p>
        <h1>Kelola Kegiatan</h1>
        <p className="class-page-description">
          Cukup isi nama dan jadwal kegiatan. Soal, materi, dan chatbot
          disiapkan otomatis dari paket penelitian.
        </p>
      </header>
      <aside className="class-schedule-note">
        <strong>Kegiatan baru, riwayat lama tetap tersimpan</strong>
        <p>
          Setelah kegiatan tersimpan, buat kelas dan tambahkan peserta. Kegiatan
          baru tidak mengubah jawaban maupun hasil tes sebelumnya.
        </p>
      </aside>
      {error && (
        <p className="class-notice class-notice-error" role="alert">
          {error}{" "}
          {!creating && (
            <button onClick={() => setRevision((v) => v + 1)}>
              Muat ulang
            </button>
          )}
        </p>
      )}
      {saved && (
        <div className="class-notice class-notice-success" role="status">
          <strong>Kegiatan “{saved.name}” berhasil dibuat.</strong>
          <p>
            Langkah berikutnya: buat kelas, tetapkan guru, lalu tambahkan siswa.
          </p>
          <Link
            className="class-primary-link"
            href={`/peneliti/kelas?kegiatan=${saved.id}`}
          >
            Lanjut buat kelas →
          </Link>
        </div>
      )}
      {loading ? (
        <p role="status">Memuat kegiatan…</p>
      ) : (
        <>
          <div className="class-list-toolbar">
            <h2>Pelaksanaan kegiatan</h2>
            <button
              className="class-primary-button"
              disabled={!catalog}
              onClick={() => applyTemplate("")}
            >
              + Buat kegiatan
            </button>
          </div>
          {creating && catalog && (
            <section
              className="class-section"
              aria-labelledby="create-activity-title"
            >
              <h2 id="create-activity-title">Buat kegiatan baru</h2>
              <form
                className="activity-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  prepare(e.currentTarget);
                }}
              >
                <fieldset
                  disabled={busy || !!review}
                  className="activity-form-fields"
                >
                  <legend>Nama kegiatan</legend>
                  <label htmlFor="activity-name">
                    Nama kegiatan
                    <input
                      id="activity-name"
                      name="name"
                      required
                      minLength={3}
                      maxLength={100}
                      placeholder="Contoh: Pembelajaran Fluida — Januari 2027"
                    />
                  </label>
                  {selected ? (
                    <div className="activity-help">
                      <p>
                        Soal pretest, posttest, materi, dan chatbot mengikuti
                        paket penelitian secara otomatis.
                      </p>
                      <details>
                        <summary>Lihat paket yang digunakan</summary>
                        <p>
                          Sumber: {selected.name} · versi{" "}
                          {selected.packageVersion}
                        </p>
                        <p>
                          Pretest:{" "}
                          {catalog.instruments.find((i) => i.id === pre)?.label}
                        </p>
                        <p>
                          Posttest:{" "}
                          {
                            catalog.instruments.find((i) => i.id === post)
                              ?.label
                          }
                        </p>
                        <p>
                          Materi:{" "}
                          {
                            catalog.materials.find((m) => m.id === material)
                              ?.label
                          }
                        </p>
                      </details>
                    </div>
                  ) : (
                    <p role="status">
                      Belum ada paket penelitian lengkap dengan soal, materi,
                      dan chatbot. Siapkan melalui{" "}
                      <Link href="/peneliti/konfigurasi">
                        Konfigurasi &amp; kesiapan
                      </Link>{" "}
                      terlebih dahulu.
                    </p>
                  )}
                </fieldset>
                <fieldset
                  disabled={busy || !!review}
                  className="activity-form-fields"
                >
                  <legend>Jadwal kegiatan · WIB (UTC+7)</legend>
                  <p className="activity-help">
                    Isi tanggal baru secara eksplisit. Urutan: pretest →
                    pembelajaran → posttest. Guru memilih waktu akses posttest
                    di dalam rentang yang Anda tetapkan.
                  </p>
                  {fixedDuration && (
                    <p>
                      Protokol paket ini menetapkan durasi tes 45 menit,
                      pertemuan pembelajaran maksimal 90 menit, dan lanjutan
                      opsional maksimal 20 menit.
                    </p>
                  )}
                  <TimeFields
                    prefix="pre"
                    label="1. Pretest"
                    duration={fixedDuration ? 45 : (selected?.preMinutes ?? 45)}
                  />
                  <TimeFields
                    prefix="learning"
                    label="2. Pertemuan pembelajaran"
                  />
                  {fixedDuration && (
                    <label className="class-choice">
                      <input
                        type="checkbox"
                        checked={continuation}
                        onChange={(e) => setContinuation(e.target.checked)}
                      />{" "}
                      Tambahkan pertemuan lanjutan (maksimal 20 menit).
                    </label>
                  )}
                  {continuation && (
                    <TimeFields
                      prefix="continuation"
                      label="Pertemuan lanjutan"
                    />
                  )}
                  <TimeFields
                    prefix="post"
                    label="3. Posttest"
                    duration={
                      fixedDuration ? 45 : (selected?.postMinutes ?? 45)
                    }
                  />
                </fieldset>
                {!review && (
                  <div className="class-actions">
                    <button
                      type="submit"
                      className="class-primary-button"
                      disabled={busy || !selected}
                    >
                      Tinjau kegiatan
                    </button>
                    <button type="button" onClick={() => setCreating(false)}>
                      Batal
                    </button>
                  </div>
                )}
              </form>
              {review && (
                <section
                  className="class-review"
                  aria-labelledby="activity-review-title"
                >
                  <h3 id="activity-review-title">Periksa sebelum menyimpan</h3>
                  <p>
                    <strong>{review.name}</strong>
                  </p>
                  <p>
                    Paket: {selected?.packageVersion} · Materi:{" "}
                    {catalog.materials.find((m) => m.id === material)?.label}
                  </p>
                  <p>
                    Pretest:{" "}
                    {catalog.instruments.find((i) => i.id === pre)?.label}
                    <br />
                    Posttest:{" "}
                    {catalog.instruments.find((i) => i.id === post)?.label}
                  </p>
                  <dl className="activity-review-dates">
                    <div>
                      <dt>
                        Pretest · {review.pre.durationMinutes} menit/siswa
                      </dt>
                      <dd>
                        {time(review.pre.opensAt)} – {time(review.pre.closesAt)}{" "}
                        WIB
                      </dd>
                    </div>
                    {review.meetings.map((w, i) => (
                      <div key={i}>
                        <dt>Pembelajaran {i + 1}</dt>
                        <dd>
                          {time(w.opensAt)} – {time(w.closesAt)} WIB
                        </dd>
                      </div>
                    ))}
                    <div>
                      <dt>
                        Posttest · {review.post.durationMinutes} menit/siswa
                      </dt>
                      <dd>
                        {time(review.post.opensAt)} –{" "}
                        {time(review.post.closesAt)} WIB
                      </dd>
                    </div>
                  </dl>
                  <p>
                    Chatbot:{" "}
                    {review.copyDialogue
                      ? "salin konfigurasi"
                      : "belum dikonfigurasi"}
                    . Tindak lanjut:{" "}
                    {review.copyFollowup ? "salin bahan" : "tidak disalin"}.
                  </p>
                  <p>
                    Jadwal disimpan sebagai pelaksanaan baru. Untuk perubahan
                    setelah tersimpan, buat pelaksanaan baru agar riwayat tetap
                    utuh.
                  </p>
                  {needsDraftConsent && (
                    <label className="class-choice">
                      <input
                        type="checkbox"
                        checked={draft}
                        disabled={busy}
                        onChange={(e) => {
                          setDraft(e.target.checked);
                          setReview({
                            ...review,
                            allowOwnerDraft: e.target.checked,
                          });
                        }}
                      />{" "}
                      Soal masih berstatus draf. Saya mengizinkan penggunaannya
                      untuk uji coba DEVELOPMENT ini; ini bukan validasi
                      instrumen.
                    </label>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setReview(null)}
                  >
                    Ubah isian
                  </button>{" "}
                  <button
                    type="button"
                    className="class-primary-button"
                    disabled={busy || (needsDraftConsent && !draft)}
                    onClick={() => void save()}
                  >
                    {busy ? "Menyimpan…" : "Simpan kegiatan"}
                  </button>
                </section>
              )}
            </section>
          )}
          {!activities.length ? (
            <div className="class-empty">
              <strong>Belum ada kegiatan</strong>
              <p>
                Buat pelaksanaan baru dari instrumen dan paket yang tersedia.
              </p>
            </div>
          ) : (
            <div className="class-card-grid">
              {activities.map((a) => (
                <article key={a.id} className="class-card">
                  <header>
                    <p className="class-eyebrow">
                      {activityStateLabels[a.state]}
                    </p>
                    <h2>{a.name}</h2>
                  </header>
                  <p>{a.classes} kelas terdaftar</p>
                  <dl className="activity-review-dates">
                    <div>
                      <dt>Pretest</dt>
                      <dd>
                        {a.pre
                          ? `${time(a.pre.opensAt)} – ${time(a.pre.closesAt)} WIB`
                          : "Belum tersedia"}
                      </dd>
                    </div>
                    <div>
                      <dt>Posttest</dt>
                      <dd>
                        {a.post
                          ? `${time(a.post.opensAt)} – ${time(a.post.closesAt)} WIB`
                          : "Belum tersedia"}
                      </dd>
                    </div>
                  </dl>
                  {(a.state === "EXPIRED" ||
                    a.state === "ENROLLMENT_CLOSED") && (
                    <p className="activity-help">
                      Jadwal penerimaan peserta baru telah berakhir. Kelas lama
                      dan hasilnya tetap tersimpan.
                    </p>
                  )}
                  <div className="class-actions">
                    {(a.state === "SCHEDULED" || a.state === "OPEN") && (
                      <Link
                        className="class-primary-link"
                        href={`/peneliti/kelas?kegiatan=${a.id}`}
                      >
                        Buat kelas
                      </Link>
                    )}
                    <button
                      disabled={!availableTemplates.some((t) => t.id === a.id)}
                      onClick={() => {
                        applyTemplate(a.id);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                    >
                      Salin ke jadwal baru
                    </button>
                    <Link
                      className="class-secondary-link"
                      href="/peneliti/konfigurasi"
                    >
                      Periksa kesiapan
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
          <nav aria-label="Halaman kegiatan">
            <button disabled={page === 1} onClick={() => setPage((v) => v - 1)}>
              Sebelumnya
            </button>
            <span>Halaman {page}</span>
            <button disabled={!hasMore} onClick={() => setPage((v) => v + 1)}>
              Berikutnya
            </button>
          </nav>
        </>
      )}
    </section>
  );
}
