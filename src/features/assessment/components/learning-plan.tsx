import Link from "next/link";
import type { PlanEntry } from "../contracts";
export function LearningPlan({ entries }: { entries: PlanEntry[] }) {
  return (
    <section className="dash-panel">
      <p className="eyebrow">Rencana kegiatan</p>
      <h2>Langkah belajar berikutnya</h2>
      <p>
        Ikuti urutan subkonsep. Ketersediaan kegiatan diperiksa server
        berdasarkan paket dan jadwal.
      </p>
      <ol className="plan-list">
        {entries.map((entry, i) => (
          <li key={entry.concept}>
            <span className="dash-badge">{i + 1}</span>
            <div>
              <h3>{entry.title}</h3>
              <p>{entry.activity}</p>
              <small>Ketersediaan diperiksa di ruang belajar</small>
            </div>
          </li>
        ))}
      </ol>
      <Link className="dash-button" href="/siswa/belajar">
        Periksa ruang belajar
      </Link>
    </section>
  );
}
