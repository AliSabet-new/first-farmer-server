import { z } from "zod";

/**
 * Parse booleans from JSON and multipart/form-data.
 * `z.coerce.boolean()` turns the string `"false"` into `true` — do not use it for form fields.
 */
export const formBoolean = z.preprocess((value) => {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (["true", "1", "yes", "on"].includes(normalized)) return true;
    if (["false", "0", "no", "off", ""].includes(normalized)) return false;
  }
  return value;
}, z.boolean());
