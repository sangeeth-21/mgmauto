import { zValidator } from "@hono/zod-validator";
import type { ValidationTargets } from "hono";
import { z } from "zod";
import { badRequest } from "./errors";

/** zValidator that turns failures into our standard 400 error shape. */
export const validate = <T extends z.ZodType, Target extends keyof ValidationTargets>(target: Target, schema: T) =>
  zValidator(target, schema, (result) => {
    if (!result.success) {
      throw badRequest(
        "Validation failed",
        result.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
      );
    }
  });

// ---------- shared schemas ----------

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email({ message: "Invalid email address" }));

/** Max length bounds the PBKDF2 cost so huge passwords cannot be used for CPU exhaustion. */
export const passwordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters")
  .max(128, "Password must be at most 128 characters")
  .refine((p) => /[a-zA-Z]/.test(p) && /\d/.test(p), "Password must contain a letter and a number");

export const uuidParam = z.object({ id: z.uuid() });

export const paginationQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).max(100_000).default(0),
});
