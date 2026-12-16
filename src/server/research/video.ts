import { constants } from "node:fs";
import { open, realpath } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { z } from "zod";
import type { Database } from "../db/connection";
import type { Environment } from "../../config/env";
import type { Identity } from "../auth/identity";
import { accessAttempt } from "../assessment/service";
import { AppError } from "../http/errors";
import { responseRoute } from "../http/route";

const videos = [
  { id: "pressure", title: "Pengantar tekanan", file: "Tekanan.MP4" },
  { id: "hydrostatic", title: "Tekanan hidrostatis", file: "Tekanan hidrostatis .MP4" },
  { id: "pascal", title: "Hukum Pascal", file: "Hukum Pascal.MP4" },
  { id: "archimedes", title: "Hukum Archimedes", file: "Hukum Archimedes.MP4" },
] as const;

export function byteRange(header: string | null, size: number) {
  if (!header) return { start: 0, end: size - 1, partial: false };
  const m = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!m || (!m[1] && !m[2])) return null;
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(size - 1, Number(m[2])) : size - 1;
  if (![start,end].every(Number.isSafeInteger) || start < 0 || start > end || start >= size) return null;
  return { start, end, partial: true };
}
async function videoFile(file: string) {
  const configured = process.env.VIDEO_STORAGE_DIR;
  if (!configured) throw new AppError("NOT_FOUND", 404);
  const root = await realpath(configured).catch(() => { throw new AppError("NOT_FOUND", 404); });
  const publicRoot = await realpath("public").catch(() => path.resolve("public"));
  if (root === publicRoot || root.startsWith(publicRoot + path.sep)) throw new AppError("NOT_FOUND", 404);
  const handle = await open(path.join(root, file), constants.O_RDONLY | constants.O_NOFOLLOW)
    .catch(() => { throw new AppError("NOT_FOUND", 404); });
  const stat = await handle.stat().catch(async () => { await handle.close(); throw new AppError("NOT_FOUND", 404); });
  if (!stat.isFile() || !stat.size) { await handle.close(); throw new AppError("NOT_FOUND", 404); }
  return { handle, size: stat.size };
}
export function enrichmentHttp(db: Database, env: Environment, identify: (headers: Headers) => Promise<Identity | null>) {
  return responseRoute(async request => {
    const url = new URL(request.url), id = url.searchParams.get("attempt");
    if (!z.uuid().safeParse(id).success) throw new AppError("INVALID_INPUT", 400);
    const attempt = await accessAttempt(db, env, await identify(request.headers), id!);
    if (attempt.phase !== "POST" || attempt.status === "OPEN" || !attempt.resultsRestricted)
      throw new AppError("FORBIDDEN", 403);
    const videoId = url.searchParams.get("video");
    if (!videoId) {
      const entries = await Promise.all(videos.map(async video => {
        try { const f = await videoFile(video.file); await f.handle.close(); return { id: video.id, title: video.title, available: true }; }
        catch { return { id: video.id, title: video.title, available: false }; }
      }));
      return Response.json({ data: entries });
    }
    const video = videos.find(v => v.id === videoId);
    if (!video) throw new AppError("NOT_FOUND", 404);
    const { handle, size } = await videoFile(video.file);
    const range = byteRange(request.headers.get("range"), size);
    if (!range) { await handle.close(); return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } }); }
    const headers: Record<string,string> = {
      "Content-Type": "video/mp4", "Accept-Ranges": "bytes", "X-Content-Type-Options": "nosniff",
      "Content-Length": String(range.end - range.start + 1),
    };
    if (range.partial) headers["Content-Range"] = `bytes ${range.start}-${range.end}/${size}`;
    if (request.method === "HEAD") { await handle.close(); return new Response(null, { status: range.partial ? 206 : 200, headers }); }
    const stream = handle.createReadStream({ start: range.start, end: range.end, autoClose: true });
    return new Response(Readable.toWeb(stream) as ReadableStream<Uint8Array>, { status: range.partial ? 206 : 200, headers });
  });
}
