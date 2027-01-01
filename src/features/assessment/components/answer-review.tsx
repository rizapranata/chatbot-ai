import { complete, type AttemptView } from "../contracts";

export function AnswerReview({
  attempt,
  blocked,
  onNavigate,
  onSubmit,
  onBack,
}: {
  attempt: AttemptView;
  blocked: boolean;
  onNavigate: (index: number) => void;
  onSubmit: () => void;
  onBack: () => void;
}) {
  const answered = attempt.items.filter((item) =>
    complete(attempt.responses[item.id]),
  ).length;
  return (
    <section className="dash-panel answer-review" aria-label="Tinjauan jawaban">
      <h2>
        {answered} dari {attempt.items.length} butir lengkap
      </h2>
      <nav
        className="answer-review-grid"
        aria-label="Periksa jawaban per butir"
      >
        {attempt.items.map((item, index) => {
          const done = complete(attempt.responses[item.id]);
          return (
            <button
              key={item.id}
              className="dash-button"
              disabled={blocked}
              aria-label={`Butir ${index + 1}, ${done ? "lengkap" : "belum lengkap"}`}
              onClick={() => onNavigate(index)}
            >
              {index + 1}
              {done ? " ✓" : " —"}
            </button>
          );
        })}
      </nav>
      <div className="answer-review-footer">
        <p>
          Setelah dikumpulkan, jawaban tes ini dikunci dan tidak dapat diubah.
        </p>
        <div className="test-actions">
          <button
            className="dash-button primary"
            disabled={blocked || answered !== attempt.items.length}
            onClick={onSubmit}
          >
            Kumpulkan jawaban
          </button>
          <button className="dash-button" disabled={blocked} onClick={onBack}>
            Periksa kembali
          </button>
        </div>
      </div>
    </section>
  );
}
