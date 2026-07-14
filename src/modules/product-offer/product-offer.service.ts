import { and, asc, eq, isNull } from "drizzle-orm";

import { catalogProducts, productOffers } from "@/config";
import { ErrorDefinitions, patchPayload, toDecimalString } from "@/common";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { businessServiceInstance } from "@modules/business";

import type {
  CreateProductOfferSchemaType,
  UpdateProductOfferSchemaType,
} from "@modules/product-offer/product-offer.dto";

export class ProductOfferService {
  constructor(private readonly db: DBService) {}

  async listMine(userId: number) {
    const business = await businessServiceInstance.getActiveSupplierBusinessForOwner(userId);
    if (!business) {
      throw new AppError("کسب‌وکار فعال تامین‌کننده یافت نشد.", 403);
    }

    const rows = await this.db.instance
      .select({
        id: productOffers.id,
        businessId: productOffers.businessId,
        catalogProductId: productOffers.catalogProductId,
        title: productOffers.title,
        description: productOffers.description,
        price: productOffers.price,
        unit: productOffers.unit,
        quantityAvailable: productOffers.quantityAvailable,
        minOrderQty: productOffers.minOrderQty,
        status: productOffers.status,
        createdAt: productOffers.createdAt,
        updatedAt: productOffers.updatedAt,
        catalogSlug: catalogProducts.slug,
        catalogName: catalogProducts.name,
        catalogDefaultUnit: catalogProducts.defaultUnit,
      })
      .from(productOffers)
      .innerJoin(catalogProducts, eq(productOffers.catalogProductId, catalogProducts.id))
      .where(and(eq(productOffers.businessId, business.id), isNull(productOffers.deletedAt)))
      .orderBy(asc(catalogProducts.sortOrder));

    return rows.map(this.mapOfferRow);
  }

  async create(userId: number, data: CreateProductOfferSchemaType) {
    const business = await businessServiceInstance.getActiveSupplierBusinessForOwner(userId);
    if (!business) {
      throw new AppError("کسب‌وکار فعال تامین‌کننده یافت نشد.", 403);
    }

    await this.assertCatalogProductActive(data.catalogProductId);

    const [existing] = await this.db.instance
      .select({ id: productOffers.id })
      .from(productOffers)
      .where(
        and(
          eq(productOffers.businessId, business.id),
          eq(productOffers.catalogProductId, data.catalogProductId),
          isNull(productOffers.deletedAt),
        ),
      )
      .limit(1);

    if (existing) {
      throw new AppError("پیشنهاد برای این محصول قبلاً ثبت شده است.", 409);
    }

    const [catalog] = await this.db.instance
      .select({ name: catalogProducts.name })
      .from(catalogProducts)
      .where(eq(catalogProducts.id, data.catalogProductId))
      .limit(1);

    const [inserted] = await this.db.instance
      .insert(productOffers)
      .values({
        businessId: business.id,
        catalogProductId: data.catalogProductId,
        title: data.title?.trim() || catalog?.name || null,
        description: data.description ?? null,
        price: toDecimalString(data.price)!,
        unit: data.unit,
        quantityAvailable: toDecimalString(data.quantityAvailable ?? data.qty) ?? null,
        minOrderQty: toDecimalString(data.minOrderQty ?? data.minOrder) ?? null,
        status: "ACTIVE",
      })
      .$returningId();

    return this.findOwned(inserted.id, business.id);
  }

  async update(userId: number, id: number, data: UpdateProductOfferSchemaType) {
    const business = await businessServiceInstance.getActiveSupplierBusinessForOwner(userId);
    if (!business) {
      throw new AppError("کسب‌وکار فعال تامین‌کننده یافت نشد.", 403);
    }

    await this.findOwned(id, business.id);

    if (data.catalogProductId !== undefined) {
      await this.assertCatalogProductActive(data.catalogProductId);
    }

    const payload: Record<string, unknown> = patchPayload({
      catalogProductId: data.catalogProductId,
      title: data.title,
      description: data.description,
      unit: data.unit,
      status: data.status,
    });

    if (data.price !== undefined) payload.price = toDecimalString(data.price);
    const qty = data.quantityAvailable ?? data.qty;
    const minOrder = data.minOrderQty ?? data.minOrder;
    if (qty !== undefined) payload.quantityAvailable = toDecimalString(qty);
    if (minOrder !== undefined) payload.minOrderQty = toDecimalString(minOrder);

    if (Object.keys(payload).length > 0) {
      await this.db.instance.update(productOffers).set(payload).where(eq(productOffers.id, id));
    }

    return this.findOwned(id, business.id);
  }

  async remove(userId: number, id: number) {
    const business = await businessServiceInstance.getActiveSupplierBusinessForOwner(userId);
    if (!business) {
      throw new AppError("کسب‌وکار فعال تامین‌کننده یافت نشد.", 403);
    }

    await this.findOwned(id, business.id);
    await this.db.instance.update(productOffers).set({ deletedAt: new Date(), status: "INACTIVE" }).where(eq(productOffers.id, id));
    return { id, deleted: true };
  }

  private async findOwned(id: number, businessId: number) {
    const [row] = await this.db.instance
      .select({
        id: productOffers.id,
        businessId: productOffers.businessId,
        catalogProductId: productOffers.catalogProductId,
        title: productOffers.title,
        description: productOffers.description,
        price: productOffers.price,
        unit: productOffers.unit,
        quantityAvailable: productOffers.quantityAvailable,
        minOrderQty: productOffers.minOrderQty,
        status: productOffers.status,
        createdAt: productOffers.createdAt,
        updatedAt: productOffers.updatedAt,
        catalogSlug: catalogProducts.slug,
        catalogName: catalogProducts.name,
        catalogDefaultUnit: catalogProducts.defaultUnit,
      })
      .from(productOffers)
      .innerJoin(catalogProducts, eq(productOffers.catalogProductId, catalogProducts.id))
      .where(
        and(eq(productOffers.id, id), eq(productOffers.businessId, businessId), isNull(productOffers.deletedAt)),
      )
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return this.mapOfferRow(row);
  }

  private mapOfferRow = (row: {
    id: number;
    businessId: number;
    catalogProductId: number;
    title: string | null;
    description: string | null;
    price: string;
    unit: (typeof productOffers.$inferSelect)["unit"];
    quantityAvailable: string | null;
    minOrderQty: string | null;
    status: (typeof productOffers.$inferSelect)["status"];
    createdAt: Date;
    updatedAt: Date;
    catalogSlug: string;
    catalogName: string;
    catalogDefaultUnit: (typeof catalogProducts.$inferSelect)["defaultUnit"];
  }) => ({
    id: row.id,
    businessId: row.businessId,
    catalogProductId: row.catalogProductId,
    title: row.title,
    description: row.description,
    price: row.price,
    unit: row.unit,
    quantityAvailable: row.quantityAvailable,
    minOrderQty: row.minOrderQty,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    catalogProduct: {
      id: row.catalogProductId,
      slug: row.catalogSlug,
      name: row.catalogName,
      defaultUnit: row.catalogDefaultUnit,
    },
  });

  private async assertCatalogProductActive(catalogProductId: number) {
    const [row] = await this.db.instance
      .select({ id: catalogProducts.id })
      .from(catalogProducts)
      .where(and(eq(catalogProducts.id, catalogProductId), eq(catalogProducts.isActive, true)))
      .limit(1);

    if (!row) throw new AppError("محصول کاتالوگ یافت نشد.", 404);
  }
}

export const productOfferServiceInstance = new ProductOfferService(dbServiceInstance);
