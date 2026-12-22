import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";

import {
  marketHubs,
  marketHubTrackedItems,
  marketPriceSnapshots,
  priceCommodities,
} from "@/config";
import { Errors, createErrorWithMessage } from "@/common";
import { AppError, DBService, dbServiceInstance } from "@/core";

import {
  AdminMarketPriceService,
  adminMarketPriceServiceInstance,
} from "@modules/admin/market-prices/admin-market-price.service";
import {
  buildImportWorkbookBuffer,
  parseSpreadsheetBuffer,
  toDateOnlyString,
  type ImportRowError,
  type ImportSkippedRow,
  type ImportTemplateRow,
  type ParsedImportRow,
} from "@modules/admin/market-prices/admin-market-price.import.utils";

export type ImportMarketPricesOptions = {
  hubId?: number;
};

export type ImportMarketPricesResult = {
  created: number;
  updated: number;
  skipped: number;
  skippedRows: ImportSkippedRow[];
  errors: ImportRowError[];
};

type SnapshotPriceFields = {
  minPrice: string | number | null | undefined;
  maxPrice: string | number | null | undefined;
  referencePrice?: string | number | null | undefined;
  changePercent?: string | number | null | undefined;
  isSupplyDemand?: boolean | number | null | undefined;
};

const asSupplyDemand = (value: boolean | number | string | null | undefined) =>
  value === true || value === 1 || value === "1";

const snapshotPricesEqual = (left: SnapshotPriceFields, right: SnapshotPriceFields) => {
  const norm = (value: string | number | null | undefined) => {
    if (value == null || value === "") return null;
    const numeric = Number(value);
    return Number.isFinite(numeric) ? numeric : null;
  };

  return (
    asSupplyDemand(left.isSupplyDemand) === asSupplyDemand(right.isSupplyDemand) &&
    norm(left.minPrice) === norm(right.minPrice) &&
    norm(left.maxPrice) === norm(right.maxPrice) &&
    norm(left.referencePrice) === norm(right.referencePrice) &&
    norm(left.changePercent) === norm(right.changePercent)
  );
};

const trackedItemKey = (hubId: number, commodityId: number, variantId: number | null | undefined) =>
  `${hubId}:${commodityId}:${variantId ?? ""}`;

const importEffectiveDate = () => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
};

export class AdminMarketPriceImportService {
  constructor(
    private readonly db: DBService,
    private readonly prices: AdminMarketPriceService,
  ) {}

  async buildTemplateBuffer(hubId?: number): Promise<Buffer> {
    const rows = await this.buildTemplateRows(hubId);
    return buildImportWorkbookBuffer(rows);
  }

  async importFromBuffer(
    buffer: Buffer,
    options: ImportMarketPricesOptions = {},
    userId?: number,
  ): Promise<ImportMarketPricesResult> {
    const {
      rows,
      errors: parseErrors,
      skipped: parseSkipped,
      skippedRows: parseSkippedRows,
    } = parseSpreadsheetBuffer(buffer);
    const errors: ImportRowError[] = [...parseErrors];
    const skippedRows: ImportSkippedRow[] = [...parseSkippedRows];
    let created = 0;
    let updated = 0;
    let skipped = parseSkipped;

    const { applicableRows, skippedRows: hubSkippedRows } = this.filterRowsByHub(rows, options.hubId);
    skippedRows.push(...hubSkippedRows);
    skipped += hubSkippedRows.length;

    if (applicableRows.length === 0 && errors.length > 0) {
      return { created: 0, updated: 0, skipped, skippedRows, errors };
    }

    const hubIds = [...new Set(applicableRows.map((row) => row.hubId))];
    const trackedKeys = await this.loadTrackedItemKeys(hubIds);

    for (const row of applicableRows) {
      const scopeKey = trackedItemKey(row.hubId, row.commodityId, row.variantId);
      if (!trackedKeys.has(scopeKey)) {
        errors.push({
          rowNumber: row.rowNumber,
          message: "این محصول در هاب انتخاب‌شده ردیابی نمی‌شود — شناسه هاب، محصول یا واریانت را بررسی کنید",
        });
        continue;
      }

      try {
        const outcome = await this.upsertRow(row, userId);
        if (outcome === "created") created += 1;
        else if (outcome === "updated") updated += 1;
        else {
          skipped += 1;
          skippedRows.push({
            rowNumber: row.rowNumber,
            reason: "unchanged",
            message: "قیمت‌ها برای امروز تغییری نکرده‌اند",
          });
        }
      } catch (error) {
        const message =
          error instanceof AppError
            ? error.message
            : error instanceof Error
              ? error.message
              : "خطای نامشخص";
        errors.push({
          rowNumber: row.rowNumber,
          message,
        });
      }
    }

    return { created, updated, skipped, skippedRows, errors };
  }

