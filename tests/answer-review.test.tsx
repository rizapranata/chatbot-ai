import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AnswerReview } from "../src/features/assessment/components/answer-review";
import type { AttemptView } from "../src/features/assessment/contracts";

const response = { answer: "A", reason: "B", confident: false };
function render(responses: AttemptView["responses"], blocked = false) {
  const attempt = { items: [{ id: "one" }, { id: "two" }], responses } as AttemptView;
  return renderToStaticMarkup(<AnswerReview attempt={attempt} blocked={blocked}
    onNavigate={() => {}} onSubmit={() => {}} onBack={() => {}} />);
}
describe("answer review", () => {
  it("counts all three tiers, including a not-confident answer, without grading", () => {
    const html = render({ one: response, two: response });
    expect(html).toContain("2 dari 2 butir lengkap");
    expect(html).toContain('aria-label="Butir 2, lengkap"');
    expect(html).toMatch(/<button class="dash-button primary">Kumpulkan jawaban/);
    expect(html).toContain("Periksa kembali");
    expect(html).not.toContain("benar");
  });
  it("prevents submission while a tier is missing", () => {
    const html = render({ one: response, two: { ...response, confident: null } });
    expect(html).toContain("1 dari 2 butir lengkap");
    expect(html).toContain('aria-label="Butir 2, belum lengkap"');
    expect(html).toMatch(/<button class="dash-button primary" disabled="">Kumpulkan jawaban/);
  });
  it("blocks actions when saving, paused, or out of time", () => {
    const html = render({ one: response, two: response }, true);
    expect(html.match(/disabled=""/g)).toHaveLength(4);
  });
});
