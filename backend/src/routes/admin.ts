import { Hono } from "hono";
import { audit, users } from "../db";
import { paginationQuery, validate } from "../lib/validate";
import { requireAuth, requireRole } from "../middleware/auth";
import { rateLimit } from "../middleware/rate-limit";
import type { AppEnv } from "../types";

export const adminRoutes = new Hono<AppEnv>()
  .use("*", requireAuth(), requireRole("admin"), rateLimit("API_RATE_LIMITER", "admin"))

  .get("/users", validate("query", paginationQuery), async (c) => {
    const { limit, offset } = c.req.valid("query");
    const { results } = await users.list(c.env.DB, limit, offset);
    return c.json({ users: results, limit, offset });
  })

  .get("/audit", validate("query", paginationQuery), async (c) => {
    const { limit, offset } = c.req.valid("query");
    const { results } = await audit.list(c.env.DB, limit, offset);
    return c.json({ events: results, limit, offset });
  });