  private filterRowsByHub(
    rows: ParsedImportRow[],
    hubId: number | undefined,
  ): { applicableRows: ParsedImportRow[]; skippedRows: ImportSkippedRow[] } {
    if (hubId == null) {
      return { applicableRows: rows, skippedRows: [] };
    }

    const applicableRows: ParsedImportRow[] = [];
    const skippedRows: ImportSkippedRow[] = [];

    for (const row of rows) {
      if (row.hubId === hubId) {
        applicableRows.push(row);
      } else {
        skippedRows.push({
          rowNumber: row.rowNumber,
          reason: "hub-filter",
          message: `ردیف متعلق به هاب ${row.hubId} است و با هاب انتخاب‌شده (${hubId}) مطابقت ندارد`,
        });
      }
    }

    return { applicableRows, skippedRows };
  }

  private async upsertRow(
    row: ParsedImportRow,
    userId?: number,
  ): Promise<"created" | "updated" | "skipped"> {
    const variantId = row.variantId ?? null;
    const effectiveDate = importEffectiveDate();

    const existing = await this.findExistingSnapshot(row.hubId, row.commodityId, variantId, effectiveDate);
    const incoming = {
      minPrice: row.isSupplyDemand ? 0 : row.minPrice,
      maxPrice: row.isSupplyDemand ? 0 : row.maxPrice,
      referencePrice: row.isSupplyDemand ? null : (row.referencePrice ?? null),
      changePercent: row.isSupplyDemand ? null : (row.changePercent ?? null),
      isSupplyDemand: row.isSupplyDemand,
    };

    // Skip only when today's snapshot already has the same prices.
    if (existing && snapshotPricesEqual(existing, incoming)) {
      return "skipped";
    }

    await this.prices.upsertSnapshot(
      {
        hubId: row.hubId,
        commodityId: row.commodityId,
        variantId,
        minPrice: row.isSupplyDemand ? 0 : row.minPrice,
        maxPrice: row.isSupplyDemand ? 0 : row.maxPrice,
        referencePrice: row.isSupplyDemand ? null : (row.referencePrice ?? null),
        changePercent: row.isSupplyDemand ? null : (row.changePercent ?? null),
        isSupplyDemand: row.isSupplyDemand,
        effectiveDate,
        source: "IMPORT",
        note: null,
      },
      userId,
    );

    return existing ? "updated" : "created";
  }

  private async findExistingSnapshot(
    hubId: number,
    commodityId: number,
    variantId: number | null,
    effectiveDate: Date,
  ) {
    const effectiveDateValue = toDateOnlyString(effectiveDate);
    const [row] = await this.db.instance
      .select({
        id: marketPriceSnapshots.id,
        minPrice: marketPriceSnapshots.minPrice,
        maxPrice: marketPriceSnapshots.maxPrice,
        referencePrice: marketPriceSnapshots.referencePrice,
        changePercent: marketPriceSnapshots.changePercent,
        isSupplyDemand: marketPriceSnapshots.isSupplyDemand,
      })
      .from(marketPriceSnapshots)
      .where(
        and(
          eq(marketPriceSnapshots.hubId, hubId),
          eq(marketPriceSnapshots.commodityId, commodityId),
          variantId != null
            ? eq(marketPriceSnapshots.variantId, variantId)
            : isNull(marketPriceSnapshots.variantId),
          // DATE() avoids driver timezone mismatches on MySQL DATE columns.
          sql`DATE(${marketPriceSnapshots.effectiveDate}) = ${effectiveDateValue}`,
        ),
      )
      .orderBy(desc(marketPriceSnapshots.id))
      .limit(1);

    return row ?? null;
  }

  private async loadTrackedItemKeys(hubIds: number[]) {
    if (hubIds.length === 0) return new Set<string>();

    const tracked = await this.db.instance
      .select({
        hubId: marketHubTrackedItems.hubId,
        commodityId: marketHubTrackedItems.commodityId,
        variantId: marketHubTrackedItems.variantId,
      })
      .from(marketHubTrackedItems)
      .where(inArray(marketHubTrackedItems.hubId, hubIds));

    return new Set(tracked.map((item) => trackedItemKey(item.hubId, item.commodityId, item.variantId)));
  }

