"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { concepts, type Concept } from "../../assessment/contracts";
import { LearningOverview } from "./learning-overview";
import { LearningReview } from "./learning-review";
import { DialogueChat } from "../../dialogue/chat";
import { InvestigationWorkspace } from "../../investigation/components/workspace";
import type { MediaAction } from "../../investigation/contracts";
import {
  responseMaxLength,
  stageLabels,
  stages,
  type Evidence,
  type LearningView,
  type LearningEntry,
} from "../contracts";
import { draftInputs, evidenceLabels as labels } from "../draft";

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
  const params = useSearchParams();
  const review = params.get("review");
  const reviewConcept = concepts.includes(review as Concept) ? review as Concept : null;
  return <LearningSession key={`${params.get("session")}:${params.get("enrollment")}:${reviewConcept}`} reviewConcept={reviewConcept} />;
}

function LearningSession({ reviewConcept }: { reviewConcept: Concept | null }) {
  const [entries, setEntries] = useState<LearningEntry[] | null>(null),
    [session, setSession] = useState<LearningView | null>(null);
  const [chatBusy, setChatBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const editVersion = useRef(0);
  const dirtyRef = useRef(false);
  const [inputs, setInputs] = useState<Record<string, string>>({}),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [paused, setPaused] = useState(false),
    [dirty, setDirty] = useState(false);
  const adopt = useCallback((v: LearningView) => {
    dirtyRef.current = false;
    setDirty(false);
    setSession(v);
    setInputs(draftInputs(v));
  }, []);
  const load = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const id = new URLSearchParams(window.location.search).get("session");
      if (id) {
        const value = await api<LearningView>(`/api/learning?id=${encodeURIComponent(id)}`);
        if (dirtyRef.current) setSession(value);
        else adopt(value);
      } else {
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

  useEffect(() => {
    if (session) return;
    const refresh = () => { if (!document.hidden) void load(); };
    const timer = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => { clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, [session, load]);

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
    if (!session || busy || chatBusy || inFlight.current) return;
    inFlight.current = true;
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
      inFlight.current = false;
      setBusy(false);
    }
  }

  const send = useCallback(
    async (action: "save" | "submit") => {
      if (!session || busy || chatBusy || inFlight.current) return;
      inFlight.current = true;
      const version = editVersion.current;
      if (action === "save") setSaving(true);
      else setBusy(true);
      setError("");
      try {
        const evidence: Evidence =
          session.investigation
            ? {}
            : Object.fromEntries(
                Object.entries(inputs).map(([k, v]) => [
                  k,
                  k === "observations" ? JSON.parse(v || "[]") : v,
                ]),
              );
        const updated = await api<LearningView>(
            `/api/learning?id=${session.id}`,
            {
              action,
              revision: session.revision,
              commandId: crypto.randomUUID(),
              questionId: session.questionId,
              evidence,
            },
            "PATCH",
          );
        if (action === "submit") adopt(updated);
        else {
          setSession(updated);
          if (version === editVersion.current) {
            dirtyRef.current = false;
            setDirty(false);
          }
        }
      } catch (e) {
        setPaused(true);
        setError(
          e instanceof Error
            ? e.message
            : "Belum tersimpan. Muat status server sebelum mencoba kembali.",
        );
      } finally {
        inFlight.current = false;
        setSaving(false);
        setBusy(false);
      }
    },
    [session, busy, chatBusy, inputs, adopt],
  );

  useEffect(() => {
    if (!dirty || busy || saving || chatBusy || paused || !session?.writable) return;
    if (inputs.observations) {
      try {
        JSON.parse(inputs.observations);
      } catch {
        return;
      }
    }
    const timer = setTimeout(() => void send("save"), 900);
    return () => clearTimeout(timer);
  }, [dirty, busy, saving, chatBusy, paused, session, inputs, send]);

  if (!session) return <LearningOverview entries={entries} busy={busy} error={error}
    onReload={() => void load()} onStart={id => void start(id)} />;
  if (reviewConcept) return <LearningReview session={session} concept={reviewConcept} labels={labels} />;

  return (
    <>
      <p className="eyebrow">Ruang belajar</p>
      <h1>
        {session
          ? ({ HYDROSTATIC: "Tekanan hidrostatis", PASCAL: "Hukum Pascal", ARCHIMEDES: "Hukum Archimedes" }[session.concept] ?? session.concept)
          : "Kegiatan belajar"}
      </h1>
      <p className="learning-intro">{session ? `Tahap saat ini: ${stageLabels[session.stage]}. Baca pertanyaan, tulis jawabanmu, lalu kirim.` : "Pilih kelasmu untuk melanjutkan belajar bersama FluBot."}</p>
      <span className="dash-badge">{session?.fixture ? "Latihan dengan data contoh" : "Mode latihan · bukan pengambilan data penelitian"}</span>
      {error && (
        <section role="alert" className="dash-panel">
          <p>{error}</p><p>Isianmu tetap ada. Sinkronkan status server sebelum mencoba kembali.</p>
          <button
            className="dash-button"
            disabled={busy}
            onClick={() => void load()}
          >
            Sinkronkan status server
          </button>
        </section>
      )}
      {session && (
        <div className="learning-layout">
          <div className="learning-main">
          <DialogueChat
            key={session.id}
            session={session}
            disabled={busy || saving || paused || dirty || session.dialogueReady === false}
            onBusy={setChatBusy}
            onComplete={load}
            answerComposer={<div id="jawaban-kegiatan">
            {session.investigation && (
              <InvestigationWorkspace
                key={session.questionId}
                view={session.investigation}
                disabled={busy || chatBusy || paused || !session.writable}
                send={sendMedia}
              />
            )}
            {!session.investigation &&
              (session.fixture ? session.fields : ["response"]).map((field) => (
                <label className="learning-field" key={field} htmlFor={`learning-${field}`}>
                  {field === "response" ? "Ceritakan alasanmu" : labels[field] ?? field}
                  <textarea
                    id={`learning-${field}`}
                    placeholder="Tulis pendapat, prediksi, atau penjelasanmu beserta alasannya…"
                    rows={3}
                    maxLength={field === "response" ? responseMaxLength : 4000}
                    disabled={busy || chatBusy || paused || !session.writable}
                    value={inputs[field] ?? ""}
                    onChange={(e) => {
                      editVersion.current++;
                      dirtyRef.current = true;
                      setInputs(current => ({ ...current, [field]: e.target.value }));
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
                  saving ||
                  chatBusy ||
                  paused ||
                  !session.writable ||
                  Boolean(session.investigation)
                }
                onClick={() => void send("save")}
              >
                Simpan draft
              </button>
              <button
                className="dash-button primary"
                disabled={
                  busy ||
                  saving ||
                  chatBusy ||
                  paused ||
                  !session.writable ||
                  (!session.investigation && !Object.values(inputs).some(value => value.trim())) ||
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
            <p className="learning-save-status" role="status">{saving ? "Menyimpan draft…" : dirty ? "Draft belum tersimpan. Penyimpanan otomatis aktif." : Object.values(inputs).some(value => value.trim()) ? "Draft tersimpan." : "Tuliskan jawabanmu beserta alasan sebelum mengirim."}</p>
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
            </div>}
          />
          </div>
          <aside className="learning-guide" aria-label="Panduan belajar">
            <section className="dash-panel"><h2>Perjalanan konsep</h2><ol className="learning-stages">{stages.map((stage, i) => <li key={stage} aria-current={stage === session.stage ? "step" : undefined}><span>{i + 1}</span><div>{stageLabels[stage]}{stage === session.stage && <small>Kamu di sini</small>}</div></li>)}</ol><p className="learning-help">Tahap yang kamu ikuti ditentukan oleh hasil belajar. Nomor tahap bukan jumlah kegiatan yang sudah selesai.</p></section>
            <section className="dash-panel"><h2>Target tahap ini</h2><p>{session.prompt}</p></section>
            <section className="dash-panel"><h2>Masih bingung?</h2><p>Pilih “Minta petunjuk” di panel FluBot untuk meminta arahan tentang pertanyaan ini. Setelah itu, tulis jawabanmu sendiri melalui pilihan “Jawaban”.</p><p className="learning-help">Bantuan tersisa: {Math.max(0, 2 - session.clarifications)} dari 2 kesempatan untuk pertanyaan ini.</p></section>
          </aside>
        </div>
      )}
      <Link href="/siswa/tes" className="dash-button">
        Lihat jadwal tes
      </Link>
    </>
  );
}
