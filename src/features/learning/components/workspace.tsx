"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { DialogueChat } from "../../dialogue/chat";
import { InvestigationWorkspace } from "../../investigation/components/workspace";
import type { MediaAction } from "../../investigation/contracts";
import {
  stageLabels,
  stages,
  type Evidence,
  type LearningView,
  type LearningEntry,
} from "../contracts";
const labels: Record<string, string> = {
  opinion: "Pendapat",
  reason: "Alasan",
  independent: "Variabel bebas",
  observed: "Variabel diamati",
  question: "Pertanyaan penyelidikan",
  prediction: "Prediksi",
  pattern: "Pola data",
  comparison: "Perbandingan dengan prediksi",
  concept: "Kesimpulan konsep",
  reflection: "Refleksi",
  answer: "Jawaban penerapan",
  control: "Variabel kontrol",
  observations: "Pengamatan fixture (JSON)",
};

async function api<T>(
  path: string,
  body?: unknown,
  method = "POST",
): Promise<T> {
  const r = await fetch(path, {
    cache: "no-store",
    ...(body
      ? {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  if (r.status === 401) {
    window.location.replace("/login?reason=expired");
    throw new Error("Sesi berakhir.");
  }
  const v = await r.json();
  if (!r.ok) throw new Error(v.error?.message ?? "Koneksi gagal.");
  return v.data;
}

export function LearningWorkspace() {
  const [entries, setEntries] = useState<LearningEntry[] | null>(null),
    [session, setSession] = useState<LearningView | null>(null);
  const [chatBusy, setChatBusy] = useState(false);
  const [inputs, setInputs] = useState<Record<string, string>>({}),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [paused, setPaused] = useState(false),
    [dirty, setDirty] = useState(false);
  const adopt = useCallback((v: LearningView) => {
    setDirty(false);
    setSession(v);
    setInputs(
      Object.fromEntries(
        Object.entries(v.draft).map(([k, x]) => [
          k,
          typeof x === "string" ? x : JSON.stringify(x, null, 2),
        ]),
      ),
    );
  }, []);
  const load = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const id = new URLSearchParams(window.location.search).get("session");
      if (id)
        adopt(
          await api<LearningView>(`/api/learning?id=${encodeURIComponent(id)}`),
        );
      else {
        const enrollment = new URLSearchParams(window.location.search).get("enrollment");
        const available = await api<LearningEntry[]>("/api/learning");
        if (enrollment && !available.some(entry => entry.enrollmentId === enrollment)) {
          throw new Error("Kelas tidak ditemukan dalam akunmu. Kembali ke beranda untuk memilih kelas.");
        }
        setEntries(enrollment ? available.filter(entry => entry.enrollmentId === enrollment) : available);
      }
      setPaused(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Belum tersedia.");
    } finally {
      setBusy(false);
    }
  }, [adopt]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  async function start(enrollmentId: string) {
    setBusy(true);
    setError("");
    try {
      const v = await api<LearningView>("/api/learning", { enrollmentId });
      adopt(v);
      window.history.replaceState(null, "", `?session=${v.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Belum tersedia.");
    } finally {
      setBusy(false);
    }
  }

  async function sendMedia(media: MediaAction) {
    if (!session || busy || chatBusy) return;
    setBusy(true);
    setError("");
    try {
      adopt(
        await api<LearningView>(
          `/api/learning?id=${session.id}`,
          {
            action: "media",
            revision: session.revision,
            commandId: crypto.randomUUID(),
            questionId: session.questionId,
            media,
          },
          "PATCH",
        ),
      );
    } catch (e) {
      setPaused(true);
      setError(
        e instanceof Error
          ? e.message
          : "Bukti belum tersimpan. Muat status server.",
      );
    } finally {
      setBusy(false);
    }
  }

  const send = useCallback(
    async (action: "save" | "submit") => {
      if (!session || busy || chatBusy) return;
      setBusy(true);
      setError("");
      try {
        const evidence: Evidence =
          session.stage === "INVESTIGATION"
            ? {}
            : Object.fromEntries(
                Object.entries(inputs).map(([k, v]) => [
                  k,
                  k === "observations" ? JSON.parse(v || "[]") : v,
                ]),
              );
        adopt(
          await api<LearningView>(
            `/api/learning?id=${session.id}`,
            {
              action,
              revision: session.revision,
              commandId: crypto.randomUUID(),
              questionId: session.questionId,
              evidence,
            },
            "PATCH",
          ),
        );
      } catch (e) {
        setPaused(true);
        setError(
          e instanceof Error
            ? e.message
            : "Belum tersimpan. Muat status server sebelum mencoba kembali.",
        );
      } finally {
        setBusy(false);
      }
    },
    [session, busy, chatBusy, inputs, adopt],
  );

  useEffect(() => {
    if (!dirty || busy || paused || !session?.writable) return;
    if (inputs.observations) {
      try {
        JSON.parse(inputs.observations);
      } catch {
        return;
      }
    }
    const timer = setTimeout(() => void send("save"), 900);
    return () => clearTimeout(timer);
  }, [dirty, busy, paused, session, inputs, send]);

  return (
    <>
      <p className="eyebrow">Ruang belajar</p>
      <h1>
        {session
          ? ({ HYDROSTATIC: "Tekanan hidrostatis", PASCAL: "Hukum Pascal", ARCHIMEDES: "Hukum Archimedes" }[session.concept] ?? "Belajar fluida statis")
          : "Kegiatan belajar"}
      </h1>
      <p className="learning-intro">{session ? `Tahap saat ini: ${stageLabels[session.stage]}. Baca pertanyaan, tulis jawabanmu, lalu kirim.` : "Pilih kelasmu untuk melanjutkan belajar bersama FluBot."}</p>
      <span className="dash-badge">{session?.fixture ? "Latihan dengan data contoh" : "Mode latihan · bukan pengambilan data penelitian"}</span>
      {error && (
        <section role="alert" className="dash-panel">
          <p>{error}</p><p>Isian yang belum tersimpan akan diganti dengan jawaban terakhir yang tersimpan.</p>
          <button
            className="dash-button"
            disabled={busy}
            onClick={() => void load()}
          >
            Muat ulang jawaban tersimpan
          </button>
        </section>
      )}
      {!session && (
        <>
          {!entries && !error && <p role="status">Memuat kelas…</p>}
          {entries?.length === 0 && <p>Belum ada kelas. Hubungi pengelola.</p>}
          {entries?.map((e) => (
            <section className="dash-panel" key={e.enrollmentId}>
              <h2>{e.classCode}</h2>
              <p id={`learning-${e.enrollmentId}`}>
                {e.fixture
                  ? "Kelas latihan dengan data contoh."
                  : "Kelas latihan."}{" "}
                {e.reason}
              </p>
              <button
                disabled={busy || !e.ready}
                aria-describedby={`learning-${e.enrollmentId}`}
                className="dash-button"
                onClick={() => void start(e.enrollmentId)}
              >
                {busy ? "Memproses…" : "Mulai / lanjutkan kegiatan"}
              </button>
            </section>
          ))}
        </>
      )}
      {session && (
        <div className="learning-layout">
          <div className="learning-main">
          <section id="jawaban-kegiatan" className="dash-panel learning-task" aria-labelledby="learning-task-title">
            <header className="learning-card-header"><span className="flubot-avatar" aria-hidden="true">F</span><div><h2 id="learning-task-title">Belajar bersama FluBot</h2><p>{stageLabels[session.stage]} · Jawaban kegiatan</p></div></header>
            <div className="learning-task-body">
            <div className="flubot-bubble"><strong>Pertanyaan untukmu</strong><p>{session.prompt}</p></div>
            <p className="learning-help">Butuh arahan? <a href="#tanya-flubot">Tanya FluBot terlebih dahulu</a>.</p>
            <p role="status">{session.feedback}</p>
            <p className="learning-save-status" role="status">{dirty ? "Jawaban belum tersimpan. Akan disimpan otomatis setelah kamu berhenti mengetik." : "Jawaban tersimpan."}</p>
            {session.investigation && (
              <InvestigationWorkspace
                key={session.questionId}
                view={session.investigation}
                disabled={busy || chatBusy || paused || !session.writable}
                send={sendMedia}
              />
            )}
            {!session.investigation &&
              session.fields.map((field) => (
                <label className="learning-field" key={field}>
                  {labels[field] ?? field}
                  <textarea
                    placeholder="Tuliskan penjelasanmu dengan bahasamu sendiri…"
                    rows={3}
                    maxLength={4000}
                    disabled={busy || chatBusy || paused || !session.writable}
                    value={inputs[field] ?? ""}
                    onChange={(e) => {
                      setInputs({ ...inputs, [field]: e.target.value });
                      setDirty(true);
                    }}
                  />
                </label>
              ))}
            <div className="test-actions">
              <button
                className="dash-button"
                disabled={
                  busy ||
                  chatBusy ||
                  paused ||
                  !session.writable ||
                  Boolean(session.investigation)
                }
                onClick={() => void send("save")}
              >
                Simpan jawaban
              </button>
              <button
                className="dash-button primary"
                disabled={
                  busy ||
                  chatBusy ||
                  paused ||
                  !session.writable ||
                  (!!session.investigation &&
                    !session.investigation.batch?.sealedAt)
                }
                onClick={() => void send("submit")}
              >
                {session.evaluatorAvailable === false
                  ? "Kirim jawaban (belum dinilai)"
                  : "Kirim jawaban"}
              </button>
            </div>
            <p role="status">
              {busy
                ? "Menyimpan jawaban…"
                : chatBusy
                  ? "FluBot sedang menyiapkan balasan. Tunggu sebentar sebelum mengirim jawaban."
                  : paused
                    ? "Jawaban belum berhasil disimpan. Gunakan tombol muat ulang di atas sebelum mencoba lagi."
                    : !session.writable
                      ? "Kegiatan ini belum dapat dilanjutkan. Jadwal mungkin sudah berakhir atau kegiatan sudah selesai. Tanyakan kepada guru."
                      : session.evaluatorAvailable === false ? "Jawabanmu dapat dicatat, tetapi penilaian dan perpindahan tahap belum tersedia pada sesi latihan ini." : "Kirim jawaban setelah kamu selesai menjelaskan alasanmu."}
              {session.investigation &&
                !session.investigation.batch?.sealedAt &&
                " Pengiriman bukti menunggu pengamatan lengkap dan diselesaikan."}
              {session.investigation &&
                " Bukti media disimpan melalui tindakan alat; tombol simpan isian tidak digunakan."}
            </p>
            </div>
          </section>
          <DialogueChat
            key={session.id}
            session={session}
            disabled={
              busy || paused || dirty || session.dialogueReady === false
            }
            onBusy={setChatBusy}
            onComplete={load}
          />
          <details className="dash-panel learning-history">
            <summary>Jawaban yang sudah dikirim ({session.history.length})</summary>
            {!session.history.length ? <p>Belum ada jawaban dikirim.</p> : session.history.map((entry, i) => (
              <article key={i}>
                <h3>{stageLabels[entry.stage]}</h3><p>{entry.feedback}</p>
                <dl>{Object.entries(entry.evidence).map(([field, value]) => <div key={field}><dt>{labels[field] ?? field}</dt><dd>{typeof value === "string" ? value : Array.isArray(value) ? value.map((row) => `${row.x} ${row.unitX} → ${row.y} ${row.unitY}`).join("; ") : "—"}</dd></div>)}</dl>
                <time dateTime={entry.at}>{new Date(entry.at).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}</time>
              </article>
            ))}
          </details>
          </div>
          <aside className="learning-guide" aria-label="Panduan belajar">
            <section className="dash-panel"><h2>Langkah belajarmu</h2><ol className="learning-stages">{stages.map((stage, i) => <li key={stage} aria-current={stage === session.stage ? "step" : undefined}><span>{i + 1}</span><div>{stageLabels[stage]}{stage === session.stage && <small>Kamu di sini</small>}</div></li>)}</ol><p className="learning-help">Tahap yang kamu ikuti ditentukan oleh hasil belajar. Nomor tahap bukan jumlah kegiatan yang sudah selesai.</p></section>
            <section className="dash-panel"><h2>Masih bingung?</h2><p>Gunakan <a href="#tanya-flubot">Tanya FluBot</a> untuk meminta arahan tentang pertanyaan ini. Setelah itu, tulis jawabanmu sendiri di kolom jawaban kegiatan.</p><p className="learning-help">Bantuan tersisa: {Math.max(0, 2 - session.clarifications)} dari 2 kesempatan untuk pertanyaan ini.</p></section>
          </aside>
        </div>
      )}
      <Link href="/siswa/tes" className="dash-button">
        Lihat jadwal tes
      </Link>
    </>
  );
}
