"use client";
import { useEffect, useRef, useState } from "react";
import type { LearningView } from "../learning/contracts";
import type { ChatTurn } from "./contracts";
import { turnMessage, turnModeLabel } from "./presentation";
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
  const logRef = useRef<HTMLDivElement>(null);
  const followLatest = useRef(true);
  useEffect(() => {
    const log = logRef.current;
    if (log && followLatest.current) log.scrollTop = log.scrollHeight;
  }, [turns]);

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
    followLatest.current = true;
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
          : "Pengiriman belum terkonfirmasi. Coba kirim kembali; pesan yang sama tidak akan digandakan.",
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
      ? "Percakapan ditutup untuk sesi ini. Tanyakan jadwal kegiatan kepada guru."
      : session.dialogueReady === false
        ? "FluBot belum tersedia untuk kegiatan ini. Mintalah bantuan guru."
        : session.clarifications >= 2
          ? "Dua kesempatan bantuan sudah digunakan. Tuliskan jawaban kegiatanmu atau mintalah bantuan guru."
          : disabled
            ? "Tunggu jawabanmu tersimpan sebelum bertanya. Jika penyimpanan gagal, muat ulang jawaban tersimpan."
            : "";
  return (
    <section id="tanya-flubot" className="dash-panel flubot-chat" aria-label="Dialog Sokratik">
      <header className="learning-card-header"><span className="flubot-avatar" aria-hidden="true">F</span><div><h2>Tanya FluBot</h2><p>Teman berpikir saat kamu membutuhkan arahan</p></div></header>
      <p className="flubot-chat-intro">Tanyakan bagian yang belum kamu pahami. Pesan di sini tidak menggantikan jawaban kegiatanmu.</p>
      <div ref={logRef} onScroll={() => { const log = logRef.current; if (log) followLatest.current = log.scrollHeight - log.scrollTop - log.clientHeight < 48; }} className="flubot-messages" role="log" aria-live="polite" aria-label="Percakapan dengan FluBot">
        {!turns.length && <div className="flubot-bubble"><strong>FluBot</strong><p>Bagian mana dari pertanyaan kegiatan yang masih membingungkan? Ceritakan dengan bahasamu sendiri.</p></div>}
        {turns.map((t) => (
          <article key={t.id}>
            <p className="flubot-bubble flubot-user">
              <strong>Kamu:</strong> {t.message}
            </p>
            <p className="flubot-bubble">
              <strong>FluBot:</strong>{" "}
              {turnMessage(t)}
            </p>
            {turnModeLabel(t) && <small>{turnModeLabel(t)} · Jawaban belum dinilai</small>}
          </article>
        ))}
      </div>
      <div className="flubot-composer">
      <p className="learning-help"><a href="#jawaban-kegiatan">Kembali ke jawaban kegiatan ↑</a> · Bantuan tersisa: {Math.max(0, 2 - session.clarifications)} dari 2</p>
      {error && <p role="alert">{error}</p>}
      <label className="learning-field">
        Apa yang ingin kamu tanyakan?
        <textarea
          placeholder="Contoh: Apa yang perlu saya jelaskan pada bagian alasan?"
          aria-describedby="flubot-send-status"
          rows={3}
          maxLength={1500}
          value={text}
          disabled={Boolean(blockedReason) || retryLocked}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <p id="flubot-send-status" role="status">
        {blockedReason ||
          (!text.trim()
            ? "Tuliskan pesan sebelum mengirim."
            : "Setelah mendapat arahan, lanjutkan jawaban kegiatanmu di atas.")}
      </p>
      <div className="test-actions">
        <button
          className="dash-button primary"
          disabled={Boolean(blockedReason) || !text.trim()}
          onClick={() => void send()}
        >
          {retryLocked && !busy ? "Coba kirim kembali" : "Kirim pertanyaan"}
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
      </div>
    </section>
  );
}