  private async buildTemplateRows(hubId?: number): Promise<ImportTemplateRow[]> {
    if (hubId != null) {
      const [hub] = await this.db.instance
        .select({ id: marketHubs.id, name: marketHubs.name })
        .from(marketHubs)
        .where(and(eq(marketHubs.id, hubId), isNull(marketHubs.deletedAt)))
        .limit(1);

      if (!hub) {
        throw createErrorWithMessage(Errors.BadRequest, "هاب معتبر نیست.");
      }

      return this.buildRowsForHubs([hub]);
    }

    const hubRows = await this.db.instance
      .select({ id: marketHubs.id, name: marketHubs.name })
      .from(marketHubs)
      .where(and(isNull(marketHubs.deletedAt), eq(marketHubs.isActive, true)))
      .orderBy(asc(marketHubs.sortOrder), asc(marketHubs.name));

    return this.buildRowsForHubs(hubRows);
  }

  private async buildRowsForHubs(
    hubRows: { id: number; name: string }[],
  ): Promise<ImportTemplateRow[]> {
    if (hubRows.length === 0) return [];

    const hubIds = hubRows.map((hub) => hub.id);

    const tracked = await this.db.instance
      .select({
        hubId: marketHubTrackedItems.hubId,
        commodityId: marketHubTrackedItems.commodityId,
        variantId: marketHubTrackedItems.variantId,
        commodityName: priceCommodities.name,
        displayOrder: marketHubTrackedItems.displayOrder,
      })
      .from(marketHubTrackedItems)
      .innerJoin(priceCommodities, eq(priceCommodities.id, marketHubTrackedItems.commodityId))
      .where(inArray(marketHubTrackedItems.hubId, hubIds))
      .orderBy(
        asc(marketHubTrackedItems.hubId),
        asc(marketHubTrackedItems.commodityId),
        asc(marketHubTrackedItems.variantId),
        asc(marketHubTrackedItems.id),
      );

    const latestSnapshots = await this.db.instance
      .select({
        hubId: marketPriceSnapshots.hubId,
        commodityId: marketPriceSnapshots.commodityId,
        variantId: marketPriceSnapshots.variantId,
        minPrice: marketPriceSnapshots.minPrice,
        maxPrice: marketPriceSnapshots.maxPrice,
        referencePrice: marketPriceSnapshots.referencePrice,
        changePercent: marketPriceSnapshots.changePercent,
        isSupplyDemand: marketPriceSnapshots.isSupplyDemand,
        effectiveDate: marketPriceSnapshots.effectiveDate,
      })
      .from(marketPriceSnapshots)
      .where(inArray(marketPriceSnapshots.hubId, hubIds))
      .orderBy(desc(marketPriceSnapshots.effectiveDate), desc(marketPriceSnapshots.id));

    const latestMap = new Map<string, (typeof latestSnapshots)[number]>();
    for (const snap of latestSnapshots) {
      const key = trackedItemKey(snap.hubId, snap.commodityId, snap.variantId);
      if (!latestMap.has(key)) latestMap.set(key, snap);
    }

    const today = toDateOnlyString(new Date());
    const rows: ImportTemplateRow[] = [];
    const hubNameById = new Map(hubRows.map((hub) => [hub.id, hub.name]));

    for (const item of tracked) {
      if (!hubIds.includes(item.hubId)) continue;
      const key = trackedItemKey(item.hubId, item.commodityId, item.variantId);
      const latest = latestMap.get(key);

      rows.push({
        hubId: item.hubId,
        hubName: hubNameById.get(item.hubId) ?? "",
        commodityId: item.commodityId,
        commodityName: item.commodityName,
        variantId: item.variantId ?? "",
        minPrice: latest && !asSupplyDemand(latest.isSupplyDemand) ? Number(latest.minPrice) : "",
        maxPrice: latest && !asSupplyDemand(latest.isSupplyDemand) ? Number(latest.maxPrice) : "",
        referencePrice:
          latest && !asSupplyDemand(latest.isSupplyDemand) && latest.referencePrice != null
            ? Number(latest.referencePrice)
            : "",
        changePercent:
          latest && !asSupplyDemand(latest.isSupplyDemand) && latest.changePercent != null
            ? Number(latest.changePercent)
            : "",
        isSupplyDemand: latest ? asSupplyDemand(latest.isSupplyDemand) : "",
        effectiveDate: today,
      });
    }

    return rows;
  }
}

export const adminMarketPriceImportService = new AdminMarketPriceImportService(
  dbServiceInstance,
  adminMarketPriceServiceInstance,
);
