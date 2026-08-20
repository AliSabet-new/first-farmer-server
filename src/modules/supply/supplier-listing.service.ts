import { and, asc, count, desc, eq, inArray, isNull } from "drizzle-orm";

import {
  inputsSupplierListingMedia,
  inputsSupplierListings,
  productSupplierListingMedia,
  productSupplierListings,
} from "@/config";
import { ErrorDefinitions, patchPayload, toDecimalString } from "@/common";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import type { BusinessKind } from "@/config/schema/enums";
import { AppError, DBService, dbServiceInstance } from "@/core";

import { businessServiceInstance } from "@modules/business/business.service";
import { pickInputsListingSpecs, type InputsActivityCategory } from "@modules/supply/listing-specs";
import type {
  CreateInputsListingSchemaType,
  CreateProductListingSchemaType,
  CreateSupplierListingSchemaType,
  SupplierListingMineQuerySchemaType,
  UpdateInputsListingSchemaType,
  UpdateProductListingSchemaType,
  UpdateSupplierListingSchemaType,
} from "@modules/supply/supplier-listing.dto";

type ListingTable = typeof productSupplierListings | typeof inputsSupplierListings;
type MediaTable = typeof productSupplierListingMedia | typeof inputsSupplierListingMedia;

function stack(kind: BusinessKind): { listings: ListingTable; media: MediaTable } {
  return kind === "PRODUCT"
    ? { listings: productSupplierListings, media: productSupplierListingMedia }
    : { listings: inputsSupplierListings, media: inputsSupplierListingMedia };
}

function commerceColumns(
  data: CreateSupplierListingSchemaType | UpdateSupplierListingSchemaType,
  partial = false,
) {
  return {
    title: data.title,
    description: data.description,
    categoryId: data.categoryId === undefined && partial ? undefined : (data.categoryId ?? null),
    unit: data.unit,
    basePrice: data.basePrice !== undefined ? toDecimalString(data.basePrice) : undefined,
    priceUnit: data.priceUnit === undefined && partial ? undefined : (data.priceUnit ?? null),
    minOrderQty: data.minOrderQty !== undefined ? toDecimalString(data.minOrderQty) : undefined,
    minOrderUnit: data.minOrderUnit === undefined && partial ? undefined : (data.minOrderUnit ?? null),
    capacityNotes: data.capacityNotes,
    capacityAmount: data.capacityAmount !== undefined ? toDecimalString(data.capacityAmount) : undefined,
    capacityUnit: data.capacityUnit === undefined && partial ? undefined : (data.capacityUnit ?? null),
    capacityPeriod: data.capacityPeriod === undefined && partial ? undefined : (data.capacityPeriod ?? null),
  };
}

export class SupplierListingService {
  constructor(private readonly db: DBService) {}

