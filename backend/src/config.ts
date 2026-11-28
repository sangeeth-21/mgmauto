/** Typed, validated view of non-secret vars plus required secrets. */
export function getConfig(env: Env) {
  const int = (v: string, name: string) => {
    const n = Number.parseInt(v, 10);
    if (!Number.isFinite(n) || n <= 0) throw new Error(`Invalid config: ${name}`);
    return n;
  };
  if (!env.JWT_SECRET || env.JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET must be set and at least 32 characters");
  }
  return {
    isProduction: env.ENVIRONMENT === "production",
    allowedOrigins: env.ALLOWED_ORIGINS.split(",").map((o) => o.trim()).filter(Boolean),
    maxUploadBytes: int(env.MAX_UPLOAD_BYTES, "MAX_UPLOAD_BYTES"),
    accessTokenTtl: int(env.ACCESS_TOKEN_TTL_SECONDS, "ACCESS_TOKEN_TTL_SECONDS"),
    refreshTokenTtl: int(env.REFRESH_TOKEN_TTL_SECONDS, "REFRESH_TOKEN_TTL_SECONDS"),
    turnstileEnabled: env.TURNSTILE_ENABLED === "true",
    appUrl: env.APP_URL.replace(/\/+$/, ""),
  };
}

/** Content types accepted for upload. Extend deliberately — never allow text/html or image/svg+xml (XSS). */
export const ALLOWED_UPLOAD_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
  "text/plain",
  "text/csv",
  "application/zip",
]);
