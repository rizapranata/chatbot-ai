"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { DialogueChat } from "../../dialogue/chat";
import { InvestigationWorkspace } from "../../investigation/components/workspace";
import type { MediaAction } from "../../investigation/contracts";
import {
  stageLabels,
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
      else setEntries(await api("/api/learning"));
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
          ? `${session.concept} · ${stageLabels[session.stage]}`
          : "Kegiatan belajar"}
      </h1>
      <p className="dash-badge">
        DEVELOPMENT ·{" "}
        {session?.fixture ? "FIXTURE SINTETIS" : "BUKAN PENELITIAN"}
      </p>
      <p>
        {session?.evaluationReason ??
          "Paket, jadwal dan hasil pretest diperiksa server. Dukungan non-fixture tidak mengaktifkan penelitian."}
      </p>
      {error && (
        <section role="alert" className="dash-panel">
          <p>{error}</p>
          <button
            className="dash-button"
            disabled={busy}
            onClick={() => void load()}
          >
            Muat status server (buang isian lokal)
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
                  ? "Fixture sintetis."
                  : "Data non-fixture DEVELOPMENT."}{" "}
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
        <>
          <section className="dash-panel">
            <p>{session.prompt}</p>
            <p role="status">{session.feedback}</p>
            <p>
              Klarifikasi: {session.clarifications}/2 · Petunjuk:{" "}
              {session.hints}/3
            </p>
            <p>
              Revisi tersimpan: {session.revision}.{" "}
              {dirty
                ? "Isian belum tersimpan. Autosave menunggu jeda mengetik (JSON pengamatan harus valid)."
                : "Isian telah mendapat ack server."}
            </p>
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
                Simpan isian
              </button>
              <button
                className="dash-button primary"
                disabled={
                  busy ||
                  chatBusy ||
                  paused ||
                  !session.writable ||
                  (!!session.investigation &&
                    session.investigation.batch?.video.status !== "COMPLETED")
                }
                onClick={() => void send("submit")}
              >
                {session.evaluatorAvailable === false
                  ? "Catat bukti (belum dinilai)"
                  : "Kirim bukti"}
              </button>
            </div>
            <p role="status">
              {busy
                ? "Menyimpan ke server…"
                : chatBusy
                  ? "Dialog sedang diproses; tunggu sebelum menyimpan bukti."
                  : paused
                    ? "Penyimpanan dijeda setelah kesalahan. Muat status server sebelum mencoba lagi."
                    : !session.writable
                      ? "Tindakan dinonaktifkan: jadwal ditutup, kegiatan selesai atau pertanyaan belum tersedia."
                      : session.evaluationReason}
              {session.investigation &&
                session.investigation.batch?.video.status !== "COMPLETED" &&
                " Pengiriman bukti menunggu pengamatan dan pemutaran video lengkap."}
              {session.investigation &&
                " Bukti media disimpan melalui tindakan alat; tombol simpan isian tidak digunakan."}
            </p>
            <p>
              Restart/perubahan jalur belum diizinkan (K01/K02). Kegiatan dengan
              bantuan tidak otomatis berarti menguasai.
            </p>
          </section>
          <p role="status">{session.dialogueReason}</p>
          <DialogueChat
            key={session.id}
            session={session}
            disabled={
              busy || paused || dirty || session.dialogueReady === false
            }
            onBusy={setChatBusy}
            onComplete={load}
          />
          <section className="dash-panel">
            <h2>Riwayat kegiatan tersimpan</h2>
            {!session.history.length ? (
              <p>Belum ada bukti dikirim.</p>
            ) : (
              session.history.map((e, i) => (
                <article key={i}>
                  <h3>{stageLabels[e.stage]}</h3>
                  <p>{e.feedback}</p>
                  <pre className="learning-evidence">
                    {JSON.stringify(e.evidence, null, 2)}
                  </pre>
                  <time dateTime={e.at}>{e.at}</time>
                </article>
              ))
            )}
          </section>
        </>
      )}
      <Link href="/siswa/tes" className="dash-button">
        Lihat jadwal tes
      </Link>
    </>
  );
}
