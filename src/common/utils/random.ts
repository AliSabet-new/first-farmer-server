import { randomBytes } from "crypto";

export function generateRandomCode(length = 6, type: "number" | "string" = "number"): string {
  if (type === "number") {
    return Math.floor(10 ** (length - 1) + Math.random() * 9 * 10 ** (length - 1)).toString();
  }

  const bytes = randomBytes(length);
  let code = "";
  for (let i = 0; i < length; i++) {
    const val = bytes[i] % 36;
    code += val < 10 ? val.toString() : String.fromCharCode(87 + val);
  }
  return code;
}