  async listMine(userId: number, kind: BusinessKind, query: SupplierListingMineQuerySchemaType) {
    const parent = await this.requireOwnedBusiness(userId);
    await businessServiceInstance.requireActiveChild(kind, parent.id);
    const { listings } = stack(kind);
    const { page, limit, status } = query;
    const where = and(
      eq(listings.businessId, parent.id),
      isNull(listings.deletedAt),
      status ? eq(listings.status, status) : undefined,
    );

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance.select().from(listings).where(where).orderBy(desc(listings.createdAt)).limit(limit).offset(page * limit),
      this.db.instance.select({ total: count() }).from(listings).where(where),
    ]);

    return { data: await this.packList(kind, rows), pagination: buildPagePagination(page, limit, total) };
  }

  async listPublic(kind: BusinessKind, businessId: number) {
    const { listings } = stack(kind);
    const rows = await this.db.instance
      .select()
      .from(listings)
      .where(and(eq(listings.businessId, businessId), eq(listings.status, "ACTIVE"), isNull(listings.deletedAt)))
      .orderBy(desc(listings.publishedAt), desc(listings.id));
    return this.packList(kind, rows);
  }

  async listPublicPreviews(kind: BusinessKind, businessIds: number[], perBusiness = 3) {
    const empty = {
      previews: new Map<number, Awaited<ReturnType<SupplierListingService["packList"]>>>(),
      counts: new Map<number, number>(),
    };
    if (businessIds.length === 0) return empty;
    const { listings } = stack(kind);
    const rows = await this.db.instance
      .select()
      .from(listings)
      .where(and(inArray(listings.businessId, businessIds), eq(listings.status, "ACTIVE"), isNull(listings.deletedAt)))
      .orderBy(desc(listings.publishedAt), desc(listings.id));
    const packed = await this.packList(kind, rows);
    const grouped = new Map<number, typeof packed>();
    for (const item of packed) {
      const list = grouped.get(item.businessId) ?? [];
      list.push(item);
      grouped.set(item.businessId, list);
    }
    const previews = new Map<number, typeof packed>();
    const counts = new Map<number, number>();
    for (const id of businessIds) {
      const all = grouped.get(id) ?? [];
      counts.set(id, all.length);
      previews.set(id, all.slice(0, perBusiness));
    }
    return { previews, counts };
  }

  async getPublic(kind: BusinessKind, id: number) {
    const { listings } = stack(kind);
    const [row] = await this.db.instance
      .select()
      .from(listings)
      .where(and(eq(listings.id, id), eq(listings.status, "ACTIVE"), isNull(listings.deletedAt)))
      .limit(1);
    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    await businessServiceInstance.requireActiveChild(kind, row.businessId);
    const packed = await this.packList(kind, [row]);
    return packed[0];
  }

  async create(userId: number, kind: BusinessKind, data: CreateSupplierListingSchemaType, mediaPaths: string[]) {
    const parent = await this.requireOwnedBusiness(userId);
    await businessServiceInstance.requireActiveChild(kind, parent.id);
    if (mediaPaths.length < 1) throw new AppError("حداقل یک تصویر الزامی است.", 400);

    const commerce = commerceColumns(data);
    const insertedId =
      kind === "PRODUCT"
        ? await this.insertProduct(parent.id, data as CreateProductListingSchemaType, commerce)
        : await this.insertInputs(parent.id, data as CreateInputsListingSchemaType, commerce);

    await this.replaceMedia(kind, insertedId, mediaPaths);
    return this.getMine(userId, kind, insertedId);
  }

  async update(userId: number, kind: BusinessKind, id: number, data: UpdateSupplierListingSchemaType, mediaPaths?: string[]) {
    const existing = await this.requireOwnedListing(userId, kind, id);
    if (kind === "PRODUCT") {
      const payload = patchPayload({
        ...commerceColumns(data, true),
        ...this.productExtra(data as UpdateProductListingSchemaType, true),
        status: data.status,
      });
      if (Object.keys(payload).length > 0) {
        await this.db.instance.update(productSupplierListings).set(payload).where(eq(productSupplierListings.id, existing.id));
      }
    } else {
      const current = existing as typeof inputsSupplierListings.$inferSelect;
      const payload = patchPayload({
        ...commerceColumns(data, true),
        ...this.inputsExtra(data as UpdateInputsListingSchemaType, current.activityCategory, true),
        status: data.status,
      });
      if (Object.keys(payload).length > 0) {
        await this.db.instance.update(inputsSupplierListings).set(payload).where(eq(inputsSupplierListings.id, existing.id));
      }
    }
    if (data.keptMediaIds !== undefined || mediaPaths !== undefined) {
      await this.mergeMedia(kind, existing.id, data.keptMediaIds ?? [], mediaPaths ?? []);
    }
    return this.getMine(userId, kind, id);
  }

  async remove(userId: number, kind: BusinessKind, id: number) {
    const existing = await this.requireOwnedListing(userId, kind, id);
    const { listings } = stack(kind);
    await this.db.instance.update(listings).set({ deletedAt: new Date(), status: "INACTIVE" }).where(eq(listings.id, existing.id));
    return { id, deleted: true };
  }

  async getMine(userId: number, kind: BusinessKind, id: number) {
    const row = await this.requireOwnedListing(userId, kind, id);
    const packed = await this.packList(kind, [row]);
    return packed[0];
  }

  private async insertProduct(
    businessId: number,
    data: CreateProductListingSchemaType,
    commerce: ReturnType<typeof commerceColumns>,
  ) {
    const extra = this.productExtra(data, false);
    const [inserted] = await this.db.instance
      .insert(productSupplierListings)
      .values({
        businessId,
        title: data.title,
        description: commerce.description ?? null,
        categoryId: commerce.categoryId ?? null,
        unit: data.unit,
        basePrice: commerce.basePrice ?? null,
        priceUnit: commerce.priceUnit ?? null,
        minOrderQty: commerce.minOrderQty ?? null,
        minOrderUnit: commerce.minOrderUnit ?? null,
        capacityNotes: commerce.capacityNotes ?? null,
        capacityAmount: commerce.capacityAmount ?? null,
        capacityUnit: commerce.capacityUnit ?? null,
        capacityPeriod: commerce.capacityPeriod ?? null,
        seasonalityNotes: extra.seasonalityNotes ?? null,
        packagingNotes: extra.packagingNotes ?? null,
        variety: extra.variety ?? null,
        grade: extra.grade ?? null,
        originRegion: extra.originRegion ?? null,
        moistureNotes: extra.moistureNotes ?? null,
        status: "ACTIVE",
        publishedAt: new Date(),
      })
      .$returningId();
    return inserted.id;
  }

  private async insertInputs(
    businessId: number,
    data: CreateInputsListingSchemaType,
    commerce: ReturnType<typeof commerceColumns>,
  ) {
    const extra = this.inputsExtra(data, data.activityCategory, false);
    const [inserted] = await this.db.instance
      .insert(inputsSupplierListings)
      .values({
        businessId,
        title: data.title,
        description: commerce.description ?? null,
        categoryId: commerce.categoryId ?? null,
        unit: data.unit,
        basePrice: commerce.basePrice ?? null,
        priceUnit: commerce.priceUnit ?? null,
        minOrderQty: commerce.minOrderQty ?? null,
        minOrderUnit: commerce.minOrderUnit ?? null,
        capacityNotes: commerce.capacityNotes ?? null,
        capacityAmount: commerce.capacityAmount ?? null,
        capacityUnit: commerce.capacityUnit ?? null,
        capacityPeriod: commerce.capacityPeriod ?? null,
        activityCategory: extra.activityCategory ?? data.activityCategory,
        brand: extra.brand ?? null,
        originType: extra.originType ?? null,
        itemCondition: extra.itemCondition ?? null,
        packSize: extra.packSize ?? null,
        specs: extra.specs ?? {},
        status: "ACTIVE",
        publishedAt: new Date(),
      })
      .$returningId();
    return inserted.id;
  }

  private productExtra(data: CreateProductListingSchemaType | UpdateProductListingSchemaType, partial: boolean) {
    return {
      variety: data.variety,
      grade: data.grade,
      originRegion: data.originRegion,
      moistureNotes: data.moistureNotes,
      seasonalityNotes: data.seasonalityNotes,
      packagingNotes: data.packagingNotes,
      ...(partial ? {} : {}),
    };
  }

  private inputsExtra(
    data: CreateInputsListingSchemaType | UpdateInputsListingSchemaType,
    fallbackActivity: InputsActivityCategory,
    partial: boolean,
  ) {
    const activity = (data.activityCategory ?? fallbackActivity) as InputsActivityCategory;
    return {
      activityCategory: data.activityCategory === undefined && partial ? undefined : activity,
      brand: data.brand,
      originType: data.originType === undefined && partial ? undefined : (data.originType ?? null),
      itemCondition: data.itemCondition === undefined && partial ? undefined : (data.itemCondition ?? null),
      packSize: data.packSize,
      specs:
        data.specs === undefined && partial
          ? undefined
          : pickInputsListingSpecs(activity, (data.specs ?? {}) as Record<string, unknown>),
    };
  }

  private async replaceMedia(kind: BusinessKind, listingId: number, paths: string[]) {
    const { media } = stack(kind);
    await this.db.instance.update(media).set({ deletedAt: new Date() }).where(eq(media.listingId, listingId));
    if (paths.length === 0) return;
    await this.db.instance.insert(media).values(paths.map((filePath, sortOrder) => ({ listingId, filePath, sortOrder, mediaKind: "IMAGE" as const })));
  }

  private async mergeMedia(kind: BusinessKind, listingId: number, keptIds: number[], newPaths: string[]) {
    const { media } = stack(kind);
    const existing = await this.db.instance
      .select({ id: media.id })
      .from(media)
      .where(and(eq(media.listingId, listingId), isNull(media.deletedAt)));
    const keep = new Set(keptIds);
    const toDelete = existing.filter((row) => !keep.has(row.id)).map((row) => row.id);
    if (toDelete.length > 0) {
      await this.db.instance.update(media).set({ deletedAt: new Date() }).where(inArray(media.id, toDelete));
    }
    if (newPaths.length > 0) {
      const start = existing.length - toDelete.length;
      await this.db.instance
        .insert(media)
        .values(newPaths.map((filePath, index) => ({ listingId, filePath, sortOrder: start + index, mediaKind: "IMAGE" as const })));
    }
  }

  private async packList(kind: BusinessKind, rows: Array<{ id: number }>) {
    const { media } = stack(kind);
    const ids = rows.map((r) => r.id);
    const mediaRows =
      ids.length === 0
        ? []
        : await this.db.instance
            .select()
            .from(media)
            .where(and(inArray(media.listingId, ids), isNull(media.deletedAt)))
            .orderBy(asc(media.sortOrder));
    const byListing = new Map<number, typeof mediaRows>();
    for (const item of mediaRows) {
      const list = byListing.get(item.listingId) ?? [];
      list.push(item);
      byListing.set(item.listingId, list);
    }
    return rows.map((row) => ({
      ...row,
      media: byListing.get(row.id) ?? [],
      coverImage: byListing.get(row.id)?.[0]?.filePath ?? null,
      kind: "SUPPLIER_CATALOG" as const,
      priceOnRequest: (row as { basePrice?: string | number | null }).basePrice == null,
    }));
  }

  private async requireOwnedBusiness(userId: number) {
    const parent = await businessServiceInstance.findParentByOwner(userId);
    if (!parent) throw new AppError("کسب‌وکاری ثبت نشده است.", 404);
    if (parent.status === "SUSPENDED") throw new AppError("این کسب‌وکار مسدود است.", 403);
    return parent;
  }

  private async requireOwnedListing(userId: number, kind: BusinessKind, id: number) {
    const parent = await this.requireOwnedBusiness(userId);
    const { listings } = stack(kind);
    const [row] = await this.db.instance
      .select()
      .from(listings)
      .where(and(eq(listings.id, id), eq(listings.businessId, parent.id), isNull(listings.deletedAt)))
      .limit(1);
    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return row;
  }
}

export const supplierListingServiceInstance = new SupplierListingService(dbServiceInstance);
