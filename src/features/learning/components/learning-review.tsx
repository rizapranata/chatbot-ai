import Link from "next/link";
import { conceptNames, type Concept } from "../../assessment/contracts";
import { stageLabels, type LearningView } from "../contracts";

export function LearningReview({
  session,
  concept,
  labels,
}: {
  session: LearningView;
  concept: Concept;
  labels: Record<string, string>;
}) {
  const history = session.history.filter((event) => event.concept === concept);
  return (
    <div className="learning-overview">
      <header className="learning-overview-heading">
        <p className="eyebrow">Tinjauan kegiatan</p>
        <h1>{conceptNames[concept]}</h1>
        <p className="dash-intro">
          Tinjau jawaban dan umpan balik yang tersimpan. Tampilan ini tidak
          mengubah progres belajar.
        </p>
      </header>
      <section className="dash-panel learning-history">
        <h2>Jawaban yang sudah dikirim</h2>
        <p>
          Menampilkan rekaman konsep ini dari maksimal 100 kiriman terbaru dalam
          sesi.
        </p>
        {!history.length && (
          <p>Belum ada rekaman jawaban konsep ini dalam kiriman terbaru.</p>
        )}
        {history.map((event, index) => (
          <article key={`${event.at}-${index}`}>
            <h3>{stageLabels[event.stage]}</h3>
            <p>{event.feedback}</p>
            <dl>
              {Object.entries(event.evidence).map(([field, value]) => (
                <div key={field}>
                  <dt>{labels[field] ?? field}</dt>
                  <dd>
                    {typeof value === "string"
                      ? value
                      : Array.isArray(value)
                        ? value
                            .map(
                              (row) =>
                                `${row.x} ${row.unitX} → ${row.y} ${row.unitY}`,
                            )
                            .join("; ")
                        : "—"}
                  </dd>
                </div>
              ))}
            </dl>
            <time dateTime={event.at}>
              {new Date(event.at).toLocaleString("id-ID", {
                dateStyle: "medium",
                timeStyle: "short",
                timeZone: "Asia/Jakarta",
              })}{" "}
              WIB
            </time>
          </article>
        ))}
      </section>
      <Link className="dash-button" href="/siswa/belajar">
        Kembali ke ruang belajar
      </Link>
    </div>
  );
}
