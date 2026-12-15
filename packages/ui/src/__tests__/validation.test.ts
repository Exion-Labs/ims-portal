import { describe, expect, it } from "vitest";
import { ApiError } from "@ims/api-client";
import {
  getApiFieldErrors,
  httpUrlSchema,
  ianaTimezoneSchema,
  internalSkuSchema,
  isoCurrencySchema,
  nonNegativeDecimalSchema,
  optionalNonNegativeDecimalSchema,
  optionalPhoneSchema,
  optionalStrictEmailSchema,
  optionalTrimmed,
  passwordSchema,
  positiveQtySchema,
  strictEmailSchema,
  tenantSlugSchema,
  todayIsoDate,
  trimmedRequired,
  validateWithZod,
  z,
} from "../validation";

describe("validation helpers", () => {
  it("trimmedRequired trims and enforces bounds", () => {
    const schema = trimmedRequired("Name", 10);
    expect(schema.parse("  Acme  ")).toBe("Acme");
    expect(() => schema.parse("   ")).toThrow("Name is required");
    expect(() => schema.parse("12345678901")).toThrow("Name must be at most 10 characters");
  });

  it("optionalTrimmed normalizes empty string to null", () => {
    const schema = optionalTrimmed(5);
    expect(schema.parse("   ")).toBeNull();
    expect(schema.parse(" ok ")).toBe("ok");
    expect(() => schema.parse("123456")).toThrow("Must be at most 5 characters");
  });

  it("validates strict emails and optional emails", () => {
    expect(strictEmailSchema.parse(" user@example.com ")).toBe("user@example.com");
    expect(() => strictEmailSchema.parse("bad-email")).toThrow("Enter a valid email address");
    expect(optionalStrictEmailSchema.parse("")).toBeNull();
    expect(optionalStrictEmailSchema.parse("a@b.co")).toBe("a@b.co");
    expect(() => optionalStrictEmailSchema.parse("nope")).toThrow("Enter a valid email address");
  });

  it("validates password and tenantSlug schemas", () => {
    expect(passwordSchema.parse("Secret123!")).toBe("Secret123!");
    expect(() => passwordSchema.parse("        ")).toThrow("Password cannot be only whitespace");
    expect(() => passwordSchema.parse("short")).toThrow("Password must be at least 8 characters");

    expect(tenantSlugSchema.parse(" Acme-Labs ")).toBe("acme-labs");
    expect(() => tenantSlugSchema.parse("bad_slug")).toThrow();
  });

  it("validates httpUrlSchema including disallowLocal", () => {
    const strictHook = httpUrlSchema({ required: true, disallowLocal: true });
    expect(strictHook.parse("https://hooks.example.com/ims")).toBe(
      "https://hooks.example.com/ims"
    );
    expect(() => strictHook.parse("")).toThrow("URL is required");
    expect(() => strictHook.parse("ftp://example.com")).toThrow(
      "URL must start with http:// or https://"
    );
    expect(() => strictHook.parse("http://localhost:8080/hook")).toThrow(
      "Webhook URL cannot point to localhost or private network addresses"
    );
    expect(() => strictHook.parse("http://192.168.1.5/hook")).toThrow();
    expect(() => strictHook.parse("not a url")).toThrow("Enter a valid URL");

    const optionalHook = httpUrlSchema({ required: false });
    expect(optionalHook.parse("   ")).toBeNull();
  });

  it("validates phone, timezone, and currency schemas", () => {
    expect(optionalPhoneSchema.parse("")).toBeNull();
    expect(optionalPhoneSchema.parse("+1 (555) 123-4567")).toBe("+1 (555) 123-4567");
    expect(() => optionalPhoneSchema.parse("abc")).toThrow("Enter a valid phone number");

    expect(ianaTimezoneSchema.parse("Asia/Colombo")).toBe("Asia/Colombo");
    expect(() => ianaTimezoneSchema.parse("Mars/Olympus")).toThrow();

    expect(isoCurrencySchema.parse("usd")).toBe("USD");
    expect(() => isoCurrencySchema.parse("US")).toThrow();
  });

  it("validates positive, non-negative, and optional decimal schemas", () => {
    const qty = positiveQtySchema("Qty", { max: 100, integer: true });
    expect(qty.parse("5")).toBe(5);
    expect(() => qty.parse("0")).toThrow("Qty must be greater than 0");
    expect(() => qty.parse("2.5")).toThrow("Qty must be a whole number");
    expect(() => qty.parse("101")).toThrow("Qty cannot exceed 100");

    const nonNeg = nonNegativeDecimalSchema("Fee", { maxDecimals: 2 });
    expect(nonNeg.parse("0")).toBe(0);
    expect(nonNeg.parse("12.34")).toBe(12.34);
    expect(() => nonNeg.parse("-1")).toThrow("Fee must be 0 or greater");
    expect(() => nonNeg.parse("12.345")).toThrow("Fee supports at most 2 decimal places");

    const optDec = optionalNonNegativeDecimalSchema("Discount", { max: 100, maxDecimals: 2 });
    expect(optDec.parse("")).toBeNull();
    expect(optDec.parse("15.5")).toBe(15.5);
    expect(() => optDec.parse("105")).toThrow("Discount cannot exceed 100");
  });

  it("formats todayIsoDate and extracts Zod/API field errors", () => {
    expect(todayIsoDate()).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    const schema = z.object({
      email: strictEmailSchema,
      qty: positiveQtySchema("Qty"),
    });
    const ok = validateWithZod(schema, { email: "a@b.com", qty: "3" });
    expect(ok).toEqual({ ok: true, data: { email: "a@b.com", qty: 3 } });

    const fail = validateWithZod(schema, { email: "bad", qty: "0" });
    expect(fail.ok).toBe(false);
    if (!fail.ok) {
      expect(fail.fieldErrors.email).toBe("Enter a valid email address");
      expect(fail.fieldErrors.qty).toBe("Qty must be greater than 0");
      expect(fail.firstError).toBe("Enter a valid email address");
    }

    const apiErr = new ApiError(400, "VALIDATION", "Bad", undefined, { sku: "Duplicate" });
    expect(getApiFieldErrors(apiErr)).toEqual({ sku: "Duplicate" });
    expect(getApiFieldErrors(new Error("boom"))).toEqual({});
  });

  it("normalizes and validates internal SKUs against 1-3 letters + 3 digits", () => {
    const schema = z.object({ ipn: internalSkuSchema() });
    expect(validateWithZod(schema, { ipn: " a-001 " })).toEqual({
      ok: true,
      data: { ipn: "A-001" },
    });
    expect(validateWithZod(schema, { ipn: "el-042" })).toEqual({
      ok: true,
      data: { ipn: "EL-042" },
    });
    expect(validateWithZod(schema, { ipn: "scn-999" })).toEqual({
      ok: true,
      data: { ipn: "SCN-999" },
    });

    for (const bad of ["", "ITEM-001", "EL-01", "EL-0001", "12-001", "EL001"]) {
      const res = validateWithZod(schema, { ipn: bad });
      expect(res.ok).toBe(false);
    }
  });
});
