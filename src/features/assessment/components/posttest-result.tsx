"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { posttestOutcome } from "@/server/assessment/posttest";
import { ConceptComparison } from "./concept-comparison";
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
      {data && <PosttestOutcome data={data} id={id} busy={busy} start={start} />}
    </section>
  );
}

export function PosttestOutcome({ data, id, busy, start }: {
  data: Outcome; id: string; busy: boolean; start: (concept: Outcome["concepts"][number]["concept"]) => Promise<void>;
}) {
  return (
        <>
          <p className="eyebrow">Perkembangan konsep</p>
          <h1>Lihat perjalanan pemahamanmu.</h1>
          <p className="learning-intro">Hasil utama tetap tersimpan. Kegiatan tindak lanjut dicatat secara terpisah.</p>
          <div className="concept-results-grid">
            {data.concepts.map((c) => (
              <article className="dash-panel" key={c.concept}>
                <h2>{c.title}</h2>
                <ConceptComparison pre={c.preCategory} post={c.postCategory} />
                {c.postCategory === "SC" && <span className="concept-badge concept-sc">Kegiatan selesai</span>}
                {c.postCategory === "LK" && <span className="concept-badge concept-lk">Penguatan bersama guru</span>}
                {c.status === "WAITING_CONTENT" && (
                  <p>
                    Menunggu paket alternatif atau penguatan tervalidasi dari
                    pemilik tesis.
                  </p>
                )}
                {c.message && <p>{c.message}</p>}
                {c.postCategory === "LK" && c.activityText && <p>{c.activityText}</p>}
                {c.status === "READY" && (
                  <details className="concept-remediation">
                    <summary className="dash-button primary">Mulai remediasi ulang</summary>
                    {c.phenomenon && <p>{c.phenomenon}</p>}
                    {c.activityText && <p>{c.activityText}</p>}
                    <p>Selesaikan kegiatan di atas sebelum mulai evaluasi dua butir. Waktu evaluasi dimulai saat tombol ditekan.</p>
                    <button className="dash-button" disabled={busy} onClick={() => void start(c.concept)}>
                      Saya sudah mengikuti kegiatan · mulai evaluasi
                    </button>
                  </details>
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
          <p className="concept-legend">SC = paham konsep · MSC = miskonsepsi · LK = kurang pengetahuan. Perubahan MSC ke LK berbeda dari pencapaian SC.</p>
          <p>{data.summary.complete} dari {data.summary.total} butir lengkap. Butir yang belum lengkap tetap tercatat dalam hasil.</p>
          <div className="test-actions"><Link className="dash-button" href="/siswa/riwayat">Buka riwayat belajar</Link></div>
        </>

  );
}
