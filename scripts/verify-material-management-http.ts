// Production HTTP checks on a fresh, isolated database only. No browser claims.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  parseEnvironment,
  requireDevelopmentDatabase,
} from "../src/config/env";
import { createDatabase } from "../src/server/db/connection";
import { syntheticPdf } from "../fixtures/development/pdf";
import { createServer } from "node:http";
import { once } from "node:events";

// execFileSync deliberately pauses the harness between requests. Do not reuse a
// keep-alive socket whose server idle timeout elapsed while this event loop slept.
const fetch: typeof globalThis.fetch = (input, init = {}) => {
  const headers = new Headers(init.headers);
  headers.set("Connection", "close");
  return globalThis.fetch(input, { ...init, headers });
};

async function main() {
  const env = parseEnvironment(process.env);
  requireDevelopmentDatabase(env);
  assert.match(new URL(env.DATABASE_URL).pathname, /^\/flubot_test_/);
  const db = createDatabase(env),
    base = "http://127.0.0.1:3112";
  const password = randomBytes(24).toString("base64url");
  const dir = await mkdtemp(join(tmpdir(), "flubot-material-http-"));
  process.env.MATERIAL_STORAGE_DIR = dir;
  const childEnv = {
    ...process.env,
    FLUBOT_VERIFY: "1",
    AUTH_BASE_URL: base,
    AUTH_SECRET: randomBytes(48).toString("base64url"),
  };
  // Synthetic protocol server exists only in this automated verification process.
  let offline = false,
    holdEmbedding = false;
  let embeddingStarted: () => void = () => {};
  const embedding = createServer(async (request, response) => {
    if (offline) {
      response.writeHead(503).end();
      return;
    }
    response.setHeader("Content-Type", "application/json");
    if (request.url === "/api/tags") {
      response.end(
        JSON.stringify({
          models: [{ name: "synthetic-http", digest: "a".repeat(64) }],
        }),
      );
      return;
    }
    if (holdEmbedding) {
      embeddingStarted();
      return;
    }
    let raw = "";
    for await (const chunk of request) raw += chunk;
    const body = JSON.parse(raw);
    response.end(
      JSON.stringify({
        model: body.model,
        embeddings: body.input.map(() => [1, 0, 0]),
      }),
    );
  });
  embedding.listen(0, "127.0.0.1");
  await once(embedding, "listening");
  const address = embedding.address();
  assert.ok(address && typeof address !== "string");
  process.env.OLLAMA_BASE_URL = `http://127.0.0.1:${address.port}`;
  Object.assign(childEnv, { OLLAMA_BASE_URL: process.env.OLLAMA_BASE_URL });
  // Each invocation starts a new OS worker process against the persistent queue.
  const startWorker = () =>
    spawn(
      process.execPath,
      ["--import", "tsx", "scripts/materials-worker.ts", "--once"],
      { env: childEnv, stdio: "ignore" },
    );
  const worker = async () => {
    const child = startWorker();
    const [code] = await once(child, "exit");
    assert.equal(code, 0);
  };
  let server: ReturnType<typeof spawn> | undefined;
  const cookies: Record<string, string> = {};
  try {
    assert.equal(
      (
        await db.pool.query(
          "SELECT tablename FROM pg_tables WHERE schemaname='public'",
        )
      ).rowCount,
      0,
      "Fresh database required",
    );
    for (const script of ["migrate", "fixtures"])
      execFileSync(
        process.execPath,
        ["--import", "tsx", `scripts/${script}.ts`],
        { env: childEnv, stdio: "pipe" },
      );
    for (const role of ["STUDENT", "TEACHER", "RESEARCHER"])
      execFileSync(
        process.execPath,
        ["--import", "tsx", "scripts/provision.ts"],
        {
          env: childEnv,
          input: JSON.stringify({
            username: `fixture-${role.toLowerCase()}`,
            role,
            password,
          }),
          stdio: "pipe",
        },
      );
    server = spawn(
      process.execPath,
      [
        "node_modules/next/dist/bin/next",
        "start",
        "--hostname",
        "127.0.0.1",
        "--port",
        "3112",
      ],
      { env: childEnv, stdio: "pipe" },
    );
    server.stdout?.resume();
    server.stderr?.resume();
    for (let i = 0; i < 60; i++) {
      try {
        if ((await fetch(base + "/api/health")).ok) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 500));
    }
    assert.equal(
      (await fetch(base + "/api/research/materials?resource=documents")).status,
      401,
    );
    const anonymous = await fetch(base + "/peneliti/materi");
    assert.match(await anonymous.text(), /login/);
    for (const role of ["STUDENT", "TEACHER", "RESEARCHER"]) {
      const login = await fetch(base + "/api/auth/sign-in/username", {
        method: "POST",
        headers: { Origin: base, "Content-Type": "application/json" },
        body: JSON.stringify({
          username: `fixture-${role.toLowerCase()}`,
          password,
        }),
      });
      assert.equal(login.status, 200);
      const cookie = login.headers
        .getSetCookie()
        .map((c) => c.split(";")[0])
        .join("; ");
      cookies[role] = cookie;
      const page = await fetch(base + "/peneliti/materi", {
          headers: { cookie },
        }),
        html = await page.text();
      const api = (resource: string, init: RequestInit = {}) =>
        fetch(base + `/api/research/materials?resource=${resource}`, {
          ...init,
          headers: { cookie, Origin: base, ...init.headers },
        });
      if (role !== "RESEARCHER") {
        assert.ok(!html.includes("Unggah &amp; mulai ekstraksi"));
        assert.match(html, role === "STUDENT" ? /siswa/ : /guru/);
        for (const [resource, method] of [
          ["documents", "GET"],
          ["pdf", "GET"],
          ["drafts", "PATCH"],
          ["jobs", "POST"],
          ["upload", "POST"],
        ])
          assert.equal((await api(resource, { method })).status, 403);
        continue;
      }
      assert.match(html, /Kelola Materi/);
      assert.match(html, /Berkas PDF/);
      const uploadKey = randomUUID();
      const response = await api("upload", {
        method: "POST",
        headers: {
          "Content-Type": "application/pdf",
          "Idempotency-Key": uploadKey,
          "X-Material-Metadata": JSON.stringify({
            code: "http-synthetic",
            version: 1,
            title: "HTTP synthetic PDF",
            purpose: "MATERIAL",
          }),
        },
        body: new Uint8Array(
          syntheticPdf([
            "Synthetic page one for software verification.",
            "Synthetic page two for software verification.",
          ]),
        ),
      });
      assert.equal(response.status, 202);
      const { draftId } = (await response.json()).data;
      await worker();
      const getDraft = async () =>
        (await (await api(`drafts&id=${draftId}`)).json()).data[0];
      assert.equal((await getDraft()).page_count, 2);
      const review = {
        expertEvidence: [],
        reviewedPages: [1],
        formulasChecked: false,
        extractionMatchesSource: false,
        noAssessmentKeys: false,
        approvedForStudentMaterial: false,
      };
      const saved = await api("drafts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: draftId, revision: 0, pageMap: [], review }),
      });
      assert.equal(saved.status, 200);
      assert.deepEqual((await getDraft()).review.reviewedPages, [1]);
      const pdf = await api(`pdf&id=${draftId}&draft=true`);
      assert.equal(pdf.status, 200);
      assert.equal(pdf.headers.get("cache-control"), "no-store");
      assert.equal(
        (
          await api("jobs", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "publish",
              commandId: randomUUID(),
              draftId,
              revision: 1,
            }),
          })
        ).status,
        409,
      );
      const json = (body: unknown, method = "POST"): RequestInit => ({
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      assert.equal(
        (
          await api(
            "drafts",
            json({ id: draftId, revision: 0, pageMap: [] }, "PATCH"),
          )
        ).status,
        409,
      );
      assert.equal(
        (
          await api("jobs", {
            ...json({}),
            headers: {
              Origin: "https://cross-origin.invalid",
              "Content-Type": "application/json",
            },
          })
        ).status,
        403,
      );
      const uploadAgain = () =>
        api("upload", {
          method: "POST",
          headers: {
            "Content-Type": "application/pdf",
            "Idempotency-Key": uploadKey,
            "X-Material-Metadata": JSON.stringify({
              code: "http-synthetic",
              version: 1,
              title: "HTTP synthetic PDF",
              purpose: "MATERIAL",
            }),
          },
          body: new Uint8Array(
            syntheticPdf([
              "Synthetic page one for software verification.",
              "Synthetic page two for software verification.",
            ]),
          ),
        });
      for (const replay of await Promise.all([uploadAgain(), uploadAgain()])) {
        assert.equal(replay.status, 202);
        assert.equal((await replay.json()).data.draftId, draftId);
      }
      const conflict = await api("upload", {
        method: "POST",
        headers: {
          "Content-Type": "application/pdf",
          "Idempotency-Key": randomUUID(),
          "X-Material-Metadata": JSON.stringify({
            code: "http-synthetic",
            version: 1,
            title: "Conflict",
            purpose: "MATERIAL",
          }),
        },
        body: new Uint8Array(syntheticPdf(["Different synthetic content."])),
      });
      assert.equal(conflict.status, 409);
      const fullReview = {
        expertEvidence: ["AUTOMATED SYNTHETIC APPROVAL ONLY"],
        reviewedPages: [1, 2],
        formulasChecked: true,
        extractionMatchesSource: true,
        noAssessmentKeys: true,
        approvedForStudentMaterial: true,
      };
      assert.equal(
        (
          await api(
            "drafts",
            json(
              {
                id: draftId,
                revision: 1,
                pageMap: [
                  { page: 1, concept: "HYDROSTATIC", stages: ["ANALYSIS"] },
                  { page: 2, concept: "PASCAL", stages: ["CONCLUSION"] },
                ],
                review: fullReview,
              },
              "PATCH",
            ),
          )
        ).status,
        200,
      );
      const enqueue = async (body: unknown) => {
        const r = await api("jobs", json(body));
        assert.equal(r.status, 202);
        return (await r.json()).data.jobId as string;
      };
      const getJob = async (id: string) =>
        (await (await api(`jobs&id=${id}`)).json()).data[0];
      const publish = {
        action: "publish",
        commandId: randomUUID(),
        draftId,
        revision: 2,
      };
      const ids = await Promise.all([enqueue(publish), enqueue(publish)]);
      assert.equal(ids[0], ids[1]);
      await worker();
      const documentId = (await getJob(ids[0])).result.documentId;
      assert.equal((await getDraft()).status, "PUBLISHED");
      const indexJob = await enqueue({
        action: "index",
        commandId: randomUUID(),
        documentIds: [documentId],
        model: "synthetic-http",
      });
      offline = true;
      assert.equal((await api("models")).status, 503);
      await worker();
      assert.equal((await getJob(indexJob)).error_code, "EMBEDDING_FAILED");
      offline = false;
      await enqueue({ action: "retry", jobId: indexJob });
      await worker();
      const indexId = (await getJob(indexJob)).result.indexId;
      // Kill an actual worker while its embedding request is in flight, then resume.
      const restartJob = await enqueue({
        action: "index",
        commandId: randomUUID(),
        documentIds: [documentId],
        model: "synthetic-http",
      });
      holdEmbedding = true;
      const started = new Promise<void>((resolve) => {
        embeddingStarted = resolve;
      });
      const interrupted = startWorker();
      try {
        await Promise.race([
          started,
          new Promise((_, reject) => {
            const timer = setTimeout(
              () => reject(new Error("Worker did not reach embedding")),
              15000,
            );
            timer.unref();
          }),
        ]);
      } finally {
        interrupted.kill("SIGKILL");
        await once(interrupted, "exit");
        holdEmbedding = false;
      }
      assert.equal((await getJob(restartJob)).status, "RUNNING");
      await worker();
      assert.equal((await getJob(restartJob)).status, "SUCCEEDED");

      const provisioned = JSON.parse(
        execFileSync(
          process.execPath,
          ["--import", "tsx", "scripts/provision.ts"],
          {
            env: childEnv,
            input: JSON.stringify({
              username: "http-synthetic-teacher",
              role: "TEACHER",
              password,
              fixture: false,
            }),
            stdio: "pipe",
          },
        ).toString(),
      );
      const classroom = JSON.parse(
        execFileSync(
          process.execPath,
          ["--import", "tsx", "scripts/development-configure.ts", "class"],
          {
            env: childEnv,
            input: JSON.stringify({
              runCode: "http-synthetic-nonfixture",
              classCode: "http-synthetic-class",
              teacherAccountId: provisioned.id,
              fixture: false,
            }),
            stdio: "pipe",
          },
        ).toString(),
      );
      const runId = classroom.runId;
      const listed = (await (await api("runs")).json()).data.find(
        (r: { id: string }) => r.id === runId,
      );
      assert.equal(listed.can_bind, true);
      assert.equal(listed.classes[0].id, classroom.classId);
      const bindJob = await enqueue({
        action: "bind",
        commandId: randomUUID(),
        indexId,
        runId,
      });
      await worker();
      assert.equal((await getJob(bindJob)).status, "SUCCEEDED");
      const search = async (concept: string, stage: string) => {
        const r = await fetch(base + "/api/materials/search", {
          ...json({ runId, query: "synthetic", concept, stage }),
          headers: { cookie, Origin: base, "Content-Type": "application/json" },
        });
        assert.equal(r.status, 200);
        return (await r.json()).data;
      };
      const first = await search("HYDROSTATIC", "ANALYSIS");
      assert.equal(first.hits[0].page, 1);
      assert.equal(first.hits[0].version, 1);
      assert.equal(first.indexId, indexId);
      assert.equal((await search("PASCAL", "CONCLUSION")).hits[0].page, 2);
      assert.equal(
        (await search("HYDROSTATIC", "CONCLUSION")).status,
        "NO_MATCH",
      );
      const nextUpload = await api("upload", {
        method: "POST",
        headers: {
          "Content-Type": "application/pdf",
          "Idempotency-Key": randomUUID(),
          "X-Material-Metadata": JSON.stringify({
            code: "http-synthetic",
            version: 2,
            title: "HTTP synthetic version two",
            purpose: "MATERIAL",
          }),
        },
        body: new Uint8Array(
          syntheticPdf([
            "Synthetic NEW VERSION content for automated software verification only.",
          ]),
        ),
      });
      assert.equal(nextUpload.status, 202);
      const nextDraft = (await nextUpload.json()).data.draftId;
      await worker();
      assert.equal(
        (
          await api(
            "drafts",
            json(
              {
                id: nextDraft,
                revision: 0,
                pageMap: [
                  { page: 1, concept: "HYDROSTATIC", stages: ["ANALYSIS"] },
                ],
                review: { ...fullReview, reviewedPages: [1] },
              },
              "PATCH",
            ),
          )
        ).status,
        200,
      );
      const nextPublish = await enqueue({
        action: "publish",
        commandId: randomUUID(),
        draftId: nextDraft,
        revision: 1,
      });
      await worker();
      const nextDocument = (await getJob(nextPublish)).result.documentId;
      const nextIndexJob = await enqueue({
        action: "index",
        commandId: randomUUID(),
        documentIds: [nextDocument],
        model: "synthetic-http",
      });
      await worker();
      const nextIndex = (await getJob(nextIndexJob)).result.indexId;
      assert.equal(
        (
          await api(
            "jobs",
            json({
              action: "bind",
              commandId: randomUUID(),
              indexId: nextIndex,
              runId,
            }),
          )
        ).status,
        409,
      );
      const pinned = await search("HYDROSTATIC", "ANALYSIS");
      assert.equal(pinned.indexId, indexId);
      assert.equal(pinned.hits[0].version, 1);
      assert.ok(!JSON.stringify(pinned).includes("NEW VERSION"));

      const failedIndex = await enqueue({
        action: "index",
        commandId: randomUUID(),
        documentIds: [documentId],
        model: "synthetic-http",
      });
      offline = true;
      await worker();
      assert.equal((await getJob(failedIndex)).status, "FAILED");
      offline = false;
      assert.equal((await search("HYDROSTATIC", "ANALYSIS")).indexId, indexId);
      for (const deniedCookie of ["", cookies.STUDENT, cookies.TEACHER])
        assert.equal(
          (
            await fetch(
              base + `/api/research/materials?resource=pdf&id=${documentId}`,
              { headers: { cookie: deniedCookie } },
            )
          ).status,
          deniedCookie ? 403 : 401,
        );
      assert.equal(
        (
          await db.pool.query(
            "SELECT fixture FROM material_documents WHERE id=$1",
            [documentId],
          )
        ).rows[0].fixture,
        false,
      );
    }
    console.log(
      "PASS: isolated production HTTP authentication/authorization, upload/replay/version conflict, partial review reload/revision conflict, publication, worker process restarts, unavailable embedding/retry, index/binding, page/concept/stage/version retrieval, active index preservation, private PDF denial and non-fixture invariant. Synthetic Ollama protocol only; no browser or model-quality claim.",
    );
  } finally {
    if (server) {
      server.kill("SIGTERM");
      await once(server, "exit");
    }
    embedding.closeAllConnections();
    await new Promise<void>((resolve) => embedding.close(() => resolve()));
    await db.pool.end();
    await rm(dir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
