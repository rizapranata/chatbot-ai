import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ParticipantResults, filterParticipants } from "../src/features/monitoring/participant-results";
import type { Monitoring, TestRecord } from "../src/server/monitoring/service";
const participants = [
  { code: "P-one", tests: [], learning: null, group: "EXPERIMENTAL" },
  { code: "P-two", tests: [{ phase: "PRE", status: "SUBMITTED" }], learning: null, group: "EXPERIMENTAL" },
] as Monitoring["participants"];
const roster = [{ code: "P-one", name: "Budi", username: "budi.01" }, { code: "P-two", name: null, username: "ani.02" }];
describe("participant results table", () => {
  it("shows names and account fallback without internal participant codes", () => {
    const html = renderToStaticMarkup(<ParticipantResults participants={participants} roster={roster} busy={false} selected="" researcher={false} onSelect={() => {}} />);
    expect(html).toContain("Budi");
    expect(html).toContain("ani.02");
    expect(html).toContain("@budi.01");
    expect(html).toContain("Lihat detail Budi");
    expect(html).not.toContain("P-one");
    expect(html).not.toContain("Peserta 1");
  });
  it("searches names and usernames, sorts alphabetically, and handles no match", () => {
    expect(filterParticipants(participants, roster, "", "all").map(p => p.code)).toEqual(["P-two", "P-one"]);
    expect(filterParticipants(participants, roster, " BUDI ", "all").map(p => p.code)).toEqual(["P-one"]);
    expect(filterParticipants(participants, roster, "ani.02", "all").map(p => p.code)).toEqual(["P-two"]);
    expect(filterParticipants(participants, roster, "missing", "all")).toEqual([]);
  });
  it("filters pending pretest, pending posttest and finalized posttest separately", () => {
    expect(filterParticipants(participants, roster, "", "pre").map(p => p.code)).toEqual(["P-one"]);
    expect(filterParticipants(participants, roster, "", "post").map(p => p.code)).toEqual(["P-two"]);
    const finished = [{ ...participants[1], tests: [...participants[1].tests, { phase: "POST", status: "TIMED_OUT" } as TestRecord] }];
    expect(filterParticipants(finished, roster, "", "done")).toHaveLength(1);
    expect(filterParticipants(finished, roster, "", "post")).toHaveLength(0);
  });
});
