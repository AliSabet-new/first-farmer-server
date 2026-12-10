import { afterAll, describe, expect, test } from "bun:test";
import ExcelJS from "exceljs";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

import { assertCategoryExportAccess, assertCategoryExportCatalogAccess } from "@modules/admin/category-export/category-export.access";
import { buildCategoryExportWorkbook, EXPORT_COLUMNS, EXPORT_SHEET_NAME } from "@modules/admin/category-export/category-export.excel";
import { classifiedExportQuery, productExportQuery, type ExportDatabase } from "@modules/admin/category-export/category-export.query";
import {
  buildExportFilename,
  collectInBatches,
  EXPORT_BATCH_SIZE,
  prepareExportRows,
  requireLiveCategory,
  selectedExportCategoryIds,
  toExportRow,
  type ExportCursor,
  type ExportRow,
  type ExportSourceRow,
} from "@modules/admin/category-export/category-export.rules";

const NOW = new Date("2026-11-29T12:00:00.000Z");

const pool = mysql.createPool({
  host: "127.0.0.1",
  user: "category-export-test",
  database: "category-export-test",
  connectionLimit: 1,
});
const database = drizzle(pool) as unknown as ExportDatabase;

afterAll(async () => {
  await pool.end();
});

function source(overrides: Partial<ExportSourceRow> = {}): ExportSourceRow {
  return {
    id: 1,
    userId: 42,
    title: "گوجه گلخانه‌ای",
    userPhone: "09120001122",
    categoryName: "گلخانه",
    status: "ACTIVE",
    approvalStatus: "APPROVED",
    deletedAt: null,
    expiresAt: new Date("2026-12-31T00:00:00.000Z"),
    publishedAt: null,
    createdAt: new Date("2026-11-20T08:00:00.000Z"),
    ...overrides,
  };
}

function whereClause(sql: string): string {
  const lower = sql.toLowerCase();
  const start = lower.lastIndexOf(" where ");
  if (start < 0) return "";
  const end = lower.indexOf(" order by ", start);
  return sql.slice(start, end < 0 ? undefined : end);
}

