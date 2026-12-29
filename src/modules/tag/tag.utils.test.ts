import { describe, expect, it } from "bun:test";

import { isPublishedTodayInTehran } from "@modules/tag/tag.utils";

describe("isPublishedTodayInTehran", () => {
  const now = new Date("2026-12-28T20:31:00.000Z");

  it("counts posts published on the current Tehran calendar day", () => {
    expect(
      isPublishedTodayInTehran(
        new Date("2026-12-28T20:30:00.000Z"),
        new Date("2026-12-28T20:00:00.000Z"),
        now,
      ),
    ).toBe(true);
  });

  it("uses creation time when publication time is missing", () => {
    expect(
      isPublishedTodayInTehran(
        null,
        new Date("2026-12-28T20:30:00.000Z"),
        now,
      ),
    ).toBe(true);
  });

  it("does not count yesterday's posts or future publications", () => {
    expect(
      isPublishedTodayInTehran(
        new Date("2026-12-28T20:29:00.000Z"),
        new Date("2026-12-28T20:00:00.000Z"),
        now,
      ),
    ).toBe(false);
    expect(
      isPublishedTodayInTehran(
        new Date("2026-12-28T21:00:00.000Z"),
        new Date("2026-12-28T20:00:00.000Z"),
        now,
      ),
    ).toBe(false);
  });
});
