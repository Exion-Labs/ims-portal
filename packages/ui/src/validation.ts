import { z } from "zod";
import { ApiError } from "@ims/api-client";

export { z };

/**
 * Trims whitespace and requires 1..max characters.
 */
export function trimmedRequired(label: string, max = 255) {
  return z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .max(max, `${label} must be at most ${max} characters`);
}

export const INTERNAL_SKU_REGEX = /^[A-Z]{1,3}-\d{3}$/;

/**
 * Normalizes an internal SKU to trimmed uppercase and validates the `[1-3 letters]-[3 digits]` standard.
 */
export function internalSkuSchema(label = "SKU / Item Code") {
  return z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => v.length > 0, `${label} is required`)
    .refine(
      (v) => INTERNAL_SKU_REGEX.test(v),
      `${label} must be 1–3 letters, a hyphen, and 3 digits (e.g. A-001, EL-001)`
    );
}

/**
 * Trims whitespace, enforces max length, and normalizes empty strings to null.
 */
export function optionalTrimmed(max = 500) {
  return z
    .string()
    .trim()
    .max(max, `Must be at most ${max} characters`)
    .transform((v) => (v === "" ? null : v));
}

const STRICT_EMAIL_RE = /^[^\s@]+@(?:[^\s@.]+\.)+[^\s@.]{2,}$/;

export const strictEmailSchema = z
  .string()
  .trim()
  .min(1, "Email is required")
  .max(255, "Email must be at most 255 characters")
  .refine((v) => STRICT_EMAIL_RE.test(v), "Enter a valid email address");

export const optionalStrictEmailSchema = z
  .string()
  .trim()
  .max(255, "Email must be at most 255 characters")
  .refine((v) => v === "" || STRICT_EMAIL_RE.test(v), "Enter a valid email address")
  .transform((v) => (v === "" ? null : v));

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(72, "Password must be at most 72 characters")
  .refine((v) => v.trim().length > 0, "Password cannot be only whitespace");

export const tenantSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, "Slug must be at least 2 characters")
  .max(63, "Slug must be at most 63 characters")
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers, and single hyphens");

export function httpUrlSchema(opts?: {
  required?: boolean;
  disallowLocal?: boolean;
  max?: number;
}) {
  const max = opts?.max ?? 500;
  return z
    .string()
    .trim()
    .max(max, `URL must be at most ${max} characters`)
    .superRefine((val, ctx) => {
      if (!val) {
        if (opts?.required) {
          ctx.addIssue({ code: "custom", message: "URL is required" });
        }
        return;
      }
      try {
        const parsed = new URL(val);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
          ctx.addIssue({ code: "custom", message: "URL must start with http:// or https://" });
          return;
        }
        if (opts?.disallowLocal) {
          const host = parsed.hostname.toLowerCase();
          if (
            host === "localhost" ||
            host === "127.0.0.1" ||
            host === "::1" ||
            host === "0.0.0.0" ||
            host.endsWith(".local") ||
            host.endsWith(".internal") ||
            /^10\./.test(host) ||
            /^192\.168\./.test(host) ||
            /^172\.(1[6-9]|2\d|3[01])\./.test(host)
          ) {
            ctx.addIssue({
              code: "custom",
              message: "Webhook URL cannot point to localhost or private network addresses",
            });
          }
        }
      } catch {
        ctx.addIssue({ code: "custom", message: "Enter a valid URL (e.g. https://example.com)" });
      }
    })
    .transform((v) => (v === "" ? null : v));
}

export const optionalPhoneSchema = z
  .string()
  .trim()
  .max(80, "Phone must be at most 80 characters")
  .refine(
    (v) => v === "" || /^[0-9+()\-\s.]{5,80}$/.test(v),
    "Enter a valid phone number"
  )
  .transform((v) => (v === "" ? null : v));

