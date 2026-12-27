import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { InvestigationWorkspace } from "../src/features/investigation/components/workspace";
import { applyMedia, investigationView } from "../src/server/investigation/machine";
import { mediaConfigSchema } from "../src/server/investigation/config";

it("shows observation completion without a player, watch link or video requirement", () => {
  const at = "2026-12-22T00:00:00Z";
  let state = applyMedia(undefined, "PASCAL", {}, { kind: "configure", f1: 100, a1: 10 }, at);
  for (const a2 of [20, 30, 40]) {
    state = applyMedia(state, "PASCAL", {}, { kind: "area", a2 }, at);
    state = applyMedia(state, "PASCAL", {}, { kind: "record" }, at);
  }
  state = applyMedia(state, "PASCAL", {}, { kind: "seal" }, at);
  const html = renderToStaticMarkup(<InvestigationWorkspace view={investigationView(state, "PASCAL")} disabled={false} send={async () => {}} />);
  expect(html).toContain("Kirim jawaban untuk melanjutkan ke analisis");
  expect(html).not.toMatch(/video|playback|tonton/i);
});

it("discards video configuration in existing packages", () => {
  expect(mediaConfigSchema.parse({ PASCAL: { mode: "native", url: "https://example.invalid/old.mp4" } })).toEqual({});
});