describe("category export inclusion", () => {
  test("keeps an active approved ad", () => {
    const row = toExportRow(source(), "AD", NOW);
    expect(row?.statusLabel).toBe("فعال / تأییدشده");
    expect(row?.recordType).toBe("AD");
  });

  test("keeps an inactive ad", () => {
    const row = toExportRow(source({ status: "INACTIVE" }), "AD", NOW);
    expect(row?.statusLabel).toBe("غیرفعال / تأییدشده");
  });

  test("keeps an expired ad", () => {
    const row = toExportRow(
      source({ expiresAt: new Date("2020-01-01T00:00:00.000Z") }),
      "AD",
      NOW,
    );
    expect(row?.statusLabel).toBe("فعال / تأییدشده / منقضی‌شده");
  });

  test("keeps an ad waiting for approval", () => {
    const row = toExportRow(source({ status: "INACTIVE", approvalStatus: "PENDING" }), "AD", NOW);
    expect(row?.statusLabel).toBe("غیرفعال / در انتظار تأیید");
  });

  test("drops a rejected ad", () => {
    expect(toExportRow(source({ approvalStatus: "REJECTED" }), "AD", NOW)).toBeNull();
  });

  test("drops a soft-deleted ad", () => {
    expect(toExportRow(source({ deletedAt: NOW }), "AD", NOW)).toBeNull();
  });

  test("keeps products in active, inactive, expired, and pending states", () => {
    const cases = [
      source({ id: 11, status: "ACTIVE", approvalStatus: "APPROVED" }),
      source({ id: 12, status: "INACTIVE", approvalStatus: "APPROVED" }),
      source({ id: 13, expiresAt: new Date("2020-01-01T00:00:00.000Z") }),
      source({ id: 14, status: "ACTIVE", approvalStatus: "PENDING" }),
    ];
    const rows = cases.map((item) => toExportRow(item, "PRODUCT", NOW));
    expect(rows.every((row) => row?.recordType === "PRODUCT")).toBe(true);
  });

  test("reads the ad phone from the related user account", () => {
    const row = toExportRow(source({ userPhone: "09121111111" }), "AD", NOW);
    expect(row?.phone).toBe("09121111111");
    expect(row?.userId).toBe(42);
  });

  test("reads the product phone from the related user account", () => {
    const row = toExportRow(source({ userPhone: "09351234567" }), "PRODUCT", NOW);
    expect(row?.phone).toBe("09351234567");
  });

  test("ALL output contains both record types once each", () => {
    const ad = toExportRow(source({ id: 1, createdAt: new Date("2026-11-02T00:00:00.000Z") }), "AD", NOW)!;
    const product = toExportRow(
      source({ id: 1, createdAt: new Date("2026-11-03T00:00:00.000Z"), userPhone: "09350000000" }),
      "PRODUCT",
      NOW,
    )!;
    const prepared = prepareExportRows([ad, product, ad]);
    expect(prepared.map((row) => row.recordType)).toEqual(["PRODUCT", "AD"]);
    expect(prepared).toHaveLength(2);
  });

  test("workbook row count matches the valid database rows", () => {
    const ads = [1, 2, 3, 4].map((id) =>
      toExportRow(
        source({
          id,
          status: id === 2 ? "INACTIVE" : "ACTIVE",
          approvalStatus: id === 4 ? "PENDING" : "APPROVED",
          expiresAt: id === 3 ? new Date("2020-01-01T00:00:00.000Z") : new Date("2026-12-01T00:00:00.000Z"),
          createdAt: new Date(`2026-11-${String(id).padStart(2, "0")}T00:00:00.000Z`),
          userPhone: `0912000112${id}`,
        }),
        "AD",
        NOW,
      ),
    );
    const rejected = toExportRow(source({ id: 5, approvalStatus: "REJECTED" }), "AD", NOW);
    const deleted = toExportRow(source({ id: 6, deletedAt: NOW }), "AD", NOW);
    const products = [7, 8].map((id) =>
      toExportRow(
        source({
          id,
          status: id === 8 ? "INACTIVE" : "ACTIVE",
          approvalStatus: id === 8 ? "PENDING" : "APPROVED",
          createdAt: new Date(`2026-10-${String(id).padStart(2, "0")}T00:00:00.000Z`),
          userPhone: id === 8 ? null : "09120001127",
        }),
        "PRODUCT",
        NOW,
      ),
    );
    const valid = [...ads, ...products].filter((row): row is ExportRow => row != null);
    const prepared = prepareExportRows([...valid, valid[0]!]);

    expect(rejected).toBeNull();
    expect(deleted).toBeNull();
    expect(valid).toHaveLength(6);
    expect(prepared).toHaveLength(valid.length);
    expect(prepared[0]?.createdAt.getTime()).toBeGreaterThan(prepared[1]!.createdAt.getTime());
  });

  test("removes duplicate phone numbers and keeps the newest row", () => {
    const newer = toExportRow(
      source({
        id: 31,
        userPhone: "09124445555",
        createdAt: new Date("2026-11-28T10:00:00.000Z"),
      }),
      "AD",
      NOW,
    )!;
    const older = toExportRow(
      source({
        id: 32,
        userPhone: "09124445555",
        createdAt: new Date("2026-11-10T10:00:00.000Z"),
      }),
      "PRODUCT",
      NOW,
    )!;
    const prepared = prepareExportRows([older, newer]);
    expect(prepared).toHaveLength(1);
    expect(prepared[0]?.recordId).toBe(31);
    expect(prepared[0]?.recordType).toBe("AD");
  });

  test("a missing phone stays empty and the row is still exported", () => {
    const row = toExportRow(source({ userPhone: "   " }), "AD", NOW);
    expect(row).not.toBeNull();
    expect(row?.phone).toBeNull();
  });

  test("a missing or soft-deleted category is rejected", () => {
    expect(() => requireLiveCategory(undefined)).toThrow("موردی یافت نشد.");
    expect(() => requireLiveCategory({ deletedAt: NOW })).toThrow("موردی یافت نشد.");
    expect(requireLiveCategory({ deletedAt: null, id: 9 }).id).toBe(9);
  });

  test("exports the selected category together with its children", () => {
    expect(selectedExportCategoryIds(1461)).toEqual([1461]);
    expect(
      selectedExportCategoryIds(10, [
        { id: 10, parentId: null },
        { id: 11, parentId: 10 },
        { id: 12, parentId: 11 },
        { id: 20, parentId: null },
      ]).sort((left, right) => left - right),
    ).toEqual([10, 11, 12]);
  });

  test("marks a listing expired from the platform window when expiresAt is empty", () => {
    const expired = toExportRow(
      source({
        expiresAt: null,
        publishedAt: new Date("2026-01-01T00:00:00.000Z"),
      }),
      "PRODUCT",
      NOW,
      30,
    );
    expect(expired?.statusLabel).toBe("فعال / تأییدشده / منقضی‌شده");

    const current = toExportRow(
      source({
        expiresAt: null,
        publishedAt: new Date("2026-11-20T00:00:00.000Z"),
      }),
      "AD",
      NOW,
      30,
    );
    expect(current?.statusLabel).toBe("فعال / تأییدشده");
  });
});

