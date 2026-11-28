import type { Context } from "hono";
import { audit } from "../db";
import type { AppEnv } from "../types";
import { log } from "./logger";

/** Real client IP as set by Cloudflare's edge (cannot be spoofed by the client). */
export const clientIp = (c: Context<AppEnv>) => c.req.header("cf-connecting-ip") ?? "unknown";

export const userAgent = (c: Context<AppEnv>) => c.req.header("user-agent") ?? "";

/** Writes an audit event in the background without delaying the response. */
export function auditLater(
  c: Context<AppEnv>,
  action: string,
  userId?: string | null,
  metadata?: Record<string, unknown>,
) {
  c.executionCtx.waitUntil(
    audit
      .write(c.env.DB, { userId, action, ip: clientIp(c), userAgent: userAgent(c), metadata })
      .catch((e: unknown) =>
        log("error", "audit write failed", { action, error: e instanceof Error ? e.message : String(e) }),
      ),
  );
}
