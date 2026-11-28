import { cors } from "hono/cors";
import { csrf } from "hono/csrf";
import { createMiddleware } from "hono/factory";
import { secureHeaders } from "hono/secure-headers";
import { getConfig } from "../config";
import type { AppEnv } from "../types";

/** Strict headers for a JSON API: nothing may be framed, scripted, or sniffed. */
export const securityHeaders = () =>
  secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'none'"],
      frameAncestors: ["'none'"],
      baseUri: ["'none'"],
      formAction: ["'none'"],
    },
    strictTransportSecurity: "max-age=63072000; includeSubDomains; preload",
    xFrameOptions: "DENY",
    xContentTypeOptions: "nosniff",
    referrerPolicy: "no-referrer",
    crossOriginResourcePolicy: "same-site",
    crossOriginOpenerPolicy: "same-origin",
    permissionsPolicy: { camera: [], microphone: [], geolocation: [], payment: [], usb: [] },
    removePoweredBy: true,
  });

/** CORS restricted to the configured allowlist (ALLOWED_ORIGINS). */
export const corsPolicy = () =>
  createMiddleware<AppEnv>(async (c, next) => {
    const { allowedOrigins } = getConfig(c.env);
    return cors({
      origin: (origin) => (allowedOrigins.includes(origin) ? origin : null),
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowHeaders: ["Content-Type", "Authorization", "X-Request-Id", "X-File-Name"],
      exposeHeaders: ["X-Request-Id", "Retry-After"],
      credentials: true,
      maxAge: 600,
    })(c, next);
  });

/**
 * CSRF protection for cookie-authenticated requests: rejects cross-origin form-style
 * submissions whose Origin is not in the allowlist. JSON requests are additionally
 * protected by CORS preflight.
 */
export const csrfPolicy = () =>
  createMiddleware<AppEnv>(async (c, next) => {
    const { allowedOrigins } = getConfig(c.env);
    return csrf({ origin: allowedOrigins })(c, next);
  });

/** Reject non-JSON bodies on JSON endpoints (blocks simple-request CSRF via text/plain forms). */
export const requireJson = () =>
  createMiddleware<AppEnv>(async (c, next) => {
    const method = c.req.method;
    if (method === "POST" || method === "PUT" || method === "PATCH") {
      const ct = c.req.header("content-type") ?? "";
      const hasBody = c.req.header("content-length") !== "0" && c.req.raw.body !== null;
      if (hasBody && !ct.toLowerCase().startsWith("application/json")) {
        return c.json({ error: { code: "UNSUPPORTED_MEDIA_TYPE", message: "Content-Type must be application/json" } }, 415);
      }
    }
    await next();
  });
