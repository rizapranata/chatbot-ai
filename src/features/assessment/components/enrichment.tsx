"use client";
import { useEffect, useState } from "react";
type Video = { id: string; title: string; available: boolean };
export function EnrichmentVideos({ attemptId }: { attemptId: string }) {
  const [videos,setVideos] = useState<Video[]>([]), [failed,setFailed] = useState<string[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/enrichment?attempt=${encodeURIComponent(attemptId)}`, { signal: controller.signal })
      .then(async r => { if (r.ok) setVideos((await r.json()).data); })
      .catch(() => {});
    return () => controller.abort();
  }, [attemptId]);
  return <section aria-label="Video pengayaan"><h2>Video pengayaan (opsional)</h2>
    <p>Video dapat ditonton setelah posttest. Menonton atau melewatinya tidak mengubah hasil tes atau ketuntasan kegiatan.</p>
    {!videos.length && <p>Video belum tersedia. Anda boleh melewati bagian ini.</p>}
    {videos.map(v => <article key={v.id}><h3>{v.title}</h3>
      {!v.available || failed.includes(v.id) ? <p>Video tidak dapat diputar. Anda boleh melewatinya.</p> :
        <video controls preload="none" style={{ width: "100%" }} aria-label={v.title}
          src={`/api/enrichment?attempt=${encodeURIComponent(attemptId)}&video=${v.id}`}
          onError={() => setFailed(previous => [...previous,v.id])} />}
    </article>)}
  </section>;
}
