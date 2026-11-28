import type { ContentfulStatusCode } from "hono/utils/http-status";

export class AppError extends Error {
  constructor(
    public readonly status: ContentfulStatusCode,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const badRequest = (msg = "Bad request", details?: unknown) => new AppError(400, "BAD_REQUEST", msg, details);
export const unauthorized = (msg = "Unauthorized") => new AppError(401, "UNAUTHORIZED", msg);
export const forbidden = (msg = "Forbidden") => new AppError(403, "FORBIDDEN", msg);
export const notFound = (msg = "Not found") => new AppError(404, "NOT_FOUND", msg);
export const conflict = (msg = "Conflict") => new AppError(409, "CONFLICT", msg);
export const payloadTooLarge = (msg = "Payload too large") => new AppError(413, "PAYLOAD_TOO_LARGE", msg);
export const unsupportedMediaType = (msg = "Unsupported media type") =>
  new AppError(415, "UNSUPPORTED_MEDIA_TYPE", msg);
export const tooManyRequests = (msg = "Too many requests") => new AppError(429, "RATE_LIMITED", msg);
