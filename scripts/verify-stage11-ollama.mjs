// Raw Ollama baseline only: no application/RAG or scientific-quality claim.
// Use the isolated read-only-model test service, never a public endpoint.
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
const base = process.env.STAGE11_OLLAMA_URL ?? "http://127.0.0.1:11488";
assert.equal(base, "http://127.0.0.1:11488");
const model = "qwen3:0.6b",
  samples = [],
  start = performance.now();
const metadata = await fetch(base + "/api/tags").then((r) => r.json());
const ps = await fetch(base + "/api/ps").then((r) => r.json());
for (let i = 0; i < 35; i++) {
  const t = performance.now();
  try {
    const r = await fetch(base + "/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      signal: AbortSignal.timeout(30000),
      body: JSON.stringify({
        model,
        stream: false,
        think: false,
        messages: [
          {
            role: "user",
            content: `Uji sintetis ${i + 1}. Dalam satu kalimat bahasa Indonesia, minta siswa menjelaskan bukti pengamatannya. Jangan menilai jawaban.`,
          },
        ],
        options: { num_predict: 64, temperature: 0 },
      }),
    });
    const b = await r.json();
    samples.push({
      run: i,
      ms: performance.now() - t,
      status: r.status,
      timeout: false,
      tokens: b.eval_count ?? 0,
      doneReason: b.done_reason ?? null,
      evalDurationNs: b.eval_duration ?? null,
      loadDurationNs: b.load_duration ?? null,
      tokensPerSecond: b.eval_duration
        ? b.eval_count / (b.eval_duration / 1e9)
        : null,
    });
  } catch (e) {
    samples.push({
      run: i,
      ms: performance.now() - t,
      status: 0,
      timeout: e instanceof Error && e.name === "TimeoutError",
      tokens: 0,
    });
  }
  console.log(JSON.stringify(samples.at(-1)));
  // Do not spend another class-length interval repeating an unavailable service.
  if (
    samples.slice(-3).length === 3 &&
    samples.slice(-3).every((s) => s.status !== 200)
  )
    break;
}
const seconds = (performance.now() - start) / 1000;
const ok = samples.filter((s) => s.status === 200);
const percentile = (values, q) =>
  values.sort((a, b) => a - b)[Math.ceil(values.length * q) - 1] ?? null;
const result = {
  model,
  metadata,
  residentModelsBefore: ps,
  synthetic: true,
  applicationPipeline: false,
  warmBaseline: true,
  concurrency: 1,
  clientQueue: 0,
  offered: 35,
  completedRequests: samples.length,
  successful: ok.length,
  errors: samples.filter((s) => s.status !== 200 && !s.timeout).length,
  timeouts: samples.filter((s) => s.timeout).length,
  seconds,
  successP50Ms: percentile(
    ok.map((s) => s.ms),
    0.5,
  ),
  successP95Ms: percentile(
    ok.map((s) => s.ms),
    0.95,
  ),
  successesPerSecond: ok.length / seconds,
  generatedTokensPerWallSecond: ok.reduce((n, s) => n + s.tokens, 0) / seconds,
  evalTokensPerSecondP50: percentile(
    ok.map((s) => s.tokensPerSecond).filter((x) => x !== null),
    0.5,
  ),
  lengthCapped: ok.filter((s) => s.doneReason === "length").length,
  samples,
};
await writeFile(
  "/tmp/flubot-stage11/ollama-warm35.json",
  JSON.stringify(result, null, 2),
);
assert.equal(
  ok.length,
  35,
  "Raw Ollama baseline has failures; inspect metrics",
);
