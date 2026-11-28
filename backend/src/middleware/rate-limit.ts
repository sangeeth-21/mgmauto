import { createMiddleware } from "hono/factory";
import { tooManyRequests } from "../lib/errors";
import { clientIp } from "../lib/request";
import type { AppEnv } from "../types";

type LimiterName = "API_RATE_LIMITER" | "AUTH_RATE_LIMITER";

/**
 * Cloudflare Workers native rate limiting. Keyed by client IP (and the user id when
 * authenticated) so one abusive client cannot exhaust another's quota.
 * Limits are configured in wrangler.jsonc → "ratelimits".
 */
export const rateLimit = (limiter: LimiterName, scope: string) =>
  createMiddleware<AppEnv>(async (c, next) => {
    const user = c.get("user") as AppEnv["Variables"]["user"] | undefined;
    const key = `${scope}:${user?.id ?? clientIp(c)}`;
    const { success } = await c.env[limiter].limit({ key });
    if (!success) {
      c.header("Retry-After", "60");
      throw tooManyRequests();
    }
    await next();
  });
