type Level = "info" | "warn" | "error";

/** Structured JSON logs — searchable in Workers Logs. Never pass secrets, tokens or passwords. */
export function log(level: Level, message: string, fields: Record<string, unknown> = {}) {
  const line = JSON.stringify({ level, message, ...fields });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}
