/**
 * API client for the Cloudflare Worker backend.
 *
 * - The access token lives only in memory (never localStorage), so injected scripts can't read it from storage.
 * - The refresh token is an HttpOnly cookie set by the backend; JS never sees it.
 * - On a 401, the client refreshes once (single-flight) and retries the request.
 */

const BASE = "/api/v1";

export interface User {
  id: string;
  email: string;
  name: string;
  role: "user" | "admin";
  created_at: number;
}

export interface StoredFile {
  id: string;
  file_name: string;
  content_type: string;
  size: number;
  created_at: number;
}

interface SessionResponse {
  user: User;
  accessToken: string;
  accessTokenExpiresAt: number;
}

export interface FieldIssue {
  path: string;
  message: string;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: FieldIssue[],
  ) {
    super(message);
  }
}

/** Mirrors the backend's upload allowlist and size limit so users get instant feedback. */
export const UPLOAD_TYPES: Record<string, string> = {
  "image/jpeg": "JPG",
  "image/png": "PNG",
  "image/webp": "WEBP",
  "image/gif": "GIF",
  "application/pdf": "PDF",
  "text/plain": "TXT",
  "text/csv": "CSV",
  "application/zip": "ZIP",
};
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

let accessToken: string | null = null;
let refreshInFlight: Promise<SessionResponse | null> | null = null;
let onSessionExpired: (() => void) | null = null;

export const setSessionExpiredHandler = (fn: (() => void) | null) => {
  onSessionExpired = fn;
};

async function parseError(res: Response): Promise<ApiError> {
  try {
    const body = (await res.json()) as { error?: { code?: string; message?: string; details?: FieldIssue[] } };
    return new ApiError(res.status, body.error?.code ?? "ERROR", body.error?.message ?? res.statusText, body.error?.details);
  } catch {
    return new ApiError(res.status, "ERROR", res.statusText || "Request failed");
  }
}

async function rawRequest(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (typeof init.body === "string" && !headers.has("content-type")) headers.set("content-type", "application/json");
  if (accessToken) headers.set("authorization", `Bearer ${accessToken}`);
  try {
    return await fetch(`${BASE}${path}`, { ...init, headers, credentials: "same-origin" });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Can't reach the server. Is the backend running?");
  }
}

/** Uses the HttpOnly refresh cookie to get a new access token. Concurrent callers share one request. */
export function refreshSession(): Promise<SessionResponse | null> {
  refreshInFlight ??= (async () => {
    try {
      const res = await rawRequest("/auth/refresh", { method: "POST", body: JSON.stringify({ client: "web" }) });
      if (!res.ok) {
        accessToken = null;
        return null;
      }
      const session = (await res.json()) as SessionResponse;
      accessToken = session.accessToken;
      return session;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

/** Sends a request, transparently refreshing the access token once on 401. Throws ApiError on failure. */
async function send(path: string, init: RequestInit = {}, retry = true): Promise<Response> {
  let res = await rawRequest(path, init);
  if (res.status === 401 && retry && accessToken) {
    const refreshed = await refreshSession();
    if (refreshed) res = await rawRequest(path, init);
    else onSessionExpired?.();
  }
  if (!res.ok) throw await parseError(res);
  return res;
}

async function request<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const res = await send(path, init, retry);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  async login(email: string, password: string, remember = true): Promise<User> {
    const s = await request<SessionResponse>(
      "/auth/login",
      { method: "POST", body: JSON.stringify({ email, password, remember, client: "web" }) },
      false,
    );
    accessToken = s.accessToken;
    return s.user;
  },

  async register(name: string, email: string, password: string): Promise<User> {
    const s = await request<SessionResponse>(
      "/auth/register",
      { method: "POST", body: JSON.stringify({ name, email, password, client: "web" }) },
      false,
    );
    accessToken = s.accessToken;
    return s.user;
  },

  me: () => request<{ user: User }>("/auth/me").then((r) => r.user),

  /** Always resolves the same way whether or not the email exists. `devResetUrl` only appears in local dev. */
  forgotPassword: (email: string) =>
    request<{ ok: true; message: string; devResetUrl?: string }>(
      "/auth/forgot-password",
      { method: "POST", body: JSON.stringify({ email }) },
      false,
    ),

  resetPassword: (token: string, password: string) =>
    request<void>("/auth/reset-password", { method: "POST", body: JSON.stringify({ token, password }) }, false),

  async logout(): Promise<void> {
    try {
      if (accessToken) await request<void>("/auth/logout", { method: "POST", body: "{}" }, false);
    } finally {
      accessToken = null;
    }
  },

  async logoutAll(): Promise<void> {
    try {
      await request<void>("/auth/logout-all", { method: "POST", body: "{}" }, false);
    } finally {
      accessToken = null;
    }
  },

  files: {
    list: (limit = 100) =>
      request<{ files: StoredFile[]; nextCursor: string | null }>(`/files?limit=${limit}`).then((r) => r.files),

    upload: (file: File) =>
      request<{ file: StoredFile }>("/files", {
        method: "POST",
        body: file,
        headers: { "content-type": file.type, "x-file-name": encodeURIComponent(file.name) },
      }).then((r) => r.file),

    /** Downloads with the bearer token, then hands the browser a temporary object URL. */
    async download(file: StoredFile): Promise<void> {
      const res = await send(`/files/${file.id}/download`);
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = file.file_name;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    },

    remove: (id: string) => request<void>(`/files/${id}`, { method: "DELETE" }),
  },
};
