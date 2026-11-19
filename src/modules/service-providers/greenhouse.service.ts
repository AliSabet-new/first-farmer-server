import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";

import {
  greenhouseCapacityPools,
  greenhouseInventoryItems,
  serviceProfiles,
} from "@/config";
import { parseStringArray, toDecimalString } from "@/common";
import {
  persianFoldedLikePattern,
  persianLike,
  sqlFoldPersianColumn,
} from "@/common/utils/persian-search.utils";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { toStoredPublicPath } from "@modules/business/business-child-media.utils";
import { locationServiceInstance } from "@modules/location";
import { serviceProfileServiceInstance } from "@modules/service-providers/service-profile.service";
import {
  GreenhouseCapacityWriteSchema,
  GreenhouseInventoryWriteSchema,
  greenhouseRequestIssues,
  rangesOverlap,
  readGreenhouseSpecialty,
} from "@modules/service-providers/greenhouse.rules";
import {
  greenhouseOfferStatusLabel,
  greenhouseUnitLabel,
  resolveGreenhouseOfferStatus,
} from "@modules/service-providers/greenhouse-ux";
import { toPublicMediaUrl } from "@modules/service-providers/service.utils";
import { resolveSearchQuery } from "@modules/search/query-correction";

type InventoryRow = typeof greenhouseInventoryItems.$inferSelect;
type PoolRow = typeof greenhouseCapacityPools.$inferSelect;

type SqlTx = {
  execute: DBService["instance"]["execute"];
  select: DBService["instance"]["select"];
  update: DBService["instance"]["update"];
};

function num(value: string | number | null | undefined): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function affectedRows(result: unknown): number {
  const header = Array.isArray(result) ? result[0] : result;
  if (!header || typeof header !== "object") return 0;
  const row = header as { affectedRows?: number; rowsAffected?: number };
  return Number(row.affectedRows ?? row.rowsAffected ?? 0);
}

function coveredAreaM2(specialtyPayload: unknown): number | null {
  const specialty = readGreenhouseSpecialty(specialtyPayload);
  const area = Number(specialty?.coveredAreaM2);
  return Number.isFinite(area) && area > 0 ? area : null;
}

