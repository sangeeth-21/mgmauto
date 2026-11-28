import { Hono, type Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import { getConfig } from "../config";
import { passwordResets, refreshTokens, toPublicUser, users, type UserRow } from "../db";
import { DUMMY_PASSWORD_HASH, hashPassword, randomToken, sha256Hex, verifyPassword } from "../lib/crypto";
import { badRequest, conflict, unauthorized } from "../lib/errors";
import { log } from "../lib/logger";
import { signAccessToken } from "../lib/jwt";
import { auditLater, clientIp, userAgent } from "../lib/request";
import { assertTurnstile } from "../lib/turnstile";
import { emailSchema, passwordSchema, validate } from "../lib/validate";
import { denylistKey, requireAuth } from "../middleware/auth";
import { rateLimit } from "../middleware/rate-limit";
import type { AppEnv } from "../types";

const REFRESH_COOKIE = "refresh_token";
const COOKIE_PATH = "/api/v1/auth";
const MAX_FAILED_LOGINS = 5;
const LOCKOUT_SECONDS = 15 * 60;
/** Server-side lifetime of a "don't remember me" session (its cookie also ends with the browser). */
const SHORT_SESSION_SECONDS = 24 * 60 * 60;
const RESET_TOKEN_TTL_SECONDS = 30 * 60;

/**
 * `web`    → refresh token is set as an HttpOnly, Secure, SameSite=Strict cookie (never visible to JS).
 * `mobile` → refresh token is returned in the body for storage in the OS keychain/keystore.
 */
const clientSchema = z.enum(["web", "mobile"]).default("web");

const registerSchema = z.object({
  email: emailSchema,
  name: z.string().trim().min(1).max(100),
  password: passwordSchema,
  client: clientSchema,
  turnstileToken: z.string().max(2048).optional(),
});

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
  remember: z.boolean().default(true),
  client: clientSchema,
  turnstileToken: z.string().max(2048).optional(),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(20).max(200).optional(),
  client: clientSchema,
});

const logoutSchema = z.object({ refreshToken: z.string().min(20).max(200).optional() });

const forgotSchema = z.object({ email: emailSchema });

const resetSchema = z.object({
  token: z.string().min(20).max(200),
  password: passwordSchema,
});

type Client = z.infer<typeof clientSchema>;

async function issueSession(
  c: Context<AppEnv>,
  user: UserRow,
  client: Client,
  opts: { familyId?: string; tokenId?: string; persistent?: boolean } = {},
) {
  const { familyId = crypto.randomUUID(), tokenId = crypto.randomUUID(), persistent = true } = opts;
  const cfg = getConfig(c.env);
  const access = await signAccessToken(c.env, user, cfg.accessTokenTtl);

  const refreshToken = randomToken(32);
  const lifetime = persistent ? cfg.refreshTokenTtl : SHORT_SESSION_SECONDS;
  const refreshExpiresAt = Math.floor(Date.now() / 1000) + lifetime;
  await refreshTokens
    .insert(c.env.DB, {
      id: tokenId,
      userId: user.id,
      familyId,
      tokenHash: await sha256Hex(refreshToken),
      expiresAt: refreshExpiresAt,
      persistent,
      userAgent: userAgent(c),
      ip: clientIp(c),
    })
    .run();

  if (client === "web") {
    setCookie(c, REFRESH_COOKIE, refreshToken, {
      httpOnly: true,
      secure: true,
      sameSite: "Strict",
      path: COOKIE_PATH,
      // No maxAge for "don't remember me": a session cookie, cleared when the browser closes.
      ...(persistent ? { maxAge: lifetime } : {}),
    });
  }

  return {
    user: toPublicUser(user),
    accessToken: access.token,
    accessTokenExpiresAt: access.expiresAt,
    tokenType: "Bearer" as const,
    ...(client === "mobile" ? { refreshToken, refreshTokenExpiresAt: refreshExpiresAt } : {}),
  };
}

async function revokeAccessToken(env: Env, jti: string, exp: number) {
  // KV's minimum TTL is 60s; entries disappear once the JWT would have expired anyway.
  const ttl = Math.max(60, exp - Math.floor(Date.now() / 1000));
  await env.TOKEN_DENYLIST.put(denylistKey(jti), "1", { expirationTtl: ttl });
}

