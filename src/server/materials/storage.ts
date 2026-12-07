import { mkdir, realpath, readFile, writeFile, lstat } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";

export async function storageRoot() {
  const root = path.resolve(
    process.env.MATERIAL_STORAGE_DIR ?? "private-materials",
  );
  await mkdir(root, { recursive: true, mode: 0o700 });
  const resolved = await realpath(root),
    pub = path.resolve("public");
  let actualPub = pub;
  try {
    actualPub = await realpath(pub);
  } catch {}
  if (
    [pub, actualPub].some(
      (p) => resolved === p || resolved.startsWith(p + path.sep),
    )
  )
    throw new Error("Private storage required");
  return resolved;
}

export async function privateFile(name: string) {
  if (!/^[a-f0-9]{64}\.pdf$/.test(name)) throw new Error("Invalid storage key");
  const file = path.join(await storageRoot(), name);
  try {
    if ((await lstat(file)).isSymbolicLink())
      throw new Error("Symlink forbidden");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
  }
  return file;
}

export async function storePdf(source: string) {
  const info = await lstat(source);
  if (!info.isFile() || info.size > 100 * 1024 * 1024 || info.size < 5)
    throw new Error("Invalid PDF size");
  const bytes = await readFile(source);
  if (bytes.subarray(0, 5).toString() !== "%PDF-")
    throw new Error("PDF required");
  const checksum = createHash("sha256").update(bytes).digest("hex"),
    dest = await privateFile(`${checksum}.pdf`);
  try {
    await writeFile(dest, bytes, { flag: "wx", mode: 0o600 });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
    if (
      createHash("sha256")
        .update(await readFile(dest))
        .digest("hex") !== checksum
    )
      throw new Error("Storage checksum mismatch");
  }
  return { checksum, bytes };
}

export function escapeHtml(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
