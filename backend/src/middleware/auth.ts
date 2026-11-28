import { createMiddleware } from "hono/factory";
import { forbidden, unauthorized } from "../lib/errors";
import { verifyAccessToken } from "../lib/jwt";
import type { AppEnv, Role } from "../types";

export const denylistKey = (jti: string) => `jti:${jti}`;

/** Requires a valid `Authorization: Bearer <access token>` that has not been revoked. */
export const requireAuth = () =>
  createMiddleware<AppEnv>(async (c, next) => {
    const header = c.req.header("authorization") ?? "";
    const match = /^Bearer\s+([A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+)$/.exec(header);
    if (!match?.[1]) throw unauthorized("Missing or malformed bearer token");

    let user;
    try {
      user = await verifyAccessToken(c.env, match[1]);
    } catch {
      throw unauthorized("Invalid or expired token");
    }

    // Tokens revoked at logout are kept in KV until they would have expired anyway.
    if (await c.env.TOKEN_DENYLIST.get(denylistKey(user.jti))) {
      throw unauthorized("Token has been revoked");
    }

    c.set("user", user);
    await next();
  });

/** Role-based access control. Use after requireAuth(). */
export const requireRole = (...roles: Role[]) =>
  createMiddleware<AppEnv>(async (c, next) => {
    if (!roles.includes(c.get("user").role)) throw forbidden();
    await next();
  });