describe("category export access", () => {
  test("requires the module that owns the exported phones", () => {
    expect(() => assertCategoryExportAccess(["classified-listings"], "AD")).not.toThrow();
    expect(() => assertCategoryExportAccess(["owner-products"], "AD")).toThrow();
    expect(() => assertCategoryExportAccess(["owner-products"], "PRODUCT")).not.toThrow();
    expect(() => assertCategoryExportAccess(["classified-listings"], "PRODUCT")).toThrow();
    expect(() => assertCategoryExportAccess(["classified-listings", "owner-products"], "ALL")).not.toThrow();
    expect(() => assertCategoryExportAccess(["classified-listings"], "ALL")).toThrow();
    expect(() => assertCategoryExportAccess(undefined, "AD")).toThrow();
    expect(() => assertCategoryExportCatalogAccess(["classified-listings"])).not.toThrow();
    expect(() => assertCategoryExportCatalogAccess(["owner-products"])).not.toThrow();
    expect(() => assertCategoryExportCatalogAccess(["tickets"])).toThrow();
  });
});

describe("category export workbook", () => {
  test("keeps a leading zero on the phone and styles the sheet", async () => {
    const rows = prepareExportRows([
      toExportRow(
        source({
          id: 21,
          title: "آگهی فعال",
          userPhone: "09120001122",
          createdAt: new Date("2026-11-21T08:30:00.000Z"),
        }),
        "AD",
        NOW,
      )!,
      toExportRow(
        source({
          id: 22,
          title: "محصول بدون شماره",
          userPhone: null,
          categoryName: "",
          createdAt: new Date("2026-11-18T08:30:00.000Z"),
        }),
        "PRODUCT",
        NOW,
      )!,
    ]);

    const buffer = await buildCategoryExportWorkbook(rows);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);

    const sheet = workbook.getWorksheet(EXPORT_SHEET_NAME);
    expect(sheet).toBeDefined();
    expect(sheet!.rowCount).toBe(1 + rows.length);

    EXPORT_COLUMNS.forEach((column, index) => {
      expect(sheet!.getRow(1).getCell(index + 1).value).toBe(column.header);
      expect(sheet!.getRow(1).getCell(index + 1).font?.bold).toBe(true);
      expect(sheet!.getColumn(index + 1).width).toBe(column.width);
    });

    const headerFill = sheet!.getRow(1).getCell(1).fill as ExcelJS.FillPattern;
    expect(headerFill.fgColor?.argb).toBe("FF1B5E45");

    const view = sheet!.views[0] as { state?: string; ySplit?: number };
    expect(view?.state).toBe("frozen");
    expect(view?.ySplit).toBe(1);
    expect(JSON.stringify(sheet!.autoFilter)).toContain("1");

    const phoneCell = sheet!.getRow(2).getCell(3);
    expect(phoneCell.value).toBe("09120001122");
    expect(typeof phoneCell.value).toBe("string");
    expect(phoneCell.numFmt).toBe("@");
    expect(sheet!.getRow(2).getCell(4).value).toBe("آگهی");
    expect(sheet!.getRow(2).getCell(7).value).toBe("2026/11/21 12:00");

    const emptyPhone = sheet!.getRow(3).getCell(3);
    expect(emptyPhone.value == null || emptyPhone.value === "").toBe(true);
    expect(sheet!.getRow(3).getCell(4).value).toBe("محصول");
    expect(sheet!.getRow(3).getCell(1).value).toBe(2);
  });

  test("names the file from the category slug and export day", () => {
    expect(buildExportFilename("Greenhouse", 4, NOW)).toBe("greenhouse-export-2026-11-29.xlsx");
    expect(buildExportFilename("گلخانه", 8, NOW)).toBe("category-8-export-2026-11-29.xlsx");
    expect(buildExportFilename("owner_product-برنج", 1461, NOW)).toBe(
      "owner-product-1461-export-2026-11-29.xlsx",
    );
  });
});

