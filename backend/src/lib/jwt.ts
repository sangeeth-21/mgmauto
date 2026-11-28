import { sign, verify } from "hono/jwt";
import type { AuthUser, Role } from "../types";

const ISSUER = "mgmauto-api";
const AUDIENCE = "mgmauto-clients";

export async function signAccessToken(
  env: Env,
  user: { id: string; email: string; role: Role },
  ttlSeconds: number,
): Promise<{ token: string; jti: string; expiresAt: number }> {
  const now = Math.floor(Date.now() / 1000);
  const jti = crypto.randomUUID();
  const expiresAt = now + ttlSeconds;
  const token = await sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      jti,
      iat: now,
      nbf: now,
      exp: expiresAt,
      iss: ISSUER,
      aud: AUDIENCE,
    },
    env.JWT_SECRET,
    "HS256",
  );
  return { token, jti, expiresAt };
}

/** Verifies signature, alg (pinned to HS256), exp/nbf/iat, issuer and audience. Throws on failure. */
export async function verifyAccessToken(env: Env, token: string): Promise<AuthUser> {
  const p = await verify(token, env.JWT_SECRET, { alg: "HS256", iss: ISSUER, aud: AUDIENCE });
  if (
    typeof p.sub !== "string" ||
    typeof p.email !== "string" ||
    typeof p.jti !== "string" ||
    typeof p.exp !== "number" ||
    (p.role !== "user" && p.role !== "admin")
  ) {
    throw new Error("Malformed token claims");
  }
  return { id: p.sub, email: p.email, role: p.role, jti: p.jti, exp: p.exp };
}
