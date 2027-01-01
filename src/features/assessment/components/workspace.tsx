"use client";
import { assessmentAction, assessmentCompletion } from "../presentation";
import { AssessmentIntro } from "./assessment-intro";
import { PosttestResult } from "./posttest-result";
import { AnswerReview } from "./answer-review";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  complete,
  type AssessmentEntry,
  type AttemptView,
  type Command,
  type Phase,
  type TierResponse,
} from "../contracts";
import { LearningPlan } from "./learning-plan";
import { StatusPanel } from "@/components/status-panel";
const empty: TierResponse = { answer: null, reason: null, confident: null };
class RequestError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
async function api<T>(
  url: string,
  body?: unknown,
  method = "POST",
): Promise<T> {
  const r = await fetch(url, {
    cache: "no-store",
    ...(body === undefined
      ? {}
      : {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
  });
  if (r.status === 401) {
    window.location.replace("/login?reason=expired");
    throw new RequestError(
      "Sesi berakhir. Masuk kembali untuk melanjutkan sebelum deadline.",
      401,
    );
  }
  const result = await r.json();
  if (!r.ok)
    throw new RequestError(
      result.error?.message ?? "Permintaan gagal. Coba lagi.",
      r.status,
    );
  return result.data;
}
export function AssessmentWorkspace({
  followup = false,
}: {
  followup?: boolean;
}) {
  const params = useSearchParams();
  const attemptId = params.get("attempt") || null;
  const initialEnrollmentId = params.get("enrollment");
  const initialPhase = params.get("phase") === "POST" ? "POST" : "PRE";
  // Each URL owns its workspace state, including pending loads and answer drafts.
  return (
    <AssessmentSession
      key={`${followup ? "followup" : "assessment"}:${attemptId ?? "list"}:${initialPhase}:${initialEnrollmentId}`}
      followup={followup}
      initialEnrollmentId={initialEnrollmentId}
      initialPhase={initialPhase}
      attemptId={attemptId}
    />
  );
}
function AssessmentSession({
  initialEnrollmentId,
  initialPhase,
  followup,
  attemptId,
}: {
  initialEnrollmentId: string | null;
  initialPhase: Phase;
  followup: boolean;
  attemptId: string | null;
}) {
  const router = useRouter();
  const endpoint = followup ? "/api/followups" : "/api/assessments";
  const [entries, setEntries] = useState<AssessmentEntry[] | null>(null),
    [attempt, setAttempt] = useState<AttemptView | null>(null);
  const [draft, setDraft] = useState<TierResponse>(empty),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [paused, setPaused] = useState(false);
  const [tick, setTick] = useState(0),
    [confirm, setConfirm] = useState(false),
    [ack, setAck] = useState("");
  const [clockOffset, setClockOffset] = useState(0);
  const [pendingAction, setPendingAction] = useState<Command["action"] | null>(
    null,
  );
  const lock = useRef(false),
    reviewShown = useRef(false),
    editVersion = useRef(0),
    focusRef = useRef<HTMLHeadingElement>(null);
  function editDraft(patch: Partial<TierResponse>) {
    editVersion.current++;
    setDraft((previous) => ({ ...previous, ...patch }));
  }
  const current = attempt?.items[attempt.currentIndex];
  const dirty =
    !!current &&
    JSON.stringify(draft) !==
      JSON.stringify(attempt?.responses[current.id] ?? empty);
  const adopt = useCallback((value: AttemptView, preserveDraft = false) => {
    setClockOffset(Date.parse(value.serverNow) - Date.now());
    setTick(Date.now());
    setAttempt(value);
    if (!preserveDraft)
      setDraft(
        value.items[value.currentIndex]
          ? (value.responses[value.items[value.currentIndex].id] ?? empty)
          : empty,
      );
  }, []);
  const load = useCallback(async () => {
    setError("");
    setPaused(false);
    setBusy(true);
    lock.current = true;
    try {
      if (attemptId)
        adopt(
          await api<AttemptView>(
            endpoint + "?id=" + encodeURIComponent(attemptId),
          ),
        );
      else if (followup)
        throw new Error("Pilih tindak lanjut dari hasil posttest.");
      else {
        const entries = await api<AssessmentEntry[]>("/api/assessments");
        if (entries[0]?.serverNow)
          setClockOffset(Date.parse(entries[0].serverNow) - Date.now());
        setTick(Date.now());
        setEntries(entries);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Data belum dapat dimuat.");
      setPaused(true);
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }, [adopt, endpoint, followup, attemptId]);
  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);
  useEffect(() => {
    const timer = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  // Keep schedule availability in sync without starting an attempt or replacing drafts.
  useEffect(() => {
    if (attemptId || followup || !entries) return;
    let active = true;
    const refreshSchedules = async () => {
      if (lock.current) return;
      lock.current = true;
      try {
        const updated = await api<AssessmentEntry[]>("/api/assessments");
        if (!active) return;
        if (updated[0]?.serverNow)
          setClockOffset(Date.parse(updated[0].serverNow) - Date.now());
        setTick(Date.now());
        setEntries(updated);
      } catch {
        // Preserve the last known schedule. Starting a test still checks server access.
      } finally {
        lock.current = false;
      }
    };
    const timer = setInterval(() => void refreshSchedules(), 30000);
    const now = Date.now() + clockOffset;
    const nextBoundary = entries.flatMap(entry => [entry.opensAt, entry.closesAt])
      .filter((value): value is string => !!value)
      .map(Date.parse).filter(value => Number.isFinite(value) && value > now)
      .sort((a, b) => a - b)[0];
    const boundaryTimer = nextBoundary && nextBoundary - now < 2147483000
      ? setTimeout(() => void refreshSchedules(), nextBoundary - now + 100) : undefined;
    window.addEventListener("focus", refreshSchedules);
    return () => {
      active = false;
      clearInterval(timer);
      clearTimeout(boundaryTimer);
      window.removeEventListener("focus", refreshSchedules);
    };
  }, [attemptId, followup, entries, clockOffset]);

  const seconds = attempt
    ? Math.max(
        0,
        Math.ceil((Date.parse(attempt.deadline) - (tick + clockOffset)) / 1000),
      )
    : 0;
  // Poll is only a UI refresh; worker + access transactions enforce deadline independently.
  useEffect(() => {
    if (!attempt || attempt.status !== "OPEN") return;
    let active = true;
    const check = async () => {
      if (lock.current) return;
      lock.current = true;
      try {
        const value = await api<AttemptView>(`${endpoint}?id=${attempt.id}`);
        if (!active) return;
        if (value.status !== "OPEN") {
          adopt(value);
          setError(
            "Waktu tes telah berakhir. Hanya jawaban dengan konfirmasi tersimpan yang masuk hasil.",
          );
          setPaused(false);
        } else if (value.revision !== attempt.revision) {
          setPaused(true);
          setError(
            "Data berubah di tab lain. Muat versi server sebelum melanjutkan; perubahan lokal belum tersimpan.",
          );
        }
      } catch (e) {
        if (active) {
          setError(e instanceof Error ? e.message : "Koneksi terputus.");
          setPaused(true);
        }
      } finally {
        lock.current = false;
      }
    };
    const timer = setInterval(() => void check(), 5000);
    window.addEventListener("focus", check);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, [attempt, dirty, adopt, endpoint]);
  async function start(
    enrollmentId: string,
    phase: Phase,
    existingAttemptId: string | null,
    clickedAt: number,
  ) {
    const entry = entries?.find(
      (entry) => entry.enrollmentId === enrollmentId && entry.phase === phase,
    );
    if (!entry || assessmentAction(entry, clickedAt + clockOffset).disabled) return;
    if (existingAttemptId) {
      router.push(
        `/siswa/tes?attempt=${encodeURIComponent(existingAttemptId)}`,
      );
      return;
    }
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const value = await api<AttemptView>("/api/assessments", {
        enrollmentId,
        phase,
      });
      router.push(`/siswa/tes?attempt=${encodeURIComponent(value.id)}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Tes belum dapat dimulai.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const mutate = useCallback(
    async (command: Command) => {
      if (!attempt || lock.current) return;
      lock.current = true;
      setBusy(true);
      setError("");
      setAck("");
      setPendingAction(command.action);
      const sentEditVersion = editVersion.current;
      try {
        const value = await api<AttemptView>(
          `${endpoint}?id=${attempt.id}`,
          command,
          "PATCH",
        );
        adopt(
          value,
          command.action === "save" &&
            value.status === "OPEN" &&
            editVersion.current !== sentEditVersion,
        );
        setAck(
          value.status === "OPEN"
            ? `Tersimpan · revisi ${value.revision}`
            : "Pengumpulan tercatat di server.",
        );
        setConfirm(false);
        if (command.action === "navigate")
          setTimeout(() => focusRef.current?.focus(), 0);
      } catch (e) {
        setPaused(true);
        setError(
          e instanceof Error ? e.message : "Belum tersimpan. Periksa koneksi.",
        );
      } finally {
        lock.current = false;
        setBusy(false);
        setPendingAction(null);
      }
    },
    [attempt, adopt, endpoint],
  );
  useEffect(() => {
    if (
      !attempt ||
      attempt.status !== "OPEN" ||
      !current ||
      !dirty ||
      busy ||
      paused
    )
      return;
    const timer = setTimeout(() => {
      if (lock.current) {
        setTick(Date.now());
        return;
      }
      void mutate({
        action: "save",
        revision: attempt.revision,
        itemId: current.id,
        response: draft,
      });
    }, 350);
    return () => clearTimeout(timer);
  }, [attempt, current, dirty, busy, paused, draft, mutate, tick]);
  useEffect(() => {
    if (attempt?.status === "OPEN" && attempt.phase === "PRE" &&
      !followup && attempt.items.length > 0 && !dirty && !busy && !paused &&
      !reviewShown.current && attempt.items.every(item => complete(attempt.responses[item.id]))) {
      reviewShown.current = true;
      setConfirm(true);
    }
  }, [attempt, followup, dirty, busy, paused]);
  useEffect(() => {
    if (confirm) focusRef.current?.focus();
  }, [confirm]);
  if (!attempt)
    return <AssessmentIntro initialEnrollmentId={initialEnrollmentId} initialPhase={initialPhase} entries={entries} busy={busy} error={error}
      now={tick + clockOffset} onReload={() => void load()}
      onStart={(entry) => void start(entry.enrollmentId, entry.phase, entry.attemptId, Date.now())} />;
  const completion = assessmentCompletion(attempt.status);
  if (attempt.status !== "OPEN")
    return (
      <>
        {(attempt.phase !== "POST" || attempt.resultsRestricted || followup) && <>
          <h1>{completion.title}</h1>
          <p>{completion.description}</p>
        </>}
        {attempt.resultsRestricted ? (
          <p>{completion.restricted}</p>
        ) : followup ? (
          <p>
            Evaluasi tindak lanjut selesai. Hasil utama tidak berubah. Buka
            kembali hasil posttest melalui daftar tes untuk melihat arahan
            berikutnya.
          </p>
        ) : attempt.phase === "POST" ? (
          <PosttestResult id={attempt.id} />
        ) : (
          <LearningPlan entries={attempt.plan} />
        )}
        <div className="test-actions">
          <Link className="dash-button primary" href="/siswa/tes">
            Kembali ke daftar tes
          </Link>
          <Link className="dash-button" href="/siswa">
            Kembali ke beranda
          </Link>
        </div>
      </>
    );
  if (!current) return <p role="alert">Butir tidak tersedia.</p>;
  const answered = attempt.items.filter((i) =>
    complete(attempt.responses[i.id]),
  ).length;
  return (
    <>
      <div className="test-top">
        <div>
          <p className="eyebrow">
            {confirm ? "Tinjau jawaban" : attempt.phase === "PRE" ? "Diagnosis awal" : "Posttest"}
          </p>
          <h1 ref={confirm ? focusRef : undefined} tabIndex={-1}>
            {confirm ? "Siap mengumpulkan?" : followup ? "Evaluasi tindak lanjut · dua butir" : "Tes three-tier"}
          </h1>
        </div>
        <div>
          <p aria-label="Sisa waktu">
            Sisa waktu: {Math.floor(seconds / 60)}:
            {String(seconds % 60).padStart(2, "0")}
          </p>
          <small>Waktu mengikuti server.</small>
        </div>
      </div>
      {confirm && <p className="learning-intro">Periksa kelengkapan sebelum mengakhiri tes. Jawaban tidak dinilai di layar ini.</p>}
      <p className="dash-badge">
        {attempt.fixture
          ? "FIXTURE SINTETIS · BUKAN INSTRUMEN PENELITIAN"
          : attempt.instrumentStatus === "DRAFT"
            ? "UJI DEVELOPMENT · INSTRUMEN DRAF PEMILIK · BELUM TERVALIDASI"
            : attempt.validationBasis === "ORAL_SUPERVISOR"
              ? "Disahkan pembimbing secara lisan — tercatat oleh pengelola"
              : "Instrumen tervalidasi"}
      </p>
      {error && (
        <StatusPanel title="Perlu perhatian" error>
          <p>{error}</p>
          <p>
            Pilihan lokal: jawaban {draft.answer ?? "belum dipilih"}, alasan{" "}
            {draft.reason ?? "belum dipilih"}, keyakinan{" "}
            {draft.confident === null
              ? "belum dipilih"
              : draft.confident
                ? "yakin"
                : "tidak yakin"}
            .
          </p>
          <button
            className="dash-button"
            disabled={busy}
            onClick={() => void load()}
          >
            Muat versi server (buang perubahan lokal)
          </button>
        </StatusPanel>
      )}
      <p role="status" aria-live="polite">
        {busy
          ? "Menyimpan ke server…"
          : dirty
            ? "Perubahan belum tersimpan."
            : ack || "Menampilkan jawaban yang tercatat di server."}
      </p>
      {confirm ? <AnswerReview attempt={attempt} blocked={busy || dirty || paused || seconds === 0}
        onNavigate={index => void mutate({ action: "navigate", revision: attempt.revision, index })}
        onSubmit={() => void mutate({ action: "submit", revision: attempt.revision })}
        onBack={() => { setConfirm(false); setTimeout(() => focusRef.current?.focus(), 0); }}
      /> : <div className="test-layout">
        <section className="dash-panel">
          <h2 ref={focusRef} tabIndex={-1}>
            Butir {attempt.currentIndex + 1} dari {attempt.items.length}
          </h2>
          {current.reference && (
            <aside className="status-detail" aria-label="Konteks soal rujukan">
              <p>Soal sumber nomor {current.reference.sourceNumber}</p>
              <p>{current.reference.prompt}</p>
            </aside>
          )}
          <p className="question-text">{current.prompt}</p>
          <fieldset disabled={paused || (busy && pendingAction !== "save")}>
            <legend>1. Pilih jawaban</legend>
            {current.answers.map((o) => (
              <label className="test-option" key={o.id}>
                <input
                  type="radio"
                  name="answer"
                  checked={draft.answer === o.id}
                  onChange={() => editDraft({ answer: o.id })}
                />
                <span>{o.text}</span>
              </label>
            ))}
          </fieldset>
          <fieldset disabled={paused || (busy && pendingAction !== "save")}>
            <legend>2. Pilih alasan</legend>
            {current.reasons.map((o) => (
              <label className="test-option" key={o.id}>
                <input
                  type="radio"
                  name="reason"
                  checked={draft.reason === o.id}
                  onChange={() => editDraft({ reason: o.id })}
                />
                <span>{o.text}</span>
              </label>
            ))}
          </fieldset>
          <fieldset disabled={paused || (busy && pendingAction !== "save")}>
            <legend>3. Keyakinan terhadap jawaban dan alasan</legend>
            {[true, false].map((v) => (
              <label className="test-option" key={String(v)}>
                <input
                  type="radio"
                  name="confidence"
                  checked={draft.confident === v}
                  onChange={() => editDraft({ confident: v })}
                />
                <span>{v ? "Yakin" : "Tidak yakin"}</span>
              </label>
            ))}
          </fieldset>
          <p>
            Ketiga tier wajib lengkap dan tersimpan sebelum berpindah. Jawaban
            dapat diedit selama waktu berjalan.
          </p>
          <div className="test-actions">
            {attempt.currentIndex > 0 && (
              <button
                className="dash-button"
                disabled={busy || dirty || paused || !complete(draft)}
                onClick={() =>
                  void mutate({
                    action: "navigate",
                    revision: attempt.revision,
                    index: attempt.currentIndex - 1,
                  })
                }
              >
                Sebelumnya
              </button>
            )}
            {attempt.currentIndex < attempt.items.length - 1 && (
              <button
                className="dash-button primary"
                disabled={busy || dirty || paused || !complete(draft)}
                onClick={() =>
                  void mutate({
                    action: "navigate",
                    revision: attempt.revision,
                    index: attempt.currentIndex + 1,
                  })
                }
              >
                Berikutnya
              </button>
            )}
          </div>
        </section>
        <aside className="dash-panel">
          <h2>Navigator butir</h2>
          <p>
            {answered}/{attempt.items.length} lengkap dan tersimpan
          </p>
          <nav className="question-nav" aria-label="Navigasi butir">
            {attempt.items.map((i, index) => (
              <button
                key={i.id}
                className="dash-button"
                aria-label={`Butir ${index + 1}, ${complete(attempt.responses[i.id]) ? "lengkap" : "belum lengkap"}`}
                aria-current={
                  index === attempt.currentIndex ? "step" : undefined
                }
                disabled={busy || dirty || paused || !complete(draft)}
                onClick={() =>
                  void mutate({
                    action: "navigate",
                    revision: attempt.revision,
                    index,
                  })
                }
              >
                {index + 1}
                {complete(attempt.responses[i.id]) ? " ✓" : ""}
              </button>
            ))}
          </nav>
          <button
            className="dash-button primary"
            disabled={
              answered !== attempt.items.length || dirty || busy || paused
            }
            onClick={() => setConfirm(true)}
          >
            Tinjau jawaban
          </button>
        </aside>
      </div>}
    </>
  );
}
