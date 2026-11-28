import { Hono } from "hono";
import type { AppEnv } from "../types";

export const healthRoutes = new Hono<AppEnv>()
  /** Liveness — no dependencies. */
  .get("/", (c) => c.json({ status: "ok" }))

  /** Readiness — checks D1, R2 and KV bindings respond. Reveals no internal details. */
  .get("/ready", async (c) => {
    const checks = await Promise.allSettled([
      c.env.DB.prepare("SELECT 1").first(),
      c.env.BUCKET.head("__healthcheck__"),
      c.env.TOKEN_DENYLIST.get("__healthcheck__"),
    ]);
    const [db, r2, kv] = checks.map((r) => (r.status === "fulfilled" ? "ok" : "error"));
    const ok = checks.every((r) => r.status === "fulfilled");
    return c.json({ status: ok ? "ok" : "degraded", db, r2, kv }, ok ? 200 : 503);
  });
