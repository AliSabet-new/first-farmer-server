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
  normalizeSnapshotDay,
  type ImportRowError,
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
  errors: ImportRowError[];
};

const snapshotPricesEqual = (
  left: {
    minPrice: string | number | null | undefined;
    maxPrice: string | number | null | undefined;
    referencePrice?: string | number | null | undefined;
  },
  right: {
    minPrice: string | number | null | undefined;
    maxPrice: string | number | null | undefined;
    referencePrice?: string | number | null | undefined;
  },
) => {
  const norm = (value: string | number | null | undefined) => {
    if (value == null || value === "") return null;
    const numeric = Number(value);
    return Number.isFinite(numeric) ? numeric : null;
  };

  return (
    norm(left.minPrice) === norm(right.minPrice) &&
    norm(left.maxPrice) === norm(right.maxPrice) &&
    norm(left.referencePrice) === norm(right.referencePrice)
  );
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
    const { rows, errors: parseErrors, skipped: parseSkipped } = parseSpreadsheetBuffer(buffer);
    const errors: ImportRowError[] = [...parseErrors];
    let created = 0;
    let updated = 0;
    let skipped = parseSkipped;

    const { applicableRows, skipped: hubSkipped } = this.filterRowsByHub(rows, options.hubId);
    skipped += hubSkipped;

    if (applicableRows.length === 0 && errors.length > 0) {
      return { created: 0, updated: 0, skipped, errors };
    }

    for (const row of applicableRows) {
      try {
        const outcome = await this.upsertRow(row, userId);
        if (outcome === "created") created += 1;
        else if (outcome === "updated") updated += 1;
        else skipped += 1;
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

    return { created, updated, skipped, errors };
  }

  private filterRowsByHub(
    rows: ParsedImportRow[],
    hubId: number | undefined,
  ): { applicableRows: ParsedImportRow[]; skipped: number } {
    if (hubId == null) {
      return { applicableRows: rows, skipped: 0 };
    }

    const applicableRows = rows.filter((row) => row.hubId === hubId);
    return {
      applicableRows,
      skipped: rows.length - applicableRows.length,
    };
  }

  private async upsertRow(
    row: ParsedImportRow,
    userId?: number,
  ): Promise<"created" | "updated" | "skipped"> {
    const variantId = row.variantId ?? null;
    const effectiveDateValue = toDateOnlyString(row.effectiveDate);

    const latest = await this.findLatestSnapshot(row.hubId, row.commodityId, variantId);
    const incoming = {
      minPrice: row.minPrice,
      maxPrice: row.maxPrice,
      referencePrice: row.referencePrice ?? null,
    };

    // Template prefills yesterday's prices onto today. Writing identical days
    // makes changePercent always 0 — skip no-op rows so only real changes land.
    if (latest && snapshotPricesEqual(latest, incoming)) {
      const latestDay = normalizeSnapshotDay(latest.effectiveDate);
      if (latestDay <= effectiveDateValue) {
        return "skipped";
      }
    }

    const existing = await this.findExistingSnapshot(
      row.hubId,
      row.commodityId,
      variantId,
      row.effectiveDate,
    );

    await this.prices.upsertSnapshot(
      {
        hubId: row.hubId,
        commodityId: row.commodityId,
        variantId,
        minPrice: row.minPrice,
        maxPrice: row.maxPrice,
        referencePrice: row.referencePrice ?? null,
        effectiveDate: row.effectiveDate,
        source: "IMPORT",
        note: null,
      },
      userId,
    );

    return existing ? "updated" : "created";
  }

  private async findLatestSnapshot(
    hubId: number,
    commodityId: number,
    variantId: number | null,
  ) {
    const [row] = await this.db.instance
      .select({
        id: marketPriceSnapshots.id,
        minPrice: marketPriceSnapshots.minPrice,
        maxPrice: marketPriceSnapshots.maxPrice,
        referencePrice: marketPriceSnapshots.referencePrice,
        effectiveDate: marketPriceSnapshots.effectiveDate,
      })
      .from(marketPriceSnapshots)
      .where(
        and(
          eq(marketPriceSnapshots.hubId, hubId),
          eq(marketPriceSnapshots.commodityId, commodityId),
          variantId != null
            ? eq(marketPriceSnapshots.variantId, variantId)
            : isNull(marketPriceSnapshots.variantId),
        ),
      )
      .orderBy(desc(marketPriceSnapshots.effectiveDate), desc(marketPriceSnapshots.id))
      .limit(1);

    return row ?? null;
  }

  private async findExistingSnapshot(
    hubId: number,
    commodityId: number,
    variantId: number | null,
    effectiveDate: Date,
  ) {
    const effectiveDateValue = toDateOnlyString(effectiveDate);
    const [row] = await this.db.instance
      .select({ id: marketPriceSnapshots.id })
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
      .limit(1);

    return row ?? null;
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
      .orderBy(asc(marketHubTrackedItems.displayOrder), asc(marketHubTrackedItems.id));

    const latestSnapshots = await this.db.instance
      .select({
        hubId: marketPriceSnapshots.hubId,
        commodityId: marketPriceSnapshots.commodityId,
        variantId: marketPriceSnapshots.variantId,
        minPrice: marketPriceSnapshots.minPrice,
        maxPrice: marketPriceSnapshots.maxPrice,
        referencePrice: marketPriceSnapshots.referencePrice,
        effectiveDate: marketPriceSnapshots.effectiveDate,
      })
      .from(marketPriceSnapshots)
      .where(inArray(marketPriceSnapshots.hubId, hubIds))
      .orderBy(desc(marketPriceSnapshots.effectiveDate), desc(marketPriceSnapshots.id));

    const latestMap = new Map<string, (typeof latestSnapshots)[number]>();
    for (const snap of latestSnapshots) {
      const key = `${snap.hubId}:${snap.commodityId}:${snap.variantId ?? ""}`;
      if (!latestMap.has(key)) latestMap.set(key, snap);
    }

    const today = toDateOnlyString(new Date());
    const rows: ImportTemplateRow[] = [];
    const hubNameById = new Map(hubRows.map((hub) => [hub.id, hub.name]));

    for (const item of tracked) {
      if (!hubIds.includes(item.hubId)) continue;
      const key = `${item.hubId}:${item.commodityId}:${item.variantId ?? ""}`;
      const latest = latestMap.get(key);

      rows.push({
        hubId: item.hubId,
        hubName: hubNameById.get(item.hubId) ?? "",
        commodityId: item.commodityId,
        commodityName: item.commodityName,
        variantId: item.variantId ?? "",
        minPrice: latest ? Number(latest.minPrice) : "",
        maxPrice: latest ? Number(latest.maxPrice) : "",
        referencePrice: latest?.referencePrice != null ? Number(latest.referencePrice) : "",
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
