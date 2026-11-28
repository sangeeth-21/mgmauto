import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { HTTPException } from "hono/http-exception";
import { requestId } from "hono/request-id";
import { getConfig } from "./config";
import { passwordResets, refreshTokens } from "./db";
import { AppError } from "./lib/errors";
import { log } from "./lib/logger";
import { corsPolicy, csrfPolicy, requireJson, securityHeaders } from "./middleware/security";
import { adminRoutes } from "./routes/admin";
import { authRoutes } from "./routes/auth";
import { fileRoutes } from "./routes/files";
import { healthRoutes } from "./routes/health";
import type { AppEnv } from "./types";

const JSON_BODY_LIMIT = 64 * 1024; // 64 KB for JSON endpoints; uploads have their own limit.
const tooLarge = { error: { code: "PAYLOAD_TOO_LARGE", message: "Request body too large" } };

const app = new Hono<AppEnv>();

// ---------- global middleware (order matters) ----------
app.use("*", requestId());
app.use("*", async (c, next) => {
  const start = Date.now();
  await next();
  log("info", "request", {
    requestId: c.get("requestId"),
    method: c.req.method,
    path: c.req.path,
    status: c.res.status,
    durationMs: Date.now() - start,
    colo: (c.req.raw.cf as { colo?: string } | undefined)?.colo,
  });
});
app.use("*", securityHeaders());
app.use("*", corsPolicy());

// ---------- routes ----------
app.route("/health", healthRoutes);

const api = new Hono<AppEnv>();
// CSRF origin check only where cookies authenticate (refresh/logout). Bearer-token routes are not CSRF-able.
api.use("/auth/*", csrfPolicy(), requireJson(), bodyLimit({ maxSize: JSON_BODY_LIMIT, onError: (c) => c.json(tooLarge, 413) }));
api.route("/auth", authRoutes);
api.route("/files", fileRoutes);
api.route("/admin", adminRoutes);

app.route("/api/v1", api);

app.notFound((c) => c.json({ error: { code: "NOT_FOUND", message: "Route not found" } }, 404));

/** Single error boundary: known errors get their status; everything else is a generic 500. */
app.onError((err, c) => {
  const reqId = c.get("requestId");
  if (err instanceof AppError) {
    return c.json({ error: { code: err.code, message: err.message, details: err.details, requestId: reqId } }, err.status);
  }
  if (err instanceof HTTPException) {
    return c.json({ error: { code: "HTTP_ERROR", message: err.message, requestId: reqId } }, err.status);
  }
  log("error", "unhandled error", {
    requestId: reqId,
    path: c.req.path,
    error: err instanceof Error ? err.message : String(err),
    stack: err instanceof Error ? err.stack : undefined,
  });
  let isProduction = true;
  try {
    isProduction = getConfig(c.env).isProduction;
  } catch {
    /* config itself is broken — stay conservative */
  }
  return c.json(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: isProduction ? "Internal server error" : String(err instanceof Error ? err.message : err),
        requestId: reqId,
      },
    },
    500,
  );
});

export type AppType = typeof app;

export default {
  fetch: app.fetch,

  /** Cron (see wrangler.jsonc "triggers"): purge expired refresh tokens. */
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(
      Promise.all([refreshTokens.deleteExpired(env.DB), passwordResets.deleteOld(env.DB)])
        .then(([r, p]) => log("info", "purged expired tokens", { refresh: r.meta.changes, resets: p.meta.changes }))
        .catch((e: unknown) => log("error", "purge failed", { error: e instanceof Error ? e.message : String(e) })),
    );
  },
} satisfies ExportedHandler<Env>;
