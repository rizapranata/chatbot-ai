#!/usr/bin/env node
import { randomBytes, createHash } from "node:crypto";
import { readFile, writeFile, access } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2),
  action = args[0];
const envFile = path.join(root, ".env.researcher");
const compose = [
  "compose",
  "--project-name",
  "flubot-researcher-preview",
  "--env-file",
  envFile,
  "-f",
  path.join(root, "compose.yaml"),
];
function docker(args) {
  const r = spawnSync("docker", args, {
    cwd: root,
    stdio: "inherit",
    shell: false,
  });
  if (r.error || r.status !== 0) throw new Error("Docker command failed");
}
try {
  if (
    args.length !== 1 ||
    !["init", "check", "load", "start", "stop", "status"].includes(action)
  )
    throw new Error("Usage: node manage.mjs init|check|load|start|stop|status");
  const manifest = JSON.parse(
    await readFile(path.join(root, "manifest.json"), "utf8"),
  );
  if (manifest.stage !== "PREVIEW_ONLY")
    throw new Error("Unsupported release stage");
  if (action === "init") {
    await writeFile(
      envFile,
      `POSTGRES_PASSWORD=${randomBytes(32).toString("hex")}\nAUTH_SECRET=${randomBytes(32).toString("hex")}\nFLUBOT_PORT=3118\nFLUBOT_IMAGE=${manifest.image}\n`,
      { flag: "wx", mode: 0o600 },
    );
    console.log(
      "Created local credentials. Keep .env.researcher private; initialization never overwrites it.",
    );
  } else if (action === "load") {
    await access(path.join(root, "application-image.tar"));
    docker(["load", "--input", path.join(root, "application-image.tar")]);
    console.log(
      "Application image loaded. Database/Ollama images and model files are separate prerequisites.",
    );
  } else {
    await access(envFile);
    for (const [name, digest] of Object.entries(manifest.files)) {
      if (!["compose.yaml", "manage.mjs", "README.md"].includes(name))
        throw new Error("Unexpected release file");
      if (
        createHash("sha256")
          .update(await readFile(path.join(root, name)))
          .digest("hex") !== digest
      )
        throw new Error("Release file changed: " + name);
    }
    const resolved = spawnSync("docker", [...compose, "config", "--images"], {
      cwd: root,
      encoding: "utf8",
      shell: false,
    });
    if (
      resolved.status !== 0 ||
      !resolved.stdout.split(/\r?\n/).includes(manifest.image)
    )
      throw new Error("Configured application image differs from manifest");
    if (action === "check") {
      docker([...compose, "config", "--quiet"]);
      const r = spawnSync(
        "docker",
        ["image", "inspect", "--format", "{{.Id}}", manifest.image],
        { encoding: "utf8", shell: false },
      );
      if (r.status !== 0 || r.stdout.trim() !== manifest.imageId)
        throw new Error(
          "Application image differs from release manifest; load the matching image first",
        );
      console.log(
        "Preview configuration and image ID match. This is not RESEARCH readiness.",
      );
    } else if (action === "start") {
      const r = spawnSync(
        "docker",
        ["image", "inspect", "--format", "{{.Id}}", manifest.image],
        { encoding: "utf8", shell: false },
      );
      if (r.status !== 0 || r.stdout.trim() !== manifest.imageId)
        throw new Error("Image mismatch; run load then check");
      docker([...compose, "up", "--detach", "--no-build"]);
      console.log(
        "Local preview started. No research collection: DEVELOPMENT mode, loopback access only.",
      );
    } else if (action === "stop") docker([...compose, "stop"]);
    else docker([...compose, "ps"]);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : "Operation failed");
  process.exitCode = 1;
}
