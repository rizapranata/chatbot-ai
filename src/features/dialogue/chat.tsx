"use client";
import { useEffect, useRef, useState } from "react";
import type { LearningView } from "../learning/contracts";
import type { ChatTurn } from "./contracts";
const pending = (t: ChatTurn) => ["QUEUED", "RUNNING"].includes(t.status);
class ChatError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}
async function call<T>(
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const r = await fetch(path, {
    method,
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  if (r.status === 401) window.location.replace("/login?reason=expired");
  const v = await r.json();
  if (!r.ok)
    throw new ChatError(v.error?.message ?? "Koneksi gagal.", r.status);
  return v.data;
}

export function DialogueChat({
  session,
  disabled,
  onBusy,
  onComplete,
}: {
  session: LearningView;
  disabled: boolean;
  onBusy: (busy: boolean) => void;
  onComplete: () => Promise<void>;
}) {
  const [retryLocked, setRetryLocked] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([]),
    [text, setText] = useState(""),
    [error, setError] = useState(""),
    [sending, setSending] = useState(false);
  const command = useRef<{
      sessionId: string;
      commandId: string;
      revision: number;
      message: string;
    } | null>(null),
    seen = useRef(new Set<string>()),
    initialized = useRef(false);
  const busy = sending || turns.some(pending);

  useEffect(() => {
    onBusy(busy);
    return () => onBusy(false);
  }, [busy, onBusy]);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      try {
        const rows = await call<ChatTurn[]>(
          "GET",
          `/api/dialogue?sessionId=${session.id}`,
        );
        if (!active) return;
        setTurns(rows);
        const terminal = rows.filter(
          (t) => !pending(t) && !seen.current.has(t.id),
        );
        rows.filter((t) => !pending(t)).forEach((t) => seen.current.add(t.id));
        if (
          terminal.length &&
          (initialized.current ||
            terminal.some((t) => t.commandId === command.current?.commandId))
        ) {
          command.current = null;
          setRetryLocked(false);
          await onComplete();
        }
        initialized.current = true;
      } catch (e) {
        if (active)
          setError(e instanceof Error ? e.message : "Belum tersedia.");
      } finally {
        if (active) timer = setTimeout(load, 1500);
      }
    };
    void load();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [session.id, onComplete]);

  async function send() {
    if (busy || disabled || !text.trim()) return;
    setSending(true);
    setRetryLocked(true);
    setError("");
    command.current ??= {
      sessionId: session.id,
      commandId: crypto.randomUUID(),
      revision: session.revision,
      message: text.trim(),
    };
    try {
      const t = await call<ChatTurn>("POST", "/api/dialogue", command.current);
      setTurns((rows) =>
        rows.some((x) => x.id === t.id) ? rows : [...rows, t],
      );
      setText("");
    } catch (e) {
      if (e instanceof ChatError && e.status < 500) {
        command.current = null;
        setRetryLocked(false);
        if (e.status === 409) await onComplete();
      }
      setError(
        e instanceof Error
          ? e.message
          : "Belum mendapat ack. Coba kirim kembali dengan ID yang sama.",
      );
    } finally {
      setSending(false);
    }
  }

  async function cancel() {
    setError("");
    try {
      const commandId =
        command.current?.commandId ?? turns.find(pending)?.commandId;
      if (commandId)
        await call("DELETE", "/api/dialogue", {
          sessionId: session.id,
          commandId,
        });
      command.current = null;
      setRetryLocked(false);
      await onComplete();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Pembatalan belum terkonfirmasi.",
      );
    }
  }

  const blockedReason = busy
    ? "Pesan sedang diproses; tunggu hasil atau batalkan."
    : !session.writable
      ? "Dialog dinonaktifkan karena kegiatan tidak dapat ditulis pada jadwal/status ini."
      : session.dialogueReady === false
        ? (session.dialogueReason ?? "Prasyarat dialog belum tersedia.")
        : session.clarifications >= 2
          ? "Kuota dua klarifikasi untuk pertanyaan ini sudah digunakan."
          : disabled
            ? "Selesaikan penyimpanan isian atau muat status server sebelum mengirim pesan."
            : "";
  return (
    <section className="dash-panel" aria-label="Dialog Sokratik">
      <h2>Dialog bersama FluBot</h2>
      <p>
        {session.fixture ? "FIXTURE DEVELOPMENT" : "NON-FIXTURE DEVELOPMENT"} —
        dialog tidak menilai jawaban atau memindahkan tahap. Maksimal dua
        klarifikasi per pertanyaan, berbagi kuota dengan kegiatan.
      </p>
      <div role="log" aria-live="polite">
        {!turns.length && (
          <p>
            Belum ada percakapan. Sumber atau naskah yang belum tersedia akan
            ditampilkan sebagai keterbatasan.
          </p>
        )}
        {turns.map((t) => (
          <article key={t.id}>
            <p>
              <strong>Kamu:</strong> {t.message}
            </p>
            <p>
              <strong>FluBot:</strong>{" "}
              {pending(t)
                ? "Memproses dan memvalidasi respons…"
                : (t.reply ??
                  (t.status === "CANCELLED"
                    ? "Permintaan dibatalkan."
                    : "Respons tidak diterapkan. Muat status kegiatan dan coba kembali."))}
            </p>
            {t.mode && (
              <small>
                {t.mode === "FIXED_VALIDATED" || t.mode === "FIXED_PROCESS"
                  ? "Mode naskah tetap"
                  : t.mode === "OLLAMA_VALIDATED"
                    ? "Dialog tervalidasi server"
                    : "Respons terbatas"}{" "}
                · Jawaban belum dinilai
              </small>
            )}
          </article>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      <label className="learning-field">
        Pesan
        <textarea
          rows={3}
          maxLength={1500}
          value={text}
          disabled={Boolean(blockedReason) || retryLocked}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <p role="status">
        {blockedReason ||
          (!text.trim()
            ? "Tuliskan pesan sebelum mengirim."
            : "Pesan siap dikirim; jawaban tidak meloloskan tahap.")}
      </p>
      <div className="test-actions">
        <button
          className="dash-button primary"
          disabled={Boolean(blockedReason) || !text.trim()}
          onClick={() => void send()}
        >
          Kirim pesan
        </button>
        {busy && (
          <button
            className="dash-button"
            disabled={sending}
            onClick={() => void cancel()}
          >
            Batalkan
          </button>
        )}
      </div>
    </section>
  );
}
