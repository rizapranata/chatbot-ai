"use client";
import { useState } from "react";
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
              Selesaikan pengamatan
            </button>
            <button
              className="dash-button"
              disabled={disabled}
              onClick={() => {
                if (
                  window.confirm(
                    "Arsipkan rangkaian dan mulai konfigurasi baru? Pengamatan rangkaian baru harus dicatat kembali. Prediksi serta bantuan tetap tersimpan.",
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
          <p role="status">{b.sealedAt ? "Pengamatan lengkap. Kirim jawaban untuk melanjutkan ke analisis." : "Lengkapi minimal tiga pengamatan berbeda, lalu selesaikan pengamatan."}</p>
        </>
      )}
    </section>
  );
}
