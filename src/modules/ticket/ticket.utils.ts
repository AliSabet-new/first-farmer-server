import crypto from "crypto";

export function generateTicketNumber(): string {
  const stamp = Date.now().toString(36).toUpperCase();
  const suffix = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `TKT-${stamp}-${suffix}`;
}