export const ianaTimezoneSchema = z
  .string()
  .trim()
  .min(1, "Timezone is required")
  .max(64, "Timezone must be at most 64 characters")
  .refine((tz) => {
    try {
      Intl.DateTimeFormat(undefined, { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }, "Select a valid IANA timezone (e.g. UTC, America/New_York)");

export const isoCurrencySchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, "Enter a 3-letter ISO currency code");

function countDecimals(numStr: string): number {
  const idx = numStr.indexOf(".");
  return idx === -1 ? 0 : numStr.length - idx - 1;
}

function requiredDecimalSchema(
  label: string,
  opts: { max?: number; integer?: boolean; maxDecimals?: number } | undefined,
  allowZero: boolean
) {
  const maxDecimals = opts?.maxDecimals ?? 4;
  return z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .superRefine((raw, ctx) => {
      if (!raw) {
        ctx.addIssue({ code: "custom", message: `${label} is required` });
        return;
      }
      const num = Number(raw);
      const invalidMin = allowZero ? num < 0 : num <= 0;
      if (!Number.isFinite(num) || invalidMin) {
        ctx.addIssue({
          code: "custom",
          message: allowZero ? `${label} must be 0 or greater` : `${label} must be greater than 0`,
        });
        return;
      }
      if (num > 999_999_999_999) {
        ctx.addIssue({ code: "custom", message: `${label} is too large` });
        return;
      }
      if (opts?.integer && !Number.isInteger(num)) {
        ctx.addIssue({ code: "custom", message: `${label} must be a whole number` });
        return;
      }
      if (!raw.includes("e") && !raw.includes("E") && countDecimals(raw) > maxDecimals) {
        ctx.addIssue({
          code: "custom",
          message: `${label} supports at most ${maxDecimals} decimal places`,
        });
        return;
      }
      if (opts?.max !== undefined && num > opts.max) {
        ctx.addIssue({
          code: "custom",
          message: `${label} cannot exceed ${opts.max}`,
        });
      }
    })
    .transform((raw) => Number(raw));
}

export function positiveQtySchema(
  label = "Quantity",
  opts?: { max?: number; integer?: boolean; maxDecimals?: number }
) {
  return requiredDecimalSchema(label, opts, false);
}

export function nonNegativeDecimalSchema(
  label = "Value",
  opts?: { max?: number; integer?: boolean; maxDecimals?: number }
) {
  return requiredDecimalSchema(label, opts, true);
}

/** Whole minutes within an inclusive range, from a text or number input. */
export function serviceMinutesSchema(label: string, min: number, max: number) {
  return z
    .string()
    .trim()
    .regex(/^\d+$/, `${label} must be a whole number of minutes`)
    .transform(Number)
    .refine((n) => n >= min && n <= max, `${label} must be between ${min} and ${max} minutes`);
}

export function optionalNonNegativeDecimalSchema(
  label = "Value",
  opts?: { max?: number; maxDecimals?: number }
) {
  const maxDecimals = opts?.maxDecimals ?? 6;
  return z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .superRefine((raw, ctx) => {
      if (!raw) return;
      const num = Number(raw);
      if (!Number.isFinite(num) || num < 0) {
        ctx.addIssue({ code: "custom", message: `${label} must be 0 or greater` });
        return;
      }
      if (num > 999_999_999_999) {
        ctx.addIssue({ code: "custom", message: `${label} is too large` });
        return;
      }
      if (!raw.includes("e") && !raw.includes("E") && countDecimals(raw) > maxDecimals) {
        ctx.addIssue({
          code: "custom",
          message: `${label} supports at most ${maxDecimals} decimal places`,
        });
        return;
      }
      if (opts?.max !== undefined && num > opts.max) {
        ctx.addIssue({
          code: "custom",
          message: `${label} cannot exceed ${opts.max}`,
        });
      }
    })
    .transform((raw) => (raw === "" ? null : Number(raw)));
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function validateWithZod<T extends z.ZodTypeAny>(
  schema: T,
  values: unknown
):
  | { ok: true; data: z.infer<T> }
  | { ok: false; fieldErrors: Record<string, string>; firstError: string } {
  const parsed = schema.safeParse(values);
  if (parsed.success) {
    return { ok: true, data: parsed.data };
  }
  const fieldErrors: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path.length > 0 ? String(issue.path[0]) : "_form";
    if (!fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  const firstError =
    parsed.error.issues[0]?.message ?? "Please check the highlighted fields.";
  return { ok: false, fieldErrors, firstError };
}

export function getApiFieldErrors(err: unknown): Record<string, string> {
  if (err instanceof ApiError && err.fields) {
    return err.fields;
  }
  return {};
}
