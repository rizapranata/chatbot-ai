"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { posttestOutcome } from "@/server/assessment/posttest";
type Outcome = Awaited<ReturnType<typeof posttestOutcome>>;
export function PosttestResult({ id }: { id: string }) {
  const router = useRouter();
  const [data, setData] = useState<Outcome | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [retry, setRetry] = useState(0);

  useEffect(() => {
    let live = true;
    fetch("/api/posttest-results?id=" + id, { cache: "no-store" })
      .then(async (r) => {
        if (r.status === 401) window.location.replace("/login?reason=expired");
        const b = await r.json();
        if (!r.ok)
          throw new Error(b.error?.message ?? "Belum dapat memuat hasil.");
        if (live) setData(b.data);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [id, retry]);

  async function start(concept: Outcome["concepts"][number]["concept"]) {
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/followups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          posttestId: id,
          concept,
          activityAcknowledged: true,
        }),
      });
      const b = await r.json();
      if (!r.ok) throw new Error(b.error?.message ?? "Belum tersedia.");
      router.push(`/siswa/tindak-lanjut?attempt=${b.data.id}&posttest=${id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Belum tersedia.");
    } finally {
      setBusy(false);
    }
  }
  
  return (
    <section aria-label="Hasil posttest">
      {error && (
        <p role="alert">
          {error}{" "}
          <button
            className="dash-button"
            onClick={() => {
              setError("");
              setRetry((v) => v + 1);
            }}
          >
            Coba muat lagi
          </button>
        </p>
      )}
      {!data && !error && <p role="status">Memuat hasil…</p>}
      {data && (
        <>
          <h2>Hasil utama tersimpan</h2>
          <p>
            {data.summary.complete}/{data.summary.total} butir lengkap.{" "}
            {data.summary.correctThreeTier} butir memiliki jawaban dan alasan
            benar dengan keyakinan.
          </p>
          <p>
            {data.treatmentComplete === null
              ? "Catatan kelengkapan perlakuan tidak tersedia untuk attempt lama."
              : data.treatmentComplete
                ? "Kegiatan perlakuan selesai."
                : "Perlakuan belum lengkap, termasuk kegiatan atau video yang belum selesai. Hasil posttest tetap tersimpan."}
          </p>
          <h2>Pembahasan</h2>
          {data.discussionStatus === "WAITING_CONTENT" ? (
            <p>
              Pembahasan menunggu bahan tervalidasi. Tidak ada pembahasan yang
              dibuat otomatis.
            </p>
          ) : (
            data.discussions.map((d, i) => (
              <details key={i}>
                <summary>{d.prompt}</summary>
                <p>Jawaban: {d.answer}</p>
                <p>Alasan: {d.reason}</p>
                <p>{d.explanation}</p>
              </details>
            ))
          )}
          <h2>Kegiatan setelah posttest</h2>
          <p>
            Hasil tindak lanjut disimpan terpisah dan tidak mengganti hasil
            utama.
          </p>
          <div className="dash-grid">
            {data.concepts.map((c) => (
              <article className="dash-panel" key={c.concept}>
                <h3>{c.title}</h3>
                <p>{c.activity}</p>
                {c.status === "WAITING_CONTENT" && (
                  <p>
                    Menunggu paket alternatif atau penguatan tervalidasi dari
                    pemilik tesis.
                  </p>
                )}
                {c.phenomenon && <p>{c.phenomenon}</p>}
                {c.activityText && <p>{c.activityText}</p>}
                {c.message && <p>{c.message}</p>}
                {c.status === "READY" && (
                  <>
                    <p>
                      Selesaikan kegiatan di atas sebelum mulai evaluasi dua
                      butir. Waktu evaluasi dimulai saat tombol ditekan.
                    </p>
                    <button
                      className="dash-button primary"
                      disabled={busy}
                      onClick={() => void start(c.concept)}
                    >
                      Saya sudah mengikuti kegiatan · mulai evaluasi
                    </button>
                  </>
                )}
                {c.attemptId && c.status === "OPEN" && (
                  <Link
                    className="dash-button"
                    href={`/siswa/tindak-lanjut?attempt=${c.attemptId}&posttest=${id}`}
                  >
                    Lanjutkan evaluasi
                  </Link>
                )}
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
