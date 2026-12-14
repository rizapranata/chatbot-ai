"use client";
import { useEffect, useState } from "react";
type Entry = {
  configurationReady: boolean;
  configurationReason: string;
  classId: string;
  classCode: string;
  runCode: string;
  opensAt: string | null;
  closesAt: string | null;
  durationSeconds: number | null;
  releasedOpens: string | null;
  releasedCloses: string | null;
};

export function PosttestSchedule() {
  const [rows, setRows] = useState<Entry[] | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    fetch("/api/posttest-schedules", { cache: "no-store" })
      .then(async (r) => {
        if (r.status === 401) window.location.replace("/login?reason=expired");
        const b = await r.json();
        if (!r.ok)
          throw new Error(b.error?.message ?? "Jadwal belum dapat dimuat.");
        if (active) setRows(b.data);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [revision]);
  
  async function release(e: Entry, form: HTMLFormElement) {
    setError("");
    setBusy(true);
    try {
      const fields = new FormData(form),
        opensAt = new Date(String(fields.get("opensAt"))).toISOString(),
        closesAt = new Date(String(fields.get("closesAt"))).toISOString();
      const r = await fetch("/api/posttest-schedules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ classId: e.classId, opensAt, closesAt }),
      });
      const b = await r.json();
      if (!r.ok)
        throw new Error(b.error?.message ?? "Jadwal belum dapat dibuka.");
      setRevision((v) => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Periksa jadwal.");
    } finally {
      setBusy(false);
    }
  }
  const local = (iso: string) => {
    const d = new Date(iso);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
  };
  return (
    <section className="dash-panel">
      <h2>Pembukaan posttest</h2>
      <p>
        Peserta yang belum menyelesaikan kegiatan atau video tetap boleh
        mengikuti posttest. Jadwal yang dibuka tidak dapat diubah; durasi
        mengikuti konfigurasi pengelola. Waktu isian mengikuti zona waktu
        perangkat.
      </p>
      {error && (
        <p role="alert">
          {error}{" "}
          <button
            className="dash-button"
            onClick={() => {
              setError("");
              setRevision((v) => v + 1);
            }}
          >
            Muat ulang
          </button>
        </p>
      )}
      {!rows && !error && <p role="status">Memuat jadwal…</p>}
      {rows?.length === 0 && <p>Belum ada kelas dalam cakupan Anda.</p>}
      {rows?.map((e) => (
        <article key={e.classId}>
          <h3>
            {e.classCode} · {e.runCode}
          </h3>
          {e.releasedOpens ? (
            <p>
              Terjadwal: {new Date(e.releasedOpens).toLocaleString()} —{" "}
              {new Date(e.releasedCloses!).toLocaleString()}
            </p>
          ) : !e.configurationReady ? (<p>{e.configurationReason}</p>) : !e.opensAt || !e.closesAt ? (
            <p>
              Menunggu konfigurasi instrumen, durasi, dan rentang jadwal dari
              pengelola.
            </p>
          ) : (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void release(e, event.currentTarget);
              }}
            >
              <p>
                Rentang: {new Date(e.opensAt).toLocaleString()} —{" "}
                {new Date(e.closesAt).toLocaleString()}. Durasi maksimum{" "}
                {e.durationSeconds} detik, dibatasi akhir jadwal.
              </p>
              <label>
                Mulai{" "}
                <input
                  required
                  type="datetime-local"
                  name="opensAt"
                  defaultValue={local(
                    new Date(
                      Math.ceil(Date.parse(e.opensAt) / 60000) * 60000,
                    ).toISOString(),
                  )}
                />
              </label>{" "}
              <label>
                Selesai{" "}
                <input
                  required
                  type="datetime-local"
                  name="closesAt"
                  defaultValue={local(e.closesAt)}
                />
              </label>{" "}
              <button className="dash-button primary" disabled={busy}>
                Tetapkan pembukaan kelas ini
              </button>
            </form>
          )}
        </article>
      ))}
    </section>
  );
}