describe("category export queries", () => {
  test("classified SQL keeps every non-rejected, non-deleted ad and joins the user phone", () => {
    const compiled = classifiedExportQuery(database, [3, 4], null).toSQL();
    const where = whereClause(compiled.sql).toLowerCase();

    expect(where).toContain("`deleted_at` is null");
    expect(where).toContain("`approval_status`");
    expect(where).not.toMatch(/`status`/);
    expect(where).not.toContain("expires_at");
    expect(where).not.toContain("contact_phone");
    expect(compiled.params).toContain("REJECTED");
    expect(compiled.sql.toLowerCase()).toContain("left join `users`");
    expect(compiled.sql.toLowerCase()).toContain("`users`.`phone`");
    expect(compiled.sql.toLowerCase()).not.toContain("contact_phone");
    expect(compiled.sql.toLowerCase()).toContain("limit ?");
    expect(compiled.params).toContain(EXPORT_BATCH_SIZE);
  });

  test("product SQL uses the owner account phone and the same inclusion rules", () => {
    const cursor: ExportCursor = { createdAt: new Date("2026-11-01T00:00:00.000Z"), id: 15 };
    const compiled = productExportQuery(database, [9], cursor).toSQL();
    const where = whereClause(compiled.sql).toLowerCase();

    expect(where).toContain("`deleted_at` is null");
    expect(where).toContain("`approval_status`");
    expect(where).not.toMatch(/`status`/);
    expect(where).not.toContain("expires_at");
    expect(where).toContain("`created_at`");
    expect(compiled.params).toContain("REJECTED");
    expect(compiled.sql.toLowerCase()).toContain("left join `users`");
    expect(compiled.sql.toLowerCase()).toContain("`users`.`phone`");
    expect(compiled.sql.toLowerCase()).not.toContain("`owner_product_registrations`.`phone`");
    expect(compiled.sql.toLowerCase()).toContain("limit ?");
    expect(compiled.params).toContain(EXPORT_BATCH_SIZE);
  });

  test("title search matches the listing title and still keeps the category rules", () => {
    const compiled = classifiedExportQuery(database, [3], null, "برنج").toSQL();
    const where = whereClause(compiled.sql).toLowerCase();

    expect(where).toContain("like");
    expect(where).toContain("`title`");
    expect(where).toContain("`deleted_at` is null");
    expect(compiled.params.some((param) => String(param).includes("برنج"))).toBe(true);
  });
});

describe("category export batches", () => {
  test("follows createdAt/id pages until a short page", async () => {
    const calls: Array<ExportCursor | null> = [];
    const makePage = (start: number, size: number) =>
      Array.from({ length: size }, (_, index) => {
        const id = start + index;
        return { id, createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, id)) };
      });

    const rows = await collectInBatches((cursor) => {
      calls.push(cursor);
      if (calls.length === 1) return makePage(1, EXPORT_BATCH_SIZE);
      return makePage(EXPORT_BATCH_SIZE + 1, 2);
    });

    expect(rows).toHaveLength(EXPORT_BATCH_SIZE + 2);
    expect(calls).toHaveLength(2);
    expect(calls[1]).toEqual({
      id: EXPORT_BATCH_SIZE,
      createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, EXPORT_BATCH_SIZE)),
    });
  });
});
