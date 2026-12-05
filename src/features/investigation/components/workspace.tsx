"use client";
import { useState, useRef, useEffect } from "react";
import type { MediaAction, InvestigationView } from "../contracts";
import { HydraulicJack, ObservationGraph } from "./hydraulic-jack";
export function InvestigationWorkspace({
  view,
  disabled,
  send,
}: {
  view: InvestigationView;
  disabled: boolean;
  send: (action: MediaAction) => Promise<void>;
}) {
  const [f1, setF1] = useState(""),
    [a1, setA1] = useState(""),
    [a2, setA2] = useState(""),
    [x, setX] = useState(""),
    [y, setY] = useState(""),
    [control, setControl] = useState("");
  const b = view.batch,
    pascal = view.concept === "PASCAL",
    number = (s: string) => (s.trim() ? Number(s) : NaN);
  const player = useRef<HTMLVideoElement>(null),
    resumePlayback = useRef(false);
  useEffect(() => {
    const el = player.current;
    if (!el) return;
    if (disabled) {
      if (!el.paused) {
        resumePlayback.current = true;
        el.pause();
      }
      return;
    }
    if (
      el.ended &&
      b?.video.status !== "COMPLETED" &&
      b?.video.status !== "FAILED" &&
      view.video?.durationSeconds
    ) {
      const timer = setTimeout(
        () =>
          void send({
            kind: "playback",
            position: view.video!.durationSeconds!,
          }),
        0,
      );
      return () => clearTimeout(timer);
    }
    if (resumePlayback.current) {
      resumePlayback.current = false;
      void el.play().catch(() => {});
    }
  }, [disabled, b?.video.status, view.video, send]);
  const locked = disabled || Boolean(b?.sealedAt);
  return (
    <section className="investigation">
      <h2>
        {pascal
          ? "Laboratorium Pascal · model ideal"
          : "Simulasi dan pengamatan"}
      </h2>
      <p>
        DEVELOPMENT · rentang uji belum tervalidasi untuk penelitian.{" "}
        {pascal
          ? "Gesekan dan beda tinggi diabaikan. Gambar tidak berskala; beban ilustratif 5 kg dan langkah 10 cm."
          : "Pengamatan manual memakai rentang sintetis 0–10, unit u/v; bukan paket data penelitian."}
      </p>
      {view.simulationUrl && (
        <p>
          <a
            href={view.simulationUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Buka PhET{" "}
            {view.concept === "HYDROSTATIC" ? "Under Pressure" : "Buoyancy"}
          </a>
        </p>
      )}
      {!b ? (
        <div className="investigation-inputs">
          {pascal ? (
            <>
              <label>
                Gaya F₁ (N), 10–500
                <input
                  type="number"
                  min="10"
                  max="500"
                  value={f1}
                  onChange={(e) => setF1(e.target.value)}
                  disabled={disabled}
                />
              </label>
              <label>
                Luas A₁ (cm²), 1–50
                <input
                  type="number"
                  min="1"
                  max="50"
                  value={a1}
                  onChange={(e) => setA1(e.target.value)}
                  disabled={disabled}
                />
              </label>
            </>
          ) : (
            <label>
              Variabel kontrol yang dipertahankan
              <input
                value={control}
                onChange={(e) => setControl(e.target.value)}
                maxLength={500}
                disabled={disabled}
              />
            </label>
          )}
          <button
            className="dash-button"
            disabled={disabled || (pascal ? !f1 || !a1 : !control.trim())}
            onClick={() =>
              void send(
                pascal
                  ? { kind: "configure", f1: number(f1), a1: number(a1) }
                  : { kind: "manual-configure", control },
              )
            }
          >
            Kunci konfigurasi
          </button>
        </div>
      ) : (
        <>
          <p>
            Rangkaian {b.id} · {b.version} · {view.archiveCount} arsip ·{" "}
            {b.rows.length} nilai berbeda
          </p>
          <p>{b.control}</p>
          {pascal && (
            <>
              <p>
                F₁: {b.f1} N · A₁: {b.a1} cm² (terkunci) · A₂: {b.a2} cm²
              </p>
              <div className="investigation-inputs">
                <label>
                  A₂ baru (cm²), lebih besar dari A₁
                  <input
                    type="number"
                    value={a2}
                    onChange={(e) => setA2(e.target.value)}
                    disabled={locked}
                  />
                </label>
                <button
                  className="dash-button"
                  disabled={locked || !a2}
                  onClick={() => void send({ kind: "area", a2: number(a2) })}
                >
                  Atur A₂
                </button>
              </div>
              <HydraulicJack batch={b} reading={view.reading} />
              <div className="test-actions">
                <button
                  className="dash-button"
                  disabled={locked}
                  onClick={() => void send({ kind: "pump" })}
                >
                  Pompa satu kali
                </button>
                <button
                  className="dash-button"
                  disabled={locked}
                  onClick={() => void send({ kind: "lower" })}
                >
                  Turunkan beban
                </button>
                <button
                  className="dash-button"
                  disabled={locked}
                  onClick={() => void send({ kind: "record" })}
                >
                  Catat pengamatan
                </button>
              </div>
              <p>
                {view.reading?.canLift
                  ? "Gaya cukup untuk mengangkat."
                  : "Gaya belum cukup untuk mengangkat."}{" "}
                Kenaikan {b.lift.toFixed(2)} cm · {b.pumps} pompaan. Pompa bukan
                syarat tuntas.
              </p>
              <p>
                p₁: {view.reading?.p1} Pa · p₂: {view.reading?.p2} Pa · F₂:{" "}
                {view.reading?.f2} N
              </p>
            </>
          )}
          {!pascal && (
            <div className="investigation-inputs">
              <label>
                Nilai bebas ({view.manual.unitX})
                <input
                  type="number"
                  value={x}
                  onChange={(e) => setX(e.target.value)}
                  disabled={locked}
                />
              </label>
              <label>
                Hasil diamati ({view.manual.unitY})
                <input
                  type="number"
                  value={y}
                  onChange={(e) => setY(e.target.value)}
                  disabled={locked}
                />
              </label>
              <button
                className="dash-button"
                disabled={locked || !x || !y}
                onClick={() =>
                  void send({
                    kind: "manual-record",
                    x: number(x),
                    y: number(y),
                    unitX: view.manual.unitX,
                    unitY: view.manual.unitY,
                  })
                }
              >
                Simpan pengamatan manual
              </button>
            </div>
          )}
          <div className="investigation-table">
            <table>
              <caption>Pengamatan tersimpan di server</caption>
              <thead>
                <tr>
                  <th>Nilai bebas</th>
                  <th>Hasil</th>
                  {pascal && (
                    <>
                      <th>p₁ (Pa)</th>
                      <th>p₂ (Pa)</th>
                    </>
                  )}
                  <th>Waktu</th>
                </tr>
              </thead>
              <tbody>
                {b.rows.map((r) => (
                  <tr key={r.x}>
                    <td>
                      {r.x} {r.unitX}
                    </td>
                    <td>
                      {r.y} {r.unitY}
                    </td>
                    {pascal && (
                      <>
                        <td>{r.p1}</td>
                        <td>{r.p2}</td>
                      </>
                    )}
                    <td>{r.at}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!b.rows.length && <p>Belum ada pengamatan.</p>}
          </div>
          {pascal && <ObservationGraph rows={b.rows} />}
          <div className="test-actions">
            <button
              className="dash-button"
              disabled={locked || b.rows.length < 3}
              onClick={() => void send({ kind: "seal" })}
            >
              Selesaikan pengamatan dan buka video
            </button>
            <button
              className="dash-button"
              disabled={disabled}
              onClick={() => {
                if (
                  window.confirm(
                    "Arsipkan rangkaian dan mulai konfigurasi baru? Bukti video rangkaian baru harus diulang. Prediksi serta bantuan tetap tersimpan.",
                  )
                )
                  void send({ kind: "reset" });
              }}
            >
              Rangkaian baru (arsipkan)
            </button>
          </div>
          <button
            className="dash-button"
            disabled={disabled}
            onClick={() =>
              void send({ kind: "media-failed", resource: "simulation" })
            }
          >
            Laporkan simulasi gagal
          </button>
          {b.incidents.length > 0 && (
            <p role="status">
              Laporan gangguan tersimpan. Data tetap tersimpan; hubungi guru
              untuk bantuan teknis.
            </p>
          )}
          <p>
            Tabel cadangan belum tersedia: menunggu bahan tervalidasi. Tidak ada
            data pengganti otomatis.
          </p>
          <h3>Video wajib</h3>
          <p role="status">
            {!b.sealedAt
              ? "Video terkunci sampai pengamatan lengkap."
              : !view.video
                ? "Video belum tersedia. Analisis tetap terkunci."
                : `Status: ${b.video.status}. Membuka tautan bukan bukti selesai menonton.`}
          </p>
          {b.sealedAt && view.video && (
            <>
              <p>{view.video.title}</p>
              {view.video.mode === "native" && (
                <button
                  className="dash-button"
                  disabled={disabled || b.video.status === "FAILED"}
                  onClick={() => void send({ kind: "link-opened" })}
                >
                  Buka pemutar video
                </button>
              )}
              {view.video.mode === "external" && (
                <>
                  <a
                    href={
                      disabled || b.video.status === "FAILED"
                        ? undefined
                        : view.video.url
                    }
                    aria-disabled={disabled || b.video.status === "FAILED"}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => {
                      if (disabled || b.video.status === "FAILED")
                        e.preventDefault();
                      else void send({ kind: "link-opened" });
                    }}
                  >
                    Buka video eksternal
                  </a>
                  <p>
                    Bukti pemutaran tidak dapat dilacak. Mekanisme konfirmasi
                    menunggu keputusan; analisis tetap terkunci.
                  </p>
                </>
              )}
              {b.video.openedAt &&
                view.video.mode === "native" &&
                b.video.status !== "FAILED" && (
                  <video
                    ref={player}
                    key={b.id}
                    controls
                    preload="metadata"
                    src={view.video.url}
                    onLoadedMetadata={(e) => {
                      e.currentTarget.currentTime = b.video.lastPosition;
                    }}
                    onPlay={(e) => {
                      if (!b.video.lastAt) {
                        e.currentTarget.currentTime = 0;
                        void send({ kind: "playback", position: 0 });
                      }
                    }}
                    onRateChange={(e) => {
                      e.currentTarget.playbackRate = 1;
                    }}
                    onTimeUpdate={(e) => {
                      if (
                        !disabled &&
                        b.video.lastAt &&
                        e.currentTarget.currentTime - b.video.lastPosition >= 5
                      )
                        void send({
                          kind: "playback",
                          position: e.currentTarget.currentTime,
                        });
                    }}
                    onEnded={() => {
                      if (!disabled)
                        void send({
                          kind: "playback",
                          position: view.video!.durationSeconds!,
                        });
                    }}
                    onError={() => {
                      if (!disabled)
                        void send({ kind: "media-failed", resource: "video" });
                    }}
                  />
                )}
              <button
                className="dash-button"
                disabled={disabled}
                onClick={() =>
                  void send({ kind: "media-failed", resource: "video" })
                }
              >
                Laporkan video gagal
              </button>
            </>
          )}
        </>
      )}
    </section>
  );
}
