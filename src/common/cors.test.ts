import { describe, expect, test } from "bun:test";

import {
  isAllowedCorsOrigin,
  normalizeClientOriginEntry,
} from "@/common/cors";

describe("normalizeClientOriginEntry", () => {
  test("keeps full http origin", () => {
    expect(normalizeClientOriginEntry("http://192.168.1.108:3000")).toEqual([
      "http://192.168.1.108:3000",
    ]);
  });

  test("expands host:port without scheme", () => {
    expect(normalizeClientOriginEntry("10.173.50.98:3000")).toEqual([
      "http://10.173.50.98:3000",
      "https://10.173.50.98:3000",
    ]);
  });
});

describe("isAllowedCorsOrigin with CLIENT_URL host-only", () => {
  test("allows http origin when CLIENT_URL is host:port", () => {
    const previous = process.env.CLIENT_URL;
    process.env.CLIENT_URL = "10.173.50.98:3000";
    try {
      expect(isAllowedCorsOrigin("http://10.173.50.98:3000")).toBe(true);
    } finally {
      if (previous == null) delete process.env.CLIENT_URL;
      else process.env.CLIENT_URL = previous;
    }
  });
});
