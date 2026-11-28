import { Hono } from "hono";
import { z } from "zod";
import { ALLOWED_UPLOAD_TYPES, getConfig } from "../config";
import { files, toPublicFile } from "../db";
import { badRequest, notFound, payloadTooLarge, unsupportedMediaType } from "../lib/errors";
import { log } from "../lib/logger";
import { auditLater } from "../lib/request";
import { uuidParam, validate } from "../lib/validate";
import { requireAuth } from "../middleware/auth";
import { rateLimit } from "../middleware/rate-limit";
import type { AppEnv } from "../types";

/** Strip path separators, control chars and anything odd; keep a readable name. */
function sanitizeFileName(raw: string | undefined): string {
  let name = "file";
  if (raw) {
    try {
      name = decodeURIComponent(raw);
    } catch {
      name = raw;
    }
  }
  name = name
    .replace(/^.*[\\/]/, "")
    .replace(/[\u0000-\u001f\u007f"<>|:*?\\/]/g, "_")
    .replace(/^\.+/, "")
    .trim()
    .slice(0, 200);
  return name || "file";
}

/** RFC 6266 / 5987 Content-Disposition that is safe for any filename. */
const contentDisposition = (name: string) =>
  `attachment; filename="${name.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "")}"; filename*=UTF-8''${encodeURIComponent(name)}`;

const listQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().max(200).optional(),
});

const encodeCursor = (createdAt: number, id: string) => btoa(`${createdAt}:${id}`);
function decodeCursor(cursor: string) {
  try {
    const [ts, id] = atob(cursor).split(":");
    const createdAt = Number(ts);
    if (!id || !Number.isInteger(createdAt)) throw new Error();
    return { createdAt, id };
  } catch {
    throw badRequest("Invalid cursor");
  }
}

export const fileRoutes = new Hono<AppEnv>()
  .use("*", requireAuth(), rateLimit("API_RATE_LIMITER", "files"))

  /**
   * Upload: send the raw file as the request body.
   *   Content-Type:   one of ALLOWED_UPLOAD_TYPES
   *   Content-Length: required (enforced exactly while streaming)
   *   X-File-Name:    URI-encoded original filename
   * The body is streamed straight into R2 — never buffered in Worker memory.
   */
  .post("/", async (c) => {
    const { maxUploadBytes } = getConfig(c.env);
    const user = c.get("user");

    const contentType = (c.req.header("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
    if (!ALLOWED_UPLOAD_TYPES.has(contentType)) throw unsupportedMediaType(`File type not allowed: ${contentType || "none"}`);

    const length = Number(c.req.header("content-length"));
    if (!Number.isInteger(length) || length <= 0) throw badRequest("Content-Length header is required");
    if (length > maxUploadBytes) throw payloadTooLarge(`Maximum upload size is ${maxUploadBytes} bytes`);

    const body = c.req.raw.body;
    if (!body) throw badRequest("Empty body");

    const id = crypto.randomUUID();
    const fileName = sanitizeFileName(c.req.header("x-file-name"));
    // Object keys are server-generated: user input never controls the storage path.
    const r2Key = `users/${user.id}/${id}`;

    // FixedLengthStream makes the upload fail if the client sends more/fewer bytes than declared.
    const { readable, writable } = new FixedLengthStream(length);
    const pipe = body.pipeTo(writable);
    try {
      await Promise.all([
        c.env.BUCKET.put(r2Key, readable, {
          httpMetadata: { contentType, contentDisposition: contentDisposition(fileName) },
          customMetadata: { ownerId: user.id, fileId: id },
        }),
        pipe,
      ]);
    } catch (e) {
      log("warn", "upload stream failed", { requestId: c.get("requestId"), error: e instanceof Error ? e.message : String(e) });
      throw badRequest("Upload failed: body did not match Content-Length");
    }

    try {
      await files.insert(c.env.DB, { id, owner_id: user.id, r2_key: r2Key, file_name: fileName, content_type: contentType, size: length });
    } catch (e) {
      // Keep R2 and D1 consistent: remove the orphaned object if metadata insert fails.
      c.executionCtx.waitUntil(c.env.BUCKET.delete(r2Key));
      throw e;
    }

    auditLater(c, "file.upload", user.id, { fileId: id, size: length, contentType });
    const row = await files.findOwned(c.env.DB, id, user.id);
    return c.json({ file: row ? toPublicFile(row) : { id } }, 201);
  })

  .get("/", validate("query", listQuery), async (c) => {
    const { limit, cursor } = c.req.valid("query");
    const { results } = await files.listOwned(c.env.DB, c.get("user").id, limit + 1, cursor ? decodeCursor(cursor) : undefined);
    const page = results.slice(0, limit);
    const last = page.at(-1);
    return c.json({
      files: page.map(toPublicFile),
      nextCursor: results.length > limit && last ? encodeCursor(last.created_at, last.id) : null,
    });
  })

  .get("/:id", validate("param", uuidParam), async (c) => {
    const row = await files.findOwned(c.env.DB, c.req.valid("param").id, c.get("user").id);
    if (!row) throw notFound("File not found");
    return c.json({ file: toPublicFile(row) });
  })

  /** Streams the object from R2. Supports Range and conditional (ETag) requests. */
  .get("/:id/download", validate("param", uuidParam), async (c) => {
    const row = await files.findOwned(c.env.DB, c.req.valid("param").id, c.get("user").id);
    if (!row) throw notFound("File not found");

    const obj = await c.env.BUCKET.get(row.r2_key, { onlyIf: c.req.raw.headers, range: c.req.raw.headers });
    if (!obj) throw notFound("File content missing");

    const headers = new Headers();
    obj.writeHttpMetadata(headers);
    headers.set("ETag", obj.httpEtag);
    headers.set("Content-Type", row.content_type);
    headers.set("Content-Disposition", contentDisposition(row.file_name));
    headers.set("Cache-Control", "private, no-store");
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Content-Security-Policy", "default-src 'none'; sandbox");
    headers.set("Accept-Ranges", "bytes");

    if (!("body" in obj)) return new Response(null, { status: 304, headers });

    const range = obj.range as { offset?: number; length?: number } | undefined;
    if (range && c.req.header("range")) {
      const offset = range.offset ?? 0;
      const len = range.length ?? obj.size - offset;
      headers.set("Content-Range", `bytes ${offset}-${offset + len - 1}/${obj.size}`);
      headers.set("Content-Length", String(len));
      return new Response(obj.body, { status: 206, headers });
    }
    headers.set("Content-Length", String(obj.size));
    return new Response(obj.body, { status: 200, headers });
  })

  .delete("/:id", validate("param", uuidParam), async (c) => {
    const user = c.get("user");
    const row = await files.findOwned(c.env.DB, c.req.valid("param").id, user.id);
    if (!row) throw notFound("File not found");
    await c.env.BUCKET.delete(row.r2_key);
    await files.delete(c.env.DB, row.id, user.id);
    auditLater(c, "file.delete", user.id, { fileId: row.id });
    return c.body(null, 204);
  });
