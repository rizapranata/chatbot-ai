// SYNTHETIC SOFTWARE VERIFICATION ONLY. Never activates a research run.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import {
  parseEnvironment,
  requireDevelopmentDatabase,
} from "../src/config/env";
import { createDatabase } from "../src/server/db/connection";
import { provisionAccount } from "../src/server/auth/provision";

async function main() {
  const env = parseEnvironment(process.env);
  requireDevelopmentDatabase(env);
  assert.match(
    new URL(env.DATABASE_URL).pathname,
    /^\/flubot_test_10b6_stage_eleven[a-z_]*$/,
  );
  const origin = process.env.AUTH_BASE_URL!;
  assert.match(origin, /^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
  const password = process.env.HANDOFF_TEST_PASSWORD!;
  assert.ok(password?.length >= 12);
  const dir = process.env.HANDOFF_ARTIFACT_DIR!;
  assert.ok(dir?.startsWith("/tmp/flubot-10b6-"));
  const db = createDatabase(env);
  try {
    const setup = JSON.parse(await readFile(`${dir}/setup.json`, "utf8"));
    assert.equal(setup.synthetic, true);
    assert.equal(
      setup.actualOllama,
      false,
      "Web/DB benchmark requires declared stub provider",
    );
    const run = setup.runs.find((r: { kind: string }) => r.kind === "learning");
    const states = await db.pool.query("SELECT status FROM research_runs");
    assert.ok(states.rows.every((r) => r.status === "DRAFT"));
    if (process.argv.includes("--provision")) {
      for (let i = 0; i < 35; i++)
        await provisionAccount(
          db,
          env,
          { AUTH_BASE_URL: origin, AUTH_SECRET: process.env.AUTH_SECRET! },
          {
            username: `stage11-load-${i}`,
            password,
            role: "STUDENT",
            fixture: false,
            classId: run.classId,
            group: "EXPERIMENTAL",
          },
        );
      console.log(JSON.stringify({ synthetic: true, provisioned: 35 }));
      return;
    }
    const samples: {
      operation: string;
      ms: number;
      status: number;
      expected: boolean;
      timeout: boolean;
    }[] = [];
    const users: { user: number; completed: boolean; error?: string }[] = [];
    const queue: {
      queued: number;
      running: number;
      dbActive: number;
      dbWaiting: number;
    }[] = [];
    let sampling = true;
    const monitor = (async () => {
      while (sampling) {
        const r = await db.pool.query(`SELECT
        (SELECT count(*)::int FROM dialogue_turns WHERE status='QUEUED') queued,
        (SELECT count(*)::int FROM dialogue_turns WHERE status='RUNNING') running,
        (SELECT count(*)::int FROM pg_stat_activity WHERE datname=current_database() AND state='active') AS "dbActive",
        (SELECT count(*)::int FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock') AS "dbWaiting"`);
        queue.push(r.rows[0]);
        await new Promise((r) => setTimeout(r, 500));
      }
    })();
    const started = Date.now();
    const resume: unknown[] = [];
    await Promise.all(
      Array.from({ length: 35 }, async (_, i) => {
        let cookie = "";
        // Deterministic stagger and think times; no tight-loop traffic generator.
        const think = (ms: number) =>
          new Promise((r) => setTimeout(r, ms + ((i * 137) % 1200)));
        async function request(
          operation: string,
          path: string,
          method = "GET",
          body?: unknown,
          expected = [200],
        ) {
          const start = performance.now();
          let status = 0;
          try {
            const response = await fetch(origin + path, {
              method,
              headers: {
                origin,
                cookie,
                "content-type": "application/json",
              },
              body: body === undefined ? undefined : JSON.stringify(body),
              signal: AbortSignal.timeout(30000),
            });
            status = response.status;
            const set = response.headers.getSetCookie();
            if (set.length) cookie = set.map((c) => c.split(";")[0]).join("; ");
            const data = await response.json();
            samples.push({
              operation,
              ms: performance.now() - start,
              status,
              expected: expected.includes(status),
              timeout: false,
            });
            if (!expected.includes(status))
              throw new Error(
                `${operation}: HTTP ${status} ${data.error?.code ?? ""}`,
              );
            return data.data;
          } catch (e) {
            if (!status)
              samples.push({
                operation,
                ms: performance.now() - start,
                status: 0,
                expected: false,
                timeout: e instanceof Error && /timeout/i.test(e.name),
              });
            throw e;
          }
        }
        try {
          await new Promise((r) => setTimeout(r, i * 900));
          await request("login", "/api/auth/sign-in/username", "POST", {
            username: `stage11-load-${i}`,
            password,
          });
          await request("dashboard", "/api/dashboard");
          const entries = await request("assessment-list", "/api/assessments");
          const entry = entries.find(
            (e: { phase: string }) => e.phase === "PRE",
          );
          let a = await request(
            "assessment-start",
            "/api/assessments",
            "POST",
            { enrollmentId: entry.enrollmentId, phase: "PRE" },
          );
          for (let n = 0; n < a.items.length; n++) {
            await think(2000);
            a = await request(
              "autosave-partial",
              `/api/assessments?id=${a.id}`,
              "PATCH",
              {
                action: "save",
                revision: a.revision,
                itemId: a.items[n].id,
                response: { answer: "a", reason: null, confident: null },
              },
            );
            await think(1000);
            a = await request(
              "autosave-complete",
              `/api/assessments?id=${a.id}`,
              "PATCH",
              {
                action: "save",
                revision: a.revision,
                itemId: a.items[n].id,
                response: { answer: "a", reason: "r", confident: true },
              },
            );
            if (n < a.items.length - 1)
              a = await request(
                "navigate",
                `/api/assessments?id=${a.id}`,
                "PATCH",
                { action: "navigate", revision: a.revision, index: n + 1 },
              );
          }
          a = await request("submit", `/api/assessments?id=${a.id}`, "PATCH", {
            action: "submit",
            revision: a.revision,
          });
          assert.equal(a.status, "SUBMITTED");
          await think(3000);
          let l = await request("learning-start", "/api/learning", "POST", {
            enrollmentId: entry.enrollmentId,
          });
          l = await request(
            "learning-save",
            `/api/learning?id=${l.id}`,
            "PATCH",
            {
              action: "save",
              revision: l.revision,
              questionId: l.questionId,
              commandId: randomUUID(),
              evidence: { reflection: "SYNTHETIC load-test reflection" },
            },
          );
          const t = await request(
            "chat-enqueue-stub",
            "/api/dialogue",
            "POST",
            {
              sessionId: l.id,
              commandId: randomUUID(),
              revision: l.revision,
              message: "SYNTHETIC: bukti mana yang perlu diperiksa?",
            },
            [200, 429],
          );
          if (t) {
            let terminal = false;
            for (let poll = 0; poll < 45; poll++) {
              await think(1000);
              const turns = await request(
                "chat-poll-stub",
                `/api/dialogue?sessionId=${l.id}`,
              );
              const turn = turns.find((v: { id: string }) => v.id === t.id);
              if (turn && !["QUEUED", "RUNNING"].includes(turn.status)) {
                terminal = true;
                break;
              }
            }
            assert.ok(
              terminal,
              "Chat did not reach terminal state within poll budget",
            );
          }
          l = await request("learning-resume", `/api/learning?id=${l.id}`);
          await request(
            "media-gate-unavailable",
            `/api/learning?id=${l.id}`,
            "PATCH",
            {
              action: "media",
              revision: l.revision,
              questionId: l.questionId,
              commandId: randomUUID(),
              media: { kind: "link-opened" },
            },
            [409],
          );
          resume.push({
            cookie,
            learningId: l.id,
            learning: l,
            attemptId: a.id,
            attempt: a,
          });
          users.push({ user: i, completed: true });
        } catch (e) {
          users.push({
            user: i,
            completed: false,
            error: e instanceof Error ? e.message : "Unknown failure",
          });
        }
      }),
    );
    sampling = false;
    await monitor;
    const quantile = (a: number[], q: number) =>
      a.sort((x, y) => x - y)[Math.max(0, Math.ceil(a.length * q) - 1)] ?? null;
    const operations = Object.fromEntries(
      [...new Set(samples.map((s) => s.operation))].map((operation) => {
        const a = samples.filter((s) => s.operation === operation);
        return [
          operation,
          {
            n: a.length,
            p50Ms: quantile(
              a.map((s) => s.ms),
              0.5,
            ),
            p95Ms: quantile(
              a.map((s) => s.ms),
              0.95,
            ),
            unexpected: a.filter((s) => !s.expected).length,
            httpErrors: a.filter((s) => s.status >= 400).length,
            timeouts: a.filter((s) => s.timeout).length,
          },
        ];
      }),
    );
    const turns = await db.pool.query(
      "SELECT status,mode,audit->>'queueMs' AS queue_ms,audit->>'latencyMs' AS latency_ms FROM dialogue_turns",
    );
    const result = {
      synthetic: true,
      actualOllama: false,
      requestedUsers: 35,
      elapsedSeconds: (Date.now() - started) / 1000,
      limitations: [
        "Short ramped functional load, not 90-minute soak",
        "Synthetic model protocol, no inference",
        "Media gate only; no video streaming or playback",
      ],
      operations,
      users,
      queue,
      turns: turns.rows,
      samples,
    };
    await writeFile(
      `${dir}/load-results.json`,
      JSON.stringify(result, null, 2),
    );
    await writeFile(`${dir}/resume-private.json`, JSON.stringify(resume), {
      mode: 0o600,
    });
    console.log(
      JSON.stringify({
        completed: users.filter((u) => u.completed).length,
        failed: users.filter((u) => !u.completed),
        operations,
      }),
    );
    assert.equal(users.filter((u) => u.completed).length, 35);
  } finally {
    await db.pool.end();
  }
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : "Verification failed");
  process.exitCode = 1;
});