function unitLabel(unit: string): string {
  return greenhouseUnitLabel(unit) || unit;
}

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function numberOrNull(value: unknown): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export class GreenhouseLedgerService {
  constructor(private readonly db: DBService) {}

  private async requireGreenhouseProfile(userId: number) {
    const { profile } = await serviceProfileServiceInstance.requireActiveServiceProfile(userId);
    const categories = parseStringArray(profile.categories);
    if (!categories.includes("GREENHOUSE")) {
      throw new AppError("این پروفایل خدمات گلخانه ندارد.", 400);
    }
    return profile;
  }

  private toOwnerInventory(row: InventoryRow) {
    const quantity = num(row.quantity);
    const reservedQuantity = num(row.reservedQuantity);
    return {
      id: row.id,
      crop: row.crop,
      variety: row.variety,
      plantKind: row.plantKind,
      supplyMode: row.supplyMode,
      stage: row.stage,
      unit: row.unit,
      cellsPerTray: row.cellsPerTray,
      containerLabel: row.containerLabel,
      minOrderQty: row.minOrderQty != null ? num(row.minOrderQty) : null,
      substrate: row.substrate,
      quantity,
      reservedQuantity,
      available: Math.max(0, quantity - reservedQuantity),
      readyFrom: row.readyFrom,
      notes: row.notes,
      priceAmount: row.priceAmount != null ? num(row.priceAmount) : null,
      visibility: row.visibility,
      listingStatus: row.listingStatus,
    };
  }

  private toPublicInventory(row: InventoryRow) {
    const owner = this.toOwnerInventory(row);
    return {
      id: owner.id,
      crop: owner.crop,
      variety: owner.variety,
      plantKind: owner.plantKind,
      supplyMode: owner.supplyMode,
      stage: owner.stage,
      unit: owner.unit,
      cellsPerTray: owner.cellsPerTray,
      containerLabel: owner.containerLabel,
      minOrderQty: owner.minOrderQty,
      substrate: owner.substrate,
      available: owner.available,
      readyFrom: owner.readyFrom,
      notes: owner.notes,
      priceAmount: owner.priceAmount,
      listingStatus: owner.listingStatus,
    };
  }

  private toOwnerPool(row: PoolRow) {
    const totalAmount = num(row.totalAmount);
    const reservedAmount = num(row.reservedAmount);
    return {
      id: row.id,
      intent: row.intent,
      crop: row.crop,
      variety: row.variety,
      unit: row.unit,
      totalAmount,
      reservedAmount,
      available: Math.max(0, totalAmount - reservedAmount),
      windowFrom: row.windowFrom,
      windowTo: row.windowTo,
      notes: row.notes,
      visibility: row.visibility,
      status: row.status,
    };
  }

  private toPublicPool(row: PoolRow) {
    const owner = this.toOwnerPool(row);
    return {
      id: owner.id,
      intent: owner.intent,
      crop: owner.crop,
      variety: owner.variety,
      unit: owner.unit,
      available: owner.available,
      windowFrom: owner.windowFrom,
      windowTo: owner.windowTo,
      notes: owner.notes,
      status: owner.status,
    };
  }

  async listInventory(userId: number) {
    const profile = await this.requireGreenhouseProfile(userId);
    const rows = await this.db.instance
      .select()
      .from(greenhouseInventoryItems)
      .where(
        and(
          eq(greenhouseInventoryItems.serviceProfileId, profile.id),
          isNull(greenhouseInventoryItems.deletedAt),
        ),
      );
    return rows.map((row) => this.toOwnerInventory(row));
  }

  async createInventory(userId: number, raw: unknown) {
    const profile = await this.requireGreenhouseProfile(userId);
    const parsed = GreenhouseInventoryWriteSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError(parsed.error.issues[0]?.message ?? "اطلاعات موجودی نامعتبر است.", 400);
    }
    const data = parsed.data;
    const listingStatus =
      data.quantity === 0 && data.listingStatus === "ACTIVE" ? "DEPLETED" : data.listingStatus;
    const [inserted] = await this.db.instance
      .insert(greenhouseInventoryItems)
      .values({
        serviceProfileId: profile.id,
        crop: data.crop,
        variety: data.variety?.trim() || null,
        plantKind: data.plantKind,
        supplyMode: data.supplyMode,
        stage: data.stage,
        unit: data.unit,
        cellsPerTray: data.unit === "TRAY" ? (data.cellsPerTray ?? null) : null,
        containerLabel: data.containerLabel?.trim() || null,
        minOrderQty: data.minOrderQty != null ? toDecimalString(data.minOrderQty) : null,
        substrate: data.substrate ?? null,
        quantity: toDecimalString(data.quantity)!,
        readyFrom: data.readyFrom ?? null,
        notes: data.notes?.trim() || null,
        priceAmount: data.priceAmount != null ? toDecimalString(data.priceAmount) : null,
        visibility: data.visibility,
        listingStatus,
      })
      .$returningId();
    return this.requireInventory(profile.id, inserted.id);
  }

  async updateInventory(userId: number, id: number, raw: unknown) {
    const profile = await this.requireGreenhouseProfile(userId);
    const current = await this.requireInventoryRow(profile.id, id);
    const parsed = GreenhouseInventoryWriteSchema.partial().safeParse(raw);
    if (!parsed.success) {
      throw new AppError(parsed.error.issues[0]?.message ?? "اطلاعات موجودی نامعتبر است.", 400);
    }
    const data = parsed.data;
    const nextQuantity = data.quantity ?? num(current.quantity);
    if (nextQuantity < num(current.reservedQuantity)) {
      throw new AppError(
        "موجودی نمی‌تواند کمتر از مقدار رزروشده باشد. ابتدا درخواست‌های پذیرفته‌شده را ببندید.",
        409,
      );
    }
    let listingStatus = data.listingStatus ?? current.listingStatus;
    if (nextQuantity === 0 && num(current.reservedQuantity) === 0 && listingStatus === "ACTIVE") {
      listingStatus = "DEPLETED";
    }
    const unit = data.unit ?? current.unit;
    await this.db.instance
      .update(greenhouseInventoryItems)
      .set({
        crop: data.crop ?? current.crop,
        variety: data.variety !== undefined ? data.variety?.trim() || null : current.variety,
        plantKind: data.plantKind ?? current.plantKind,
        supplyMode: data.supplyMode ?? current.supplyMode,
        stage: data.stage ?? current.stage,
        unit,
        cellsPerTray:
          unit === "TRAY"
            ? data.cellsPerTray !== undefined
              ? data.cellsPerTray
              : current.cellsPerTray
            : null,
        containerLabel:
          data.containerLabel !== undefined
            ? data.containerLabel?.trim() || null
            : current.containerLabel,
        minOrderQty:
          data.minOrderQty !== undefined
            ? data.minOrderQty != null
              ? toDecimalString(data.minOrderQty)
              : null
            : current.minOrderQty,
        substrate: data.substrate !== undefined ? data.substrate : current.substrate,
        quantity: toDecimalString(nextQuantity)!,
        readyFrom: data.readyFrom !== undefined ? data.readyFrom : current.readyFrom,
        notes: data.notes !== undefined ? data.notes?.trim() || null : current.notes,
        priceAmount:
          data.priceAmount !== undefined
            ? data.priceAmount != null
              ? toDecimalString(data.priceAmount)
              : null
            : current.priceAmount,
        visibility: data.visibility ?? current.visibility,
        listingStatus,
      })
      .where(eq(greenhouseInventoryItems.id, id));
    return this.requireInventory(profile.id, id);
  }

  async deleteInventory(userId: number, id: number) {
    const profile = await this.requireGreenhouseProfile(userId);
    const current = await this.requireInventoryRow(profile.id, id);
    if (num(current.reservedQuantity) > 0) {
      throw new AppError("موجودی رزروشده حذف نمی‌شود. آن را از عرضه خارج کنید.", 409);
    }
    await this.db.instance
      .update(greenhouseInventoryItems)
      .set({ deletedAt: new Date() })
      .where(eq(greenhouseInventoryItems.id, id));
    return { id };
  }

  async listCapacity(userId: number) {
    const profile = await this.requireGreenhouseProfile(userId);
    const rows = await this.db.instance
      .select()
      .from(greenhouseCapacityPools)
      .where(
        and(eq(greenhouseCapacityPools.serviceProfileId, profile.id), isNull(greenhouseCapacityPools.deletedAt)),
      );
    return rows.map((row) => this.toOwnerPool(row));
  }

  async createCapacity(userId: number, raw: unknown) {
    const profile = await this.requireGreenhouseProfile(userId);
    const parsed = GreenhouseCapacityWriteSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError(parsed.error.issues[0]?.message ?? "اطلاعات ظرفیت نامعتبر است.", 400);
    }
    await this.assertSpaceFits(profile.id, profile.specialtyPayload, parsed.data, null);
    const data = parsed.data;
    const [inserted] = await this.db.instance
      .insert(greenhouseCapacityPools)
      .values({
        serviceProfileId: profile.id,
        intent: data.intent,
        crop: data.crop?.trim() || null,
        variety: data.variety?.trim() || null,
        unit: data.unit,
        totalAmount: toDecimalString(data.totalAmount)!,
        windowFrom: data.windowFrom ?? null,
        windowTo: data.windowTo ?? null,
        notes: data.notes?.trim() || null,
        visibility: data.visibility,
        status: data.status,
      })
      .$returningId();
    return this.requirePool(profile.id, inserted.id);
  }

  async updateCapacity(userId: number, id: number, raw: unknown) {
    const profile = await this.requireGreenhouseProfile(userId);
    const current = await this.requirePoolRow(profile.id, id);
    const parsed = GreenhouseCapacityWriteSchema.partial().safeParse(raw);
    if (!parsed.success) {
      throw new AppError(parsed.error.issues[0]?.message ?? "اطلاعات ظرفیت نامعتبر است.", 400);
    }
    const data = parsed.data;
    const nextTotal = data.totalAmount ?? num(current.totalAmount);
    if (nextTotal < num(current.reservedAmount)) {
      throw new AppError("سقف ظرفیت نمی‌تواند کمتر از مقدار رزروشده باشد.", 409);
    }
    const next = {
      intent: data.intent ?? current.intent,
      unit: data.unit ?? current.unit,
      totalAmount: nextTotal,
      windowFrom: data.windowFrom !== undefined ? data.windowFrom : current.windowFrom,
      windowTo: data.windowTo !== undefined ? data.windowTo : current.windowTo,
      status: data.status ?? current.status,
    };
    await this.assertSpaceFits(profile.id, profile.specialtyPayload, next, id);
    await this.db.instance
      .update(greenhouseCapacityPools)
      .set({
        intent: next.intent,
        crop: data.crop !== undefined ? data.crop?.trim() || null : current.crop,
        variety: data.variety !== undefined ? data.variety?.trim() || null : current.variety,
        unit: next.unit,
        totalAmount: toDecimalString(nextTotal)!,
        windowFrom: next.windowFrom,
        windowTo: next.windowTo,
        notes: data.notes !== undefined ? data.notes?.trim() || null : current.notes,
        visibility: data.visibility ?? current.visibility,
        status: next.status,
      })
      .where(eq(greenhouseCapacityPools.id, id));
    return this.requirePool(profile.id, id);
  }

  async deleteCapacity(userId: number, id: number) {
    const profile = await this.requireGreenhouseProfile(userId);
    const current = await this.requirePoolRow(profile.id, id);
    if (num(current.reservedAmount) > 0) {
      throw new AppError("ظرفیت رزروشده حذف نمی‌شود. آن را ببندید.", 409);
    }
    await this.db.instance
      .update(greenhouseCapacityPools)
      .set({ deletedAt: new Date() })
      .where(eq(greenhouseCapacityPools.id, id));
    return { id };
  }

  async publicForProfile(serviceProfileId: number) {
    const [inventory, pools] = await Promise.all([
      this.db.instance
        .select()
        .from(greenhouseInventoryItems)
        .where(
          and(
            eq(greenhouseInventoryItems.serviceProfileId, serviceProfileId),
            eq(greenhouseInventoryItems.visibility, "PUBLIC"),
            eq(greenhouseInventoryItems.listingStatus, "ACTIVE"),
            isNull(greenhouseInventoryItems.deletedAt),
          ),
        ),
      this.db.instance
        .select()
        .from(greenhouseCapacityPools)
        .where(
          and(
            eq(greenhouseCapacityPools.serviceProfileId, serviceProfileId),
            eq(greenhouseCapacityPools.visibility, "PUBLIC"),
            eq(greenhouseCapacityPools.status, "OPEN"),
            isNull(greenhouseCapacityPools.deletedAt),
          ),
        ),
    ]);
    return {
      inventory: inventory
        .map((row) => this.toPublicInventory(row))
        .filter((row) => row.available > 0 || row.stage === "SEEDLING"),
      capacity: pools.map((row) => this.toPublicPool(row)),
    };
  }

  async summariesForProfiles(
    profileIds: number[],
    options?: { search?: string },
  ) {
    const map = new Map<
      number,
      {
        stockLine: string | null;
        capacityLine: string | null;
        spaceLine: string | null;
        offeringCount: number;
        matchedTitles: string[];
        offerings: Array<{
          id: number;
          source: "inventory" | "pool";
          kind: "STOCK" | "SEED" | "CAPACITY" | "SPACE";
          crop: string | null;
          variety: string | null;
          unit: string;
          available: number;
          priceAmount: number | null;
          cellsPerTray: number | null;
        }>;
      }
    >();
    if (profileIds.length === 0) return map;
    const needle = options?.search?.trim().toLowerCase() ?? "";
    const [inventory, pools] = await Promise.all([
      this.db.instance
        .select()
        .from(greenhouseInventoryItems)
        .where(
          and(
            inArray(greenhouseInventoryItems.serviceProfileId, profileIds),
            eq(greenhouseInventoryItems.visibility, "PUBLIC"),
            eq(greenhouseInventoryItems.listingStatus, "ACTIVE"),
            isNull(greenhouseInventoryItems.deletedAt),
          ),
        ),
      this.db.instance
        .select()
        .from(greenhouseCapacityPools)
        .where(
          and(
            inArray(greenhouseCapacityPools.serviceProfileId, profileIds),
            eq(greenhouseCapacityPools.visibility, "PUBLIC"),
            eq(greenhouseCapacityPools.status, "OPEN"),
            isNull(greenhouseCapacityPools.deletedAt),
          ),
        ),
    ]);
    for (const id of profileIds) {
      map.set(id, {
        stockLine: null,
        capacityLine: null,
        spaceLine: null,
        offeringCount: 0,
        matchedTitles: [],
        offerings: [],
      });
    }
    for (const row of inventory) {
      const card = map.get(row.serviceProfileId);
      if (!card) continue;
      const available = num(row.quantity) - num(row.reservedQuantity);
      if (available <= 0) continue;
      const status = resolveGreenhouseOfferStatus({
        kind: "inventory",
        supplyMode: row.supplyMode,
        listingStatus: row.listingStatus,
        visibility: row.visibility,
        available,
      });
      if (!card.stockLine) {
        const variety = row.variety?.trim() ? ` ${row.variety.trim()}` : "";
        card.stockLine = `${greenhouseOfferStatusLabel(status)} · ${row.crop}${variety} — ${available.toLocaleString("fa-IR")} ${unitLabel(row.unit)}`;
      }
      card.offeringCount += 1;
      if (card.offerings.length < 6) {
        card.offerings.push({
          id: row.id,
          source: "inventory",
          kind: row.supplyMode === "SEED_TO_SEEDLING" ? "SEED" : "STOCK",
          crop: row.crop,
          variety: row.variety,
          unit: row.unit,
          available,
          priceAmount: row.priceAmount != null ? num(row.priceAmount) : null,
          cellsPerTray: row.cellsPerTray,
        });
      }
    }
    for (const row of pools) {
      const card = map.get(row.serviceProfileId);
      if (!card) continue;
      const available = num(row.totalAmount) - num(row.reservedAmount);
      if (available <= 0) continue;
      const status = resolveGreenhouseOfferStatus({
        kind: "capacity",
        poolStatus: row.status,
        visibility: row.visibility,
        available,
      });
      if (row.intent === "RENT_SPACE" && !card.spaceLine) {
        card.spaceLine = `اجاره فضا · ${available.toLocaleString("fa-IR")} ${unitLabel(row.unit)} آزاد`;
      }
      if (row.intent === "RESERVE_CAPACITY" && !card.capacityLine) {
        card.capacityLine = `${greenhouseOfferStatusLabel(status)} · ${row.crop ?? "نشا"} — ${available.toLocaleString("fa-IR")} ${unitLabel(row.unit)}`;
      }
      card.offeringCount += 1;
      if (card.offerings.length < 6) {
        card.offerings.push({
          id: row.id,
          source: "pool",
          kind: row.intent === "RENT_SPACE" ? "SPACE" : "CAPACITY",
          crop: row.crop,
          variety: row.variety,
          unit: row.unit,
          available,
          priceAmount: null,
          cellsPerTray: null,
        });
      }
    }

    if (needle) {
      for (const card of map.values()) {
        const offeringTitle = (item: (typeof card.offerings)[number]) =>
          [item.crop, item.variety].filter(Boolean).join(" ") ||
          (item.kind === "SPACE" ? "اجاره فضای گلخانه" : "نشا");
        const matched = card.offerings.filter((item) =>
          offeringTitle(item).toLowerCase().includes(needle),
        );
        const rest = card.offerings.filter(
          (item) => !offeringTitle(item).toLowerCase().includes(needle),
        );
        card.offerings = [...matched, ...rest];
        card.matchedTitles = [
          ...new Set(matched.map((item) => offeringTitle(item))),
        ].slice(0, 2);
      }
    }

    return map;
  }

  async suggestForDirectory(search: string, limits: { offerings?: number; providers?: number } = {}) {
    const resolved = resolveSearchQuery(search);
    const needle = resolved.effective || search.trim();
    const offeringLimit = Math.min(Math.max(limits.offerings ?? 4, 1), 8);
    const providerLimit = Math.min(Math.max(limits.providers ?? 3, 1), 6);
    if (needle.length < 2) {
      return {
        offerings: [] as const,
        providers: [] as const,
        correction: resolved.correction,
      };
    }

    const inventoryRows = await this.db.instance
      .select({
        id: greenhouseInventoryItems.id,
        crop: greenhouseInventoryItems.crop,
        variety: greenhouseInventoryItems.variety,
        unit: greenhouseInventoryItems.unit,
        quantity: greenhouseInventoryItems.quantity,
        reservedQuantity: greenhouseInventoryItems.reservedQuantity,
        priceAmount: greenhouseInventoryItems.priceAmount,
        serviceProfileId: greenhouseInventoryItems.serviceProfileId,
        name: serviceProfiles.name,
        slug: serviceProfiles.slug,
      })
      .from(greenhouseInventoryItems)
      .innerJoin(
        serviceProfiles,
        eq(serviceProfiles.id, greenhouseInventoryItems.serviceProfileId),
      )
      .where(
        and(
          eq(greenhouseInventoryItems.visibility, "PUBLIC"),
          eq(greenhouseInventoryItems.listingStatus, "ACTIVE"),
          isNull(greenhouseInventoryItems.deletedAt),
          eq(serviceProfiles.status, "ACTIVE"),
          isNull(serviceProfiles.deletedAt),
          sql`(
            ${persianLike(greenhouseInventoryItems.crop, needle)}
            OR ${persianLike(sql`IFNULL(${greenhouseInventoryItems.variety}, '')`, needle)}
          )`,
          sql`(${greenhouseInventoryItems.quantity} - ${greenhouseInventoryItems.reservedQuantity}) > 0`,
        ),
      )
      .orderBy(desc(greenhouseInventoryItems.id))
      .limit(offeringLimit);

    const offerings = inventoryRows.map((row) => {
      const available = num(row.quantity) - num(row.reservedQuantity);
      const title = [row.crop, row.variety].filter(Boolean).join(" ") || "نشا";
      const priceLabel =
        row.priceAmount != null
          ? `${Math.round(num(row.priceAmount)).toLocaleString("fa-IR")} تومان`
          : "توافقی";
      return {
        id: row.id,
        title,
        priceLabel,
        metaLabel: `${available.toLocaleString("fa-IR")} ${unitLabel(row.unit)}`,
        provider: {
          id: row.serviceProfileId,
          slug: row.slug,
          name: row.name?.trim() || "گلخانه",
        },
      };
    });

    const providers = await this.db.instance
      .select({
        id: serviceProfiles.id,
        slug: serviceProfiles.slug,
        name: serviceProfiles.name,
        logoPath: serviceProfiles.logoPath,
        cityId: serviceProfiles.cityId,
      })
      .from(serviceProfiles)
      .where(
        and(
          eq(serviceProfiles.status, "ACTIVE"),
          isNull(serviceProfiles.deletedAt),
          sql`CAST(${serviceProfiles.categories} AS CHAR) LIKE ${"%GREENHOUSE%"}`,
          sql`(
            ${persianLike(serviceProfiles.name, needle)}
            OR EXISTS (
              SELECT 1 FROM greenhouse_inventory_items gi
              WHERE gi.service_profile_id = ${serviceProfiles.id}
                AND gi.deleted_at IS NULL
                AND gi.visibility = 'PUBLIC'
                AND gi.listing_status = 'ACTIVE'
                AND (gi.quantity - gi.reserved_quantity) > 0
                AND (${sqlFoldPersianColumn(sql`gi.crop`)} LIKE ${persianFoldedLikePattern(needle)}
                  OR ${sqlFoldPersianColumn(sql`IFNULL(gi.variety, '')`)} LIKE ${persianFoldedLikePattern(needle)})
            )
            OR EXISTS (
              SELECT 1 FROM greenhouse_capacity_pools gp
              WHERE gp.service_profile_id = ${serviceProfiles.id}
                AND gp.deleted_at IS NULL
                AND gp.visibility = 'PUBLIC'
                AND gp.status = 'OPEN'
                AND (gp.total_amount - gp.reserved_amount) > 0
                AND ${sqlFoldPersianColumn(sql`IFNULL(gp.crop, '')`)} LIKE ${persianFoldedLikePattern(needle)}
            )
          )`,
        ),
      )
      .orderBy(desc(serviceProfiles.trustLevel), desc(serviceProfiles.id))
      .limit(providerLimit);

    const labels = await locationServiceInstance.getLabelsByCityIds(
      this.db.instance,
      providers.map((row) => row.cityId).filter((id): id is number => id != null),
    );

    return {
      correction: resolved.correction,
      offerings,
      providers: providers.map((row) => {
        const location = row.cityId != null ? labels.get(row.cityId) : undefined;
        return {
          id: row.id,
          slug: row.slug,
          name: row.name?.trim() || "گلخانه",
          logoUrl: toPublicMediaUrl(toStoredPublicPath(row.logoPath)),
          cityName: location?.cityName ?? null,
        };
      }),
    };
  }

  async assertRequest(input: {
    userId: number;
    body: Parameters<typeof greenhouseRequestIssues>[0];
    targetOwnerUserId?: number | null;
    targetSpecialty?: unknown;
  }) {
    if (input.targetOwnerUserId != null && input.targetOwnerUserId === input.userId) {
      throw new AppError("نمی‌توانید برای گلخانه خودتان درخواست ثبت کنید.", 400);
    }
    const issues = greenhouseRequestIssues(input.body);
    if (issues.length) throw new AppError(issues[0]!, 400);
    if (input.body.fulfillment === "DELIVERY" && input.body.hasTarget && input.targetSpecialty) {
      const specialty = readGreenhouseSpecialty(input.targetSpecialty);
      if (specialty && specialty.deliveryAvailable === false) {
        throw new AppError("این گلخانه تحویل ندارد.", 400);
      }
    }
  }

  async applyAcceptHold(
    tx: SqlTx,
    request: { specialtyJson: unknown; windowFrom: Date | null; windowTo: Date | null },
    quote: { serviceProfileId: number; specialtyJson: unknown },
  ): Promise<Record<string, unknown> | null> {
    const requestSpec = asRecord(request.specialtyJson);
    const quoteSpec = asRecord(quote.specialtyJson);
    const intent = String(requestSpec.intent ?? "");
    if (!intent || intent === "CUSTOM") return null;
    if (intent === "BUY_INVENTORY" && requestSpec.supplyMode === "SEED_TO_SEEDLING") {
      return { noHold: true };
    }
    const inventoryId = numberOrNull(quoteSpec.inventoryId);
    const capacityId = numberOrNull(quoteSpec.capacityId);
    const quantity = num(requestSpec.quantity as number);
    if (inventoryId == null && capacityId == null) return { noHold: true };
    if (quantity <= 0) throw new AppError("تعداد درخواست برای رزرو معتبر نیست.", 400);

    if (intent === "BUY_INVENTORY" && inventoryId != null) {
      const result = await tx.execute(sql`
        UPDATE greenhouse_inventory_items
        SET reserved_quantity = reserved_quantity + ${quantity}
        WHERE id = ${inventoryId}
          AND service_profile_id = ${quote.serviceProfileId}
          AND deleted_at IS NULL
          AND listing_status = 'ACTIVE'
          AND unit = ${String(requestSpec.unit ?? "")}
          AND (quantity - reserved_quantity) >= ${quantity}
      `);
      if (affectedRows(result) !== 1) {
        throw new AppError("موجودی نشا برای این تعداد کافی نیست.", 409);
      }
      return { kind: "inventory", id: inventoryId, amount: quantity };
    }

    if ((intent === "RESERVE_CAPACITY" || intent === "RENT_SPACE") && capacityId != null) {
      const [pool] = await tx
        .select()
        .from(greenhouseCapacityPools)
        .where(
          and(
            eq(greenhouseCapacityPools.id, capacityId),
            eq(greenhouseCapacityPools.serviceProfileId, quote.serviceProfileId),
            isNull(greenhouseCapacityPools.deletedAt),
          ),
        )
        .limit(1);
      if (!pool || pool.status !== "OPEN" || pool.intent !== intent) {
        throw new AppError("ظرفیت انتخاب‌شده برای این درخواست معتبر نیست.", 400);
      }
      if (pool.unit !== String(requestSpec.unit ?? "")) {
        throw new AppError("واحد درخواست با ظرفیت انتخاب‌شده یکی نیست.", 400);
      }
      if (
        pool.windowFrom &&
        pool.windowTo &&
        request.windowFrom &&
        request.windowTo &&
        (request.windowFrom < pool.windowFrom || request.windowTo > pool.windowTo)
      ) {
        throw new AppError("بازه درخواست بیرون از پنجره این ظرفیت است.", 400);
      }
      const result = await tx.execute(sql`
        UPDATE greenhouse_capacity_pools
        SET reserved_amount = reserved_amount + ${quantity}
        WHERE id = ${capacityId}
          AND status = 'OPEN'
          AND deleted_at IS NULL
          AND (total_amount - reserved_amount) >= ${quantity}
      `);
      if (affectedRows(result) !== 1) {
        throw new AppError("ظرفیت آزاد برای این تعداد کافی نیست.", 409);
      }
      return { kind: "capacity", id: capacityId, amount: quantity };
    }

    return { noHold: true };
  }

  async settleHold(tx: SqlTx, request: { specialtyJson: unknown }, mode: "release" | "complete") {
    const spec = asRecord(request.specialtyJson);
    const hold = asRecord(spec.greenhouseHold);
    if (!hold || hold.noHold === true || hold.kind == null) return;
    const amount = num(hold.amount as number);
    const id = numberOrNull(hold.id);
    if (id == null || amount <= 0) return;
    if (hold.kind === "inventory") {
      if (mode === "complete") {
        await tx.execute(sql`
          UPDATE greenhouse_inventory_items
          SET quantity = quantity - ${amount},
              reserved_quantity = reserved_quantity - ${amount}
          WHERE id = ${id} AND reserved_quantity >= ${amount} AND quantity >= ${amount}
        `);
      } else {
        await tx.execute(sql`
          UPDATE greenhouse_inventory_items
          SET reserved_quantity = reserved_quantity - ${amount}
          WHERE id = ${id} AND reserved_quantity >= ${amount}
        `);
      }
    }
    if (hold.kind === "capacity") {
      await tx.execute(sql`
        UPDATE greenhouse_capacity_pools
        SET reserved_amount = reserved_amount - ${amount}
        WHERE id = ${id} AND reserved_amount >= ${amount}
      `);
    }
  }

  private async assertSpaceFits(
    profileId: number,
    specialtyPayload: unknown,
    next: {
      intent: string;
      unit: string;
      totalAmount: number;
      windowFrom?: Date | null;
      windowTo?: Date | null;
      status: string;
    },
    ignoreId: number | null,
  ) {
    if (next.intent !== "RENT_SPACE" || next.unit !== "M2" || next.status !== "OPEN") return;
    const cap = coveredAreaM2(specialtyPayload);
    if (cap == null) return;
    const rows = await this.db.instance
      .select()
      .from(greenhouseCapacityPools)
      .where(
        and(
          eq(greenhouseCapacityPools.serviceProfileId, profileId),
          eq(greenhouseCapacityPools.intent, "RENT_SPACE"),
          eq(greenhouseCapacityPools.status, "OPEN"),
          isNull(greenhouseCapacityPools.deletedAt),
        ),
      );
    let sum = next.totalAmount;
    for (const row of rows) {
      if (ignoreId != null && row.id === ignoreId) continue;
      if (row.unit !== "M2") continue;
      if (!rangesOverlap(next.windowFrom ?? null, next.windowTo ?? null, row.windowFrom, row.windowTo)) {
        continue;
      }
      sum += num(row.totalAmount);
    }
    if (sum > cap + 0.001) {
      throw new AppError("مجموع فضای هم‌زمان از مساحت پوشش گلخانه بیشتر است.", 400);
    }
  }

  private async requireInventoryRow(profileId: number, id: number) {
    const [row] = await this.db.instance
      .select()
      .from(greenhouseInventoryItems)
      .where(
        and(
          eq(greenhouseInventoryItems.id, id),
          eq(greenhouseInventoryItems.serviceProfileId, profileId),
          isNull(greenhouseInventoryItems.deletedAt),
        ),
      )
      .limit(1);
    if (!row) throw new AppError("موجودی یافت نشد.", 404);
    return row;
  }

  private async requireInventory(profileId: number, id: number) {
    return this.toOwnerInventory(await this.requireInventoryRow(profileId, id));
  }

  private async requirePoolRow(profileId: number, id: number) {
    const [row] = await this.db.instance
      .select()
      .from(greenhouseCapacityPools)
      .where(
        and(
          eq(greenhouseCapacityPools.id, id),
          eq(greenhouseCapacityPools.serviceProfileId, profileId),
          isNull(greenhouseCapacityPools.deletedAt),
        ),
      )
      .limit(1);
    if (!row) throw new AppError("ظرفیت یافت نشد.", 404);
    return row;
  }

  private async requirePool(profileId: number, id: number) {
    return this.toOwnerPool(await this.requirePoolRow(profileId, id));
  }
}

export const greenhouseLedgerServiceInstance = new GreenhouseLedgerService(dbServiceInstance);