export const authRoutes = new Hono<AppEnv>()
  // Strict per-IP limit on credential endpoints (credential stuffing / brute force).
  .use("/register", rateLimit("AUTH_RATE_LIMITER", "auth"))
  .use("/login", rateLimit("AUTH_RATE_LIMITER", "auth"))
  // Refresh needs a 256-bit token (not guessable), and runs on every page load, so it uses the general limit.
  .use("/refresh", rateLimit("API_RATE_LIMITER", "auth-refresh"))
  .use("/logout", rateLimit("API_RATE_LIMITER", "auth-session"))
  .use("/logout-all", rateLimit("API_RATE_LIMITER", "auth-session"))
  .use("/me", rateLimit("API_RATE_LIMITER", "auth-session"))
  .use("/forgot-password", rateLimit("AUTH_RATE_LIMITER", "auth-reset"))
  .use("/reset-password", rateLimit("AUTH_RATE_LIMITER", "auth-reset"))

  .post("/register", validate("json", registerSchema), async (c) => {
    const input = c.req.valid("json");
    await assertTurnstile(c.env, getConfig(c.env).turnstileEnabled, input.turnstileToken, clientIp(c));

    const id = crypto.randomUUID();
    const created = await users.create(c.env.DB, {
      id,
      email: input.email,
      name: input.name,
      passwordHash: await hashPassword(input.password),
    });
    if (!created) throw conflict("An account with this email already exists");

    const user = await users.findById(c.env.DB, id);
    if (!user) throw new Error("User vanished after insert");
    auditLater(c, "auth.register", id);
    return c.json(await issueSession(c, user, input.client), 201);
  })

  .post("/login", validate("json", loginSchema), async (c) => {
    const input = c.req.valid("json");
    await assertTurnstile(c.env, getConfig(c.env).turnstileEnabled, input.turnstileToken, clientIp(c));

    const generic = unauthorized("Invalid email or password");
    const user = await users.findByEmail(c.env.DB, input.email);

    if (!user) {
      // Burn the same CPU as a real check so response time doesn't reveal which emails exist.
      await verifyPassword(input.password, DUMMY_PASSWORD_HASH);
      auditLater(c, "auth.login.unknown_email", null);
      throw generic;
    }

    const now = Math.floor(Date.now() / 1000);
    if (user.locked_until && user.locked_until > now) {
      auditLater(c, "auth.login.locked", user.id);
      throw generic;
    }

    if (!(await verifyPassword(input.password, user.password_hash))) {
      await users.recordFailedLogin(c.env.DB, user.id, MAX_FAILED_LOGINS, LOCKOUT_SECONDS);
      auditLater(c, "auth.login.failed", user.id);
      throw generic;
    }

    if (user.failed_logins > 0 || user.locked_until) await users.resetFailedLogins(c.env.DB, user.id);
    auditLater(c, "auth.login.success", user.id, { remember: input.remember });
    return c.json(await issueSession(c, user, input.client, { persistent: input.remember }));
  })

  /** Refresh-token rotation with reuse detection. */
  .post("/refresh", validate("json", refreshSchema), async (c) => {
    const input = c.req.valid("json");
    const presented = input.refreshToken ?? getCookie(c, REFRESH_COOKIE);
    if (!presented) throw unauthorized("Missing refresh token");

    const row = await refreshTokens.findByHash(c.env.DB, await sha256Hex(presented));
    if (!row) throw unauthorized("Invalid refresh token");

    if (row.revoked_at) {
      // A rotated token was used again → it was likely stolen. Kill the whole session family.
      await refreshTokens.revokeFamily(c.env.DB, row.family_id);
      auditLater(c, "auth.refresh.reuse_detected", row.user_id, { family: row.family_id });
      throw unauthorized("Refresh token reuse detected; please sign in again");
    }
    if (row.expires_at < Math.floor(Date.now() / 1000)) throw unauthorized("Refresh token expired");

    const user = await users.findById(c.env.DB, row.user_id);
    if (!user) throw unauthorized("Invalid refresh token");

    // Claim the old token atomically first; a concurrent refresh with the same token loses here.
    const newTokenId = crypto.randomUUID();
    const claimed = await refreshTokens.markRotated(c.env.DB, row.id, newTokenId).run();
    if (claimed.meta.changes !== 1) throw unauthorized("Refresh token already used");

    return c.json(
      await issueSession(c, user, input.client, {
        familyId: row.family_id,
        tokenId: newTokenId,
        persistent: row.persistent === 1,
      }),
    );
  })

  .post("/logout", requireAuth(), validate("json", logoutSchema), async (c) => {
    const user = c.get("user");
    await revokeAccessToken(c.env, user.jti, user.exp);

    const presented = c.req.valid("json").refreshToken ?? getCookie(c, REFRESH_COOKIE);
    if (presented) {
      const row = await refreshTokens.findByHash(c.env.DB, await sha256Hex(presented));
      if (row && row.user_id === user.id) await refreshTokens.revokeFamily(c.env.DB, row.family_id);
    }
    deleteCookie(c, REFRESH_COOKIE, { path: COOKIE_PATH, secure: true });
    auditLater(c, "auth.logout", user.id);
    return c.body(null, 204);
  })

  /** Signs out every device: revokes all refresh tokens. Other access tokens expire within their short TTL. */
  .post("/logout-all", requireAuth(), async (c) => {
    const user = c.get("user");
    await Promise.all([revokeAccessToken(c.env, user.jti, user.exp), refreshTokens.revokeAllForUser(c.env.DB, user.id)]);
    deleteCookie(c, REFRESH_COOKIE, { path: COOKIE_PATH, secure: true });
    auditLater(c, "auth.logout_all", user.id);
    return c.body(null, 204);
  })

  /**
   * Starts a password reset. Always answers the same way so it can't be used to discover
   * which emails have accounts. The link must be delivered by email in production.
   */
  .post("/forgot-password", validate("json", forgotSchema), async (c) => {
    const { email } = c.req.valid("json");
    const cfg = getConfig(c.env);
    const user = await users.findByEmail(c.env.DB, email);
    let devResetUrl: string | undefined;

    if (user) {
      const token = randomToken(32);
      await c.env.DB.batch([
        passwordResets.expireOutstanding(c.env.DB, user.id),
        passwordResets.insert(c.env.DB, {
          id: crypto.randomUUID(),
          userId: user.id,
          tokenHash: await sha256Hex(token),
          expiresAt: Math.floor(Date.now() / 1000) + RESET_TOKEN_TTL_SECONDS,
          ip: clientIp(c),
        }),
      ]);
      const url = `${cfg.appUrl}/reset-password?token=${encodeURIComponent(token)}`;
      auditLater(c, "auth.password_reset.requested", user.id);

      // TODO(production): send `url` by email (e.g. Cloudflare Email Service) instead of logging it.
      if (!cfg.isProduction) {
        log("info", "password reset link (development only)", { email: user.email, url });
        devResetUrl = url;
      }
    }

    return c.json({
      ok: true,
      message: "If an account exists for that email, a reset link has been sent.",
      ...(devResetUrl ? { devResetUrl } : {}),
    });
  })

  /** Completes a reset: single-use token, new password, and every existing session is signed out. */
  .post("/reset-password", validate("json", resetSchema), async (c) => {
    const { token, password } = c.req.valid("json");
    const row = await passwordResets.consume(c.env.DB, await sha256Hex(token));
    if (!row) throw badRequest("This reset link is invalid or has expired. Request a new one.");

    await c.env.DB.batch([
      users.updatePassword(c.env.DB, row.user_id, await hashPassword(password)),
      passwordResets.expireOutstanding(c.env.DB, row.user_id),
    ]);
    await refreshTokens.revokeAllForUser(c.env.DB, row.user_id);
    auditLater(c, "auth.password_reset.completed", row.user_id);
    return c.body(null, 204);
  })

  .get("/me", requireAuth(), async (c) => {
    const user = await users.findById(c.env.DB, c.get("user").id);
    if (!user) throw unauthorized();
    return c.json({ user: toPublicUser(user) });
  });
