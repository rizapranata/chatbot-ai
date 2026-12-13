"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { MaterialEditor } from "./editor";
import {
  jobLabel,
  list,
  request,
  stateLabel,
  type Index,
  type Job,
  type Material,
  type Run,
} from "./client";

// Retain command keys across a lost response/reload. The server checks payload equality.
function commandKey(payload: unknown) {
  const key = `material-command:${JSON.stringify(payload)}`;
  try {
    const old = sessionStorage.getItem(key);
    if (old) return old;
    const id = crypto.randomUUID();
    sessionStorage.setItem(key, id);
    return id;
  } catch {
    return crypto.randomUUID();
  }
}
export function MaterialManager() {
  const [drafts, setDrafts] = useState<Material[]>([]),
    [documents, setDocuments] = useState<Material[]>([]),
    [indexes, setIndexes] = useState<Index[]>([]),
    [runs, setRuns] = useState<Run[]>([]),
    [jobs, setJobs] = useState<Job[]>([]),
    [models, setModels] = useState<{ model: string }[]>([]);
  const [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [loadError, setLoadError] = useState(""),
    [modelError, setModelError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<{
      id: string;
      draft: boolean;
    } | null>(null),
    [dirty, setDirty] = useState(false);
  const [documentIds, setDocumentIds] = useState<string[]>([]),
    [model, setModel] = useState(""),
    [indexId, setIndexId] = useState(""),
    [runId, setRunId] = useState("");
  const [file, setFile] = useState<File | null>(null),
    [code, setCode] = useState(""),
    [title, setTitle] = useState(""),
    [version, setVersion] = useState(1);
  const [sendingIndex, setSendingIndex] = useState(false);
  const lock = useRef(false),
    mounted = useRef(true);
    
  const refresh = useCallback(async () => {
    const results = await Promise.allSettled([
      list<Material>("drafts"),
      list<Material>("documents"),
      list<Index>("indexes"),
      list<Run>("runs"),
      list<Job>("jobs"),
    ]);
    if (!mounted.current) return;
    const setters = [setDrafts, setDocuments, setIndexes, setRuns, setJobs];
    results.forEach((result, i) => {
      if (result.status === "fulfilled") {
        (setters[i] as (value: unknown) => void)(result.value);
      }
    });
    const failed = results.find((r) => r.status === "rejected");
    setLoadError(failed?.status === "rejected" ? failed.reason.message : "");
    setLoading(false);
  }, []);

  const loadModels = useCallback(async () => {
    try {
      const data = await request<{ model: string }[]>("models");
      if (mounted.current) {
        setModels(data);
        setModelError("");
      }
    } catch (e) {
      if (mounted.current) setModelError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    queueMicrotask(() => {
      try {
        const saved = JSON.parse(
          sessionStorage.getItem("material-selection") ?? "null",
        );
        if (
          saved &&
          typeof saved.id === "string" &&
          typeof saved.draft === "boolean"
        )
          setSelected(saved);
      } catch {}
      void refresh();
      void loadModels();
    });
    let timer: ReturnType<typeof setTimeout>;
    let active = true;
    const poll = async () => {
      await refresh();
      if (active) timer = setTimeout(poll, 4000);
    };
    timer = setTimeout(poll, 4000);
    return () => {
      mounted.current = false;
      active = false;
      clearTimeout(timer);
    };
  }, [refresh, loadModels]);

  async function act(work: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function operation(payload: Record<string, unknown>) {
    await act(async () => {
      await request("jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          ...(payload.action === "retry"
            ? {}
            : { commandId: commandKey(payload) }),
        }),
      });
      setNotice(
        "Permintaan tersimpan. Lihat status pekerjaan di bawah; proses berlanjut setelah halaman ditutup.",
      );
      await refresh();
    });
  }
  
  function selectMaterial(id: string, draft: boolean) {
    if (
      dirty &&
      !window.confirm("Perubahan belum disimpan. Tinggalkan perubahan lokal?")
    )
      return;
    setDirty(false);
    setSelected(id ? { id, draft } : null);
    try {
      sessionStorage.setItem(
        "material-selection",
        JSON.stringify(id ? { id, draft } : null),
      );
    } catch {}
  }
  const selectedMaterial = selected
    ? (selected.draft ? drafts : documents).find((d) => d.id === selected.id)
    : undefined;
  const indexJobs = jobs.filter((j) => j.kind === "INDEX");
  const visibleIndexJobs = indexJobs.filter(
    (j, i) => i < 5 || j.status === "QUEUED" || j.status === "RUNNING",
  );
  const chosenRun = runs.find((r) => r.id === runId),
    chosenIndex = indexes.find((i) => i.id === indexId);
  const indexName = (i: Index) =>
    `${i.model} · versi ${i.version} · ${i.code.startsWith("web-") ? `dibuat ${new Date(i.created_at).toLocaleString("id-ID")}` : i.code}`;
  return (
    <div className="materials-manager">
      <p className="eyebrow">Ruang peneliti · Kelola sumber</p>
      <h1>Kelola Materi</h1>
      <p className="dash-intro">
        Unggah, periksa, dan terbitkan PDF tervalidasi. Materi existing tersedia
        tanpa impor ulang.
      </p>
      <ol className="material-steps" aria-label="Urutan pengelolaan">
        <li>Unggah PDF</li>
        <li>Review & pemetaan</li>
        <li>Publikasi</li>
        <li>Indeks siap</li>
        <li>Terhubung ke run</li>
      </ol>
      <p>
        Tahapan ini terpisah. Pengaitan sumber tidak mengaktifkan penelitian
        atau menjamin seluruh konfigurasi chatbot lengkap.
      </p>
      {loading && (
        <p role="status">Memuat materi dan pekerjaan dari database…</p>
      )}
      <div aria-live="polite">{notice && <p role="status">{notice}</p>}</div>
      {(error || loadError) && (
        <p role="alert">
          {error || loadError}{" "}
          <button className="dash-button" onClick={() => void refresh()}>
            Coba muat ulang daftar
          </button>
        </p>
      )}
      <section className="dash-panel">
        <h2>1. Unggah PDF & metadata versi</h2>
        <p>
          Maksimal 100 MiB / 500 halaman. Unggah hanya materi pembelajaran;
          jangan sertakan kunci asesmen. Metadata versi dibekukan setelah
          unggah.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void act(async () => {
              if (!file) throw new Error("Pilih berkas PDF.");
              if (file.size > 100 * 1024 * 1024)
                throw new Error("PDF melebihi batas 100 MiB.");
              const meta = { code, version, title, purpose: "MATERIAL" };
              const id = commandKey({
                meta,
                file: {
                  name: file.name,
                  size: file.size,
                  lastModified: file.lastModified,
                },
              });
              const result = await request<{ draftId: string }>("upload", {
                method: "POST",
                headers: {
                  "Content-Type": "application/pdf",
                  "Idempotency-Key": id,
                  "X-Material-Metadata": JSON.stringify(meta).replace(
                    /[\u007f-\uffff]/g,
                    (c) =>
                      `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`,
                  ),
                },
                body: file,
              });
              setNotice(
                "PDF tersimpan; ekstraksi diantrekan. Unggah belum berarti materi diterbitkan.",
              );
              await refresh();
              selectMaterial(result.draftId, true);
            });
          }}
        >
          <fieldset disabled={busy}>
            <legend>Berkas dan identitas materi</legend>
            <label>
              Berkas PDF
              <input
                required
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </label>
            <div className="material-fields">
              <label>
                Kode materi
                <input
                  required
                  pattern="[a-z0-9-]{1,80}"
                  maxLength={80}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="modul-fluida"
                />
                <small>
                  Huruf kecil, angka, dan tanda hubung. Gunakan kode yang sama
                  untuk versi berikutnya.
                </small>
              </label>
              <label>
                Versi
                <input
                  required
                  type="number"
                  min={1}
                  step={1}
                  value={version}
                  onChange={(e) => setVersion(Number(e.target.value))}
                />
              </label>
              <label>
                Judul materi
                <input
                  required
                  maxLength={200}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
            </div>
            <button className="dash-button primary" type="submit">
              {busy ? "Mengirim permintaan…" : "Unggah & mulai ekstraksi"}
            </button>
          </fieldset>
        </form>
      </section>
      <section className="dash-panel">
        <h2>2–3. Lanjutkan draf atau lihat materi existing</h2>
        <div className="material-fields">
          <label>
            Draf tersimpan
            <select
              value={selected?.draft ? selected.id : ""}
              onChange={(e) => selectMaterial(e.target.value, true)}
            >
              <option value="">Pilih draf</option>
              {drafts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title} · {d.code} v{d.version} ·{" "}
                  {stateLabel[d.status] ?? d.status}
                </option>
              ))}
            </select>
          </label>
          <label>
            Materi existing dari database
            <select
              value={selected && !selected.draft ? selected.id : ""}
              onChange={(e) => selectMaterial(e.target.value, false)}
            >
              <option value="">Pilih materi existing</option>
              {documents.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title} · {d.code} v{d.version} ·{" "}
                  {stateLabel[d.status] ?? d.status}
                  {d.fixture ? " · fixture" : ""}
                  {d.purpose !== "MATERIAL" ? " · instrumen privat" : ""}
                </option>
              ))}
            </select>
          </label>
        </div>
        {!loading && !drafts.length && (
          <p>Belum ada draf. Unggah PDF untuk memulai.</p>
        )}
        {!loading && !documents.length && <p>Belum ada materi existing.</p>}
        {selectedMaterial && (
          <p>
            Status:{" "}
            <strong>
              {stateLabel[selectedMaterial.status] ?? selectedMaterial.status}
            </strong>
            .{" "}
            {selectedMaterial.status === "PUBLISHED"
              ? "Versi ini sudah terbit; lihat indeks dan pengaitan secara terpisah."
              : "Belum menjadi materi terbit."}
          </p>
        )}
      </section>
      {selectedMaterial && (
        <MaterialEditor
          key={`${selected?.draft}:${selectedMaterial.id}`}
          material={selectedMaterial}
          draft={!!selected?.draft}
          onDirty={setDirty}
          onSaved={() => void refresh()}
          onPublish={(draftId, revision) =>
            operation({ action: "publish", draftId, revision })
          }
        />
      )}
      <section className="dash-panel">
        <h2>4. Buat indeks embedding</h2>
        <p>
          Pilih 1–20 materi asli yang sudah terbit. Model diambil dari layanan
          lokal; kecocokan embedding diperiksa server. Indeks dibuat utuh
          sebelum tersedia untuk pengaitan.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (lock.current) return;
            setSendingIndex(true);
            void operation({
              action: "index",
              documentIds: [...documentIds].sort(),
              model,
            }).finally(() => setSendingIndex(false));
          }}
        >
          <fieldset disabled={busy}>
            <legend>Materi sumber indeks</legend>
            {documents
              .filter(
                (d) =>
                  d.purpose === "MATERIAL" &&
                  d.status === "PUBLISHED" &&
                  !d.fixture,
              )
              .map((d) => (
                <label className="material-check" key={d.id}>
                  <input
                    type="checkbox"
                    checked={documentIds.includes(d.id)}
                    onChange={(e) =>
                      setDocumentIds(
                        e.target.checked
                          ? [...documentIds, d.id]
                          : documentIds.filter((id) => id !== d.id),
                      )
                    }
                  />
                  {d.title} · {d.code} v{d.version}
                </label>
              ))}
            {!documents.some(
              (d) =>
                d.purpose === "MATERIAL" &&
                d.status === "PUBLISHED" &&
                !d.fixture,
            ) && (
              <p>Belum ada materi terbit non-fixture yang dapat diindeks.</p>
            )}
            <label>
              Model embedding lokal
              <select
                required
                value={model}
                onChange={(e) => setModel(e.target.value)}
              >
                <option value="">Pilih model</option>
                {models.map((m) => (
                  <option key={m.model} value={m.model}>
                    {m.model}
                  </option>
                ))}
              </select>
            </label>
            {modelError && (
              <p role="alert">Daftar model belum tersedia: {modelError}</p>
            )}
            {!models.length && !modelError && (
              <p>Belum ada model lokal tersedia.</p>
            )}
            <button
              type="button"
              className="dash-button"
              onClick={() => void loadModels()}
            >
              Muat ulang model
            </button>{" "}
            <button
              className="dash-button primary"
              disabled={
                !documentIds.length ||
                documentIds.length > 20 ||
                !models.some((m) => m.model === model)
              }
              type="submit"
            >
              {sendingIndex
                ? "Mengirim permintaan indeks…"
                : `Buat indeks dari ${documentIds.length} materi`}
            </button>
          </fieldset>
        </form>
        <div aria-live="polite" aria-atomic="true">
          {sendingIndex && (
            <p role="status">Mengirim permintaan pembuatan indeks…</p>
          )}
          {visibleIndexJobs.map((j) => (
            <div key={j.id}>
              <p>
                <strong>
                  {j.subject} · {stateLabel[j.status] ?? j.status}
                </strong>{" "}
                · {new Date(j.created_at).toLocaleString("id-ID")}
              </p>
              {(j.status === "QUEUED" || j.status === "RUNNING") && (
                <>
                  <progress aria-label={`Pembuatan indeks ${j.subject}`} />
                  <p>
                    {j.status === "QUEUED"
                      ? "Permintaan tersimpan. Menunggu giliran pemrosesan."
                      : "Sedang membuat embedding materi. Indeks belum siap digunakan."}{" "}
                    Status diperbarui otomatis setiap 4 detik; tidak perlu
                    mengirim ulang. Anda boleh meninggalkan halaman ini.
                  </p>
                </>
              )}
              {j.status === "SUCCEEDED" && (
                <p>
                  Indeks selesai. Pilih indeks pada langkah 5 untuk
                  mengaitkannya ke pelaksanaan.
                </p>
              )}
              {j.status === "FAILED" && (
                <p role="alert">
                  {j.error_message ?? "Pembuatan indeks gagal."} Lihat Pekerjaan
                  & pemulihan di bawah untuk mencoba ulang.
                </p>
              )}
            </div>
          ))}
        </div>
      </section>
      <section className="dash-panel">
        <h2>5. Indeks siap & pengaitan pelaksanaan/kelas</h2>
        <p>
          Indeks pada daftar sudah tersimpan utuh. Satu run berbagi satu indeks
          tetap untuk seluruh kelasnya; indeks run yang sudah terhubung tidak
          dapat diganti.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (
              window.confirm(
                `Kaitkan indeks ke ${chosenRun?.code}? Seluruh kelas (${chosenRun?.classes.map((c) => c.code).join(", ") || "belum ada kelas"}) pada run ini memakai indeks yang sama dan pengaitan tidak dapat diganti.`,
              )
            )
              void operation({ action: "bind", indexId, runId });
          }}
        >
          <fieldset disabled={busy}>
            <legend>Pilih indeks dan pelaksanaan</legend>
            <label>
              Indeks siap
              <select
                required
                value={indexId}
                onChange={(e) => setIndexId(e.target.value)}
              >
                <option value="">Pilih indeks</option>
                {indexes.map((i) => (
                  <option key={i.id} value={i.id} disabled={i.fixture}>
                    {indexName(i)}
                    {i.fixture ? " · fixture (tidak dapat dikaitkan)" : ""}
                  </option>
                ))}
              </select>
            </label>
            {!indexes.length && !loading && <p>Belum ada indeks siap.</p>}
            {chosenIndex && (
              <div>
                <p>
                  Indeks tersedia · {chosenIndex.model}. Belum berarti terhubung
                  ke run pilihan.
                </p>
                <ul>
                  {chosenIndex.manifest.documentIds.map((id) => {
                    const d = documents.find((d) => d.id === id);
                    return (
                      <li key={id}>
                        {d
                          ? `${d.title} · ${d.code} v${d.version}`
                          : "Dokumen sumber tersimpan"}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
            <label>
              Pelaksanaan dan kelas terkait
              <select
                required
                value={runId}
                onChange={(e) => setRunId(e.target.value)}
              >
                <option value="">Pilih run / kelas</option>
                {runs.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.code} ·{" "}
                    {r.classes.map((c) => c.code).join(", ") ||
                      "belum ada kelas"}
                    {r.is_fixture ? " · fixture" : ""}
                    {r.index_id ? " · sudah terhubung" : " · belum terhubung"}
                  </option>
                ))}
              </select>
            </label>
            {!runs.length && !loading && (
              <p>Belum ada pelaksanaan. Indeks dapat disiapkan lebih dahulu.</p>
            )}
            {chosenRun && (
              <div>
                <p>
                  Run {chosenRun.code} ({chosenRun.status}). Pengaitan berlaku
                  untuk <strong>semua {chosenRun.classes.length} kelas</strong>:{" "}
                  {chosenRun.classes.map((c) => c.code).join(", ") ||
                    "belum ada kelas"}
                  .
                </p>
                {chosenRun.is_fixture && (
                  <p>
                    Run fixture tidak menerima materi asli. Pilih run
                    non-fixture.
                  </p>
                )}
                {chosenRun.index_id ? (
                  <p>
                    Terhubung ke{" "}
                    {indexes.find((i) => i.id === chosenRun.index_id)
                      ? indexName(
                          indexes.find((i) => i.id === chosenRun.index_id)!,
                        )
                      : "indeks tersimpan"}
                    . Pengaitan tetap; tidak ada penggantian.
                  </p>
                ) : (
                  <p>Belum terhubung ke indeks materi.</p>
                )}
              </div>
            )}
            <button
              className="dash-button primary"
              disabled={
                !chosenRun ||
                !chosenIndex ||
                chosenRun.is_fixture ||
                !!chosenRun.index_id ||
                chosenIndex.fixture
              }
              type="submit"
            >
              Kaitkan indeks ke seluruh kelas dalam run
            </button>
          </fieldset>
        </form>
      </section>
      <section className="dash-panel">
        <h2>Pekerjaan & pemulihan</h2>
        <p>
          Status dibaca dari server setiap beberapa detik. Antrean menunggu
          worker; tidak ada persentase perkiraan. Reload tidak membatalkan
          pekerjaan. Jika antrean tidak bergerak, hubungi pengelola layanan.
        </p>
        {!jobs.length && !loading && <p>Belum ada pekerjaan tersimpan.</p>}
        <ul className="material-jobs">
          {jobs.map((j) => (
            <li key={j.id}>
              <strong>
                {jobLabel[j.kind] ?? j.kind} ·{" "}
                {stateLabel[j.status] ?? j.status}
              </strong>
              <p>
                {drafts.find((d) => d.id === j.subject)?.title ??
                  runs.find((r) => r.id === j.subject)?.code ??
                  (j.kind === "INDEX" ? j.subject : "")}{" "}
                · {new Date(j.created_at).toLocaleString("id-ID")} · Percobaan{" "}
                {j.attempts}
              </p>
              {j.error_message && <p role="alert">{j.error_message}</p>}
              {j.status === "FAILED" &&
                (j.can_retry ? (
                  <button
                    className="dash-button"
                    disabled={busy}
                    onClick={() =>
                      void operation({ action: "retry", jobId: j.id })
                    }
                  >
                    Coba ulang {jobLabel[j.kind]?.toLowerCase()}
                  </button>
                ) : (
                  <p>Pemohon awal dapat mencoba ulang pekerjaan ini.</p>
                ))}
              {j.result?.indexId && (
                <p>
                  Indeks selesai dan tersimpan.{" "}
                  {j.result.runId
                    ? "Pengaitan run selesai."
                    : "Periksa/pilih pengaitan run pada langkah 5."}
                </p>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
