import { badRequest } from "./errors";
import { log } from "./logger";

const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/** Server-side Cloudflare Turnstile verification (bot protection). No-op when disabled. */
export async function assertTurnstile(
  env: Env,
  enabled: boolean,
  token: string | undefined,
  ip: string,
): Promise<void> {
  if (!enabled) return;
  if (!token) throw badRequest("Bot verification required");
  if (!env.TURNSTILE_SECRET) throw new Error("TURNSTILE_SECRET is not configured");

  const body = new FormData();
  body.append("secret", env.TURNSTILE_SECRET);
  body.append("response", token);
  if (ip !== "unknown") body.append("remoteip", ip);
  body.append("idempotency_key", crypto.randomUUID());

  const res = await fetch(SITEVERIFY_URL, { method: "POST", body });
  const result = (await res.json()) as { success: boolean; "error-codes"?: string[] };
  if (!result.success) {
    log("warn", "turnstile failed", { errors: result["error-codes"] });
    throw badRequest("Bot verification failed");
  }
}
