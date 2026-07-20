import type { AnyColumn } from "drizzle-orm";
import { and, asc, count, desc, eq, isNull, like, or, sql } from "drizzle-orm";

import {
  businessEquipmentOfferings,
  businessProfiles,
  businessTypeMembers,
  businessTypes,
  users,
} from "@/config";
import { createError, Errors } from "@/common";
import { DBService, dbServiceInstance } from "@/core";

import { AdminUtils } from "@modules/admin/admin.utils";
import { enrichListingPromotion } from "@modules/listing-promotion/listing-promotion.utils";
import type {
  AdminBusinessEquipmentBodyType,
  AdminBusinessListQueryType,
  AdminBusinessStatusBodyType,
} from "@modules/admin/businesses/admin-business.dto";

const SORT_MAP: Record<string, AnyColumn> = {
  createdAt: businessProfiles.createdAt,
  id: businessProfiles.id,
  name: businessProfiles.name,
  status: businessProfiles.status,
};

export class AdminBusinessService {
  constructor(private readonly db: DBService) {}

  async find(query: AdminBusinessListQueryType) {
    const { page, limit, sort, order } = query;
    const where = this.buildFilters(query);
    const orderBy = order === "asc" ? asc(SORT_MAP[sort]) : desc(SORT_MAP[sort]);

    const [data, [{ total }]] = await Promise.all([
      this.db.instance
        .select({
          id: businessProfiles.id,
          ownerUserId: businessProfiles.ownerUserId,
          name: businessProfiles.name,
          slug: businessProfiles.slug,
          status: businessProfiles.status,
          contactPhone: businessProfiles.contactPhone,
          provinceId: businessProfiles.provinceId,
          cityId: businessProfiles.cityId,
          equipmentCapabilities: businessProfiles.equipmentCapabilities,
          promotionTier: businessProfiles.promotionTier,
          promotionUntil: businessProfiles.promotionUntil,
          promotionDiscountPercent: businessProfiles.promotionDiscountPercent,
          publishedAt: businessProfiles.publishedAt,
          createdAt: businessProfiles.createdAt,
          ownerPhone: users.phone,
          ownerFirstName: users.firstName,
          ownerLastName: users.lastName,
        })
        .from(businessProfiles)
        .leftJoin(users, eq(businessProfiles.ownerUserId, users.id))
        .where(where)
        .orderBy(orderBy)
        .limit(limit)
        .offset(page * limit),
      this.db.instance.select({ total: count() }).from(businessProfiles).where(where),
    ]);

    return {
      data: data.map((row) => ({
        ...enrichListingPromotion(row),
        ownerName: [row.ownerFirstName, row.ownerLastName].filter(Boolean).join(" ") || null,
        applicationCategory: this.resolveCategory(row.equipmentCapabilities),
      })),
      pagination: AdminUtils.buildPagination(page, limit, total),
    };
  }

  async findOne(id: number) {
    const [row] = await this.db.instance
      .select({
        profile: businessProfiles,
        ownerPhone: users.phone,
        ownerFirstName: users.firstName,
        ownerLastName: users.lastName,
      })
      .from(businessProfiles)
      .leftJoin(users, eq(businessProfiles.ownerUserId, users.id))
      .where(and(eq(businessProfiles.id, id), isNull(businessProfiles.deletedAt)))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);

    const [types, equipmentOfferings] = await Promise.all([
      this.db.instance
        .select({
          id: businessTypes.id,
          slug: businessTypes.slug,
          name: businessTypes.name,
        })
        .from(businessTypeMembers)
        .innerJoin(businessTypes, eq(businessTypeMembers.typeId, businessTypes.id))
        .where(eq(businessTypeMembers.businessId, id)),
      this.db.instance
        .select({
          id: businessEquipmentOfferings.id,
          equipmentKind: businessEquipmentOfferings.equipmentKind,
          title: businessEquipmentOfferings.title,
          status: businessEquipmentOfferings.status,
          isAvailable: businessEquipmentOfferings.isAvailable,
          priceRate: businessEquipmentOfferings.priceRate,
          pricingBasis: businessEquipmentOfferings.pricingBasis,
          latitude: businessEquipmentOfferings.latitude,
          longitude: businessEquipmentOfferings.longitude,
          promotionTier: businessEquipmentOfferings.promotionTier,
          promotionUntil: businessEquipmentOfferings.promotionUntil,
          promotionDiscountPercent: businessEquipmentOfferings.promotionDiscountPercent,
          publishedAt: businessEquipmentOfferings.publishedAt,
          createdAt: businessEquipmentOfferings.createdAt,
        })
        .from(businessEquipmentOfferings)
        .where(and(eq(businessEquipmentOfferings.businessId, id), isNull(businessEquipmentOfferings.deletedAt)))
        .orderBy(desc(businessEquipmentOfferings.createdAt)),
    ]);

    return enrichListingPromotion({
      ...row.profile,
      ownerPhone: row.ownerPhone,
      ownerName: [row.ownerFirstName, row.ownerLastName].filter(Boolean).join(" ") || null,
      types,
      equipmentOfferings: equipmentOfferings.map((item) => enrichListingPromotion(item)),
      equipmentCount: equipmentOfferings.length,
      applicationCategory: this.resolveCategory(row.profile.equipmentCapabilities),
    });
  }

  async updateStatus(id: number, data: AdminBusinessStatusBodyType) {
    await this.assertExists(id);
    await this.db.instance.update(businessProfiles).set({ status: data.status }).where(eq(businessProfiles.id, id));
    return this.findOne(id);
  }

  async updateEquipment(
    businessId: number,
    equipmentId: number,
    data: AdminBusinessEquipmentBodyType,
  ) {
    await this.assertEquipmentExists(businessId, equipmentId);
    const status = data.status;
    await this.db.instance
      .update(businessEquipmentOfferings)
      .set({
        status,
        isAvailable:
          status === "INACTIVE" ? false : data.isAvailable,
      })
      .where(
        and(
          eq(businessEquipmentOfferings.id, equipmentId),
          eq(businessEquipmentOfferings.businessId, businessId),
          isNull(businessEquipmentOfferings.deletedAt),
        ),
      );
    return this.findOne(businessId);
  }

  async deleteEquipment(businessId: number, equipmentId: number) {
    await this.assertEquipmentExists(businessId, equipmentId);
    await this.db.instance
      .update(businessEquipmentOfferings)
      .set({
        status: "INACTIVE",
        isAvailable: false,
        deletedAt: new Date(),
      })
      .where(
        and(
          eq(businessEquipmentOfferings.id, equipmentId),
          eq(businessEquipmentOfferings.businessId, businessId),
        ),
      );
    return { id: equipmentId, deleted: true };
  }

  private buildFilters(query: AdminBusinessListQueryType) {
    const { search, status, applicationCategory } = query;

    return and(
      isNull(businessProfiles.deletedAt),
      status ? eq(businessProfiles.status, status) : undefined,
      applicationCategory === "DRONE"
        ? sql`JSON_CONTAINS(COALESCE(${businessProfiles.equipmentCapabilities}, JSON_ARRAY()), '"DRONE"')`
        : applicationCategory === "COMBINE"
          ? sql`JSON_CONTAINS(COALESCE(${businessProfiles.equipmentCapabilities}, JSON_ARRAY()), '"COMBINE"')`
          : applicationCategory === "SUPPLIER"
            ? and(
                sql`NOT JSON_CONTAINS(COALESCE(${businessProfiles.equipmentCapabilities}, JSON_ARRAY()), '"DRONE"')`,
                sql`NOT JSON_CONTAINS(COALESCE(${businessProfiles.equipmentCapabilities}, JSON_ARRAY()), '"COMBINE"')`,
              )
            : undefined,
      search
        ? or(like(businessProfiles.name, `%${search}%`), like(businessProfiles.slug, `%${search}%`))
        : undefined,
    );
  }

  private resolveCategory(capabilities: unknown): "SUPPLIER" | "DRONE" | "COMBINE" {
    const caps = Array.isArray(capabilities)
      ? capabilities.filter((item): item is "DRONE" | "COMBINE" => item === "DRONE" || item === "COMBINE")
      : [];
    if (caps.includes("DRONE") && caps.includes("COMBINE")) return "DRONE";
    if (caps.includes("DRONE")) return "DRONE";
    if (caps.includes("COMBINE")) return "COMBINE";
    return "SUPPLIER";
  }

  async listEquipment(query: AdminBusinessListQueryType) {
    const { page, limit, search } = query;
    const where = and(
      isNull(businessEquipmentOfferings.deletedAt),
      isNull(businessProfiles.deletedAt),
      search
        ? or(
            like(businessEquipmentOfferings.title, `%${search}%`),
            like(businessProfiles.name, `%${search}%`),
          )
        : undefined,
    );

    const [data, [{ total }]] = await Promise.all([
      this.db.instance
        .select({
          id: businessEquipmentOfferings.id,
          businessId: businessEquipmentOfferings.businessId,
          title: businessEquipmentOfferings.title,
          equipmentKind: businessEquipmentOfferings.equipmentKind,
          status: businessEquipmentOfferings.status,
          isAvailable: businessEquipmentOfferings.isAvailable,
          priceRate: businessEquipmentOfferings.priceRate,
          promotionTier: businessEquipmentOfferings.promotionTier,
          promotionUntil: businessEquipmentOfferings.promotionUntil,
          promotionDiscountPercent: businessEquipmentOfferings.promotionDiscountPercent,
          publishedAt: businessEquipmentOfferings.publishedAt,
          createdAt: businessEquipmentOfferings.createdAt,
          businessName: businessProfiles.name,
          businessSlug: businessProfiles.slug,
        })
        .from(businessEquipmentOfferings)
        .innerJoin(businessProfiles, eq(businessEquipmentOfferings.businessId, businessProfiles.id))
        .where(where)
        .orderBy(desc(businessEquipmentOfferings.createdAt))
        .limit(limit)
        .offset(page * limit),
      this.db.instance
        .select({ total: count() })
        .from(businessEquipmentOfferings)
        .innerJoin(businessProfiles, eq(businessEquipmentOfferings.businessId, businessProfiles.id))
        .where(where),
    ]);

    return {
      data: data.map((row) => enrichListingPromotion(row)),
      pagination: AdminUtils.buildPagination(page, limit, total),
    };
  }

  async updateEquipmentById(equipmentId: number, body: AdminBusinessEquipmentBodyType) {
    const [row] = await this.db.instance
      .select({
        id: businessEquipmentOfferings.id,
        businessId: businessEquipmentOfferings.businessId,
      })
      .from(businessEquipmentOfferings)
      .where(and(eq(businessEquipmentOfferings.id, equipmentId), isNull(businessEquipmentOfferings.deletedAt)))
      .limit(1);
    if (!row) throw createError(Errors.NotFound);
    return this.updateEquipment(row.businessId, equipmentId, body);
  }

  async deleteEquipmentById(equipmentId: number) {
    const [row] = await this.db.instance
      .select({
        id: businessEquipmentOfferings.id,
        businessId: businessEquipmentOfferings.businessId,
      })
      .from(businessEquipmentOfferings)
      .where(and(eq(businessEquipmentOfferings.id, equipmentId), isNull(businessEquipmentOfferings.deletedAt)))
      .limit(1);
    if (!row) throw createError(Errors.NotFound);
    return this.deleteEquipment(row.businessId, equipmentId);
  }

  private async assertExists(id: number) {
    const [row] = await this.db.instance
      .select({ id: businessProfiles.id })
      .from(businessProfiles)
      .where(and(eq(businessProfiles.id, id), isNull(businessProfiles.deletedAt)))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);
  }

  private async assertEquipmentExists(businessId: number, equipmentId: number) {
    const [row] = await this.db.instance
      .select({ id: businessEquipmentOfferings.id })
      .from(businessEquipmentOfferings)
      .where(
        and(
          eq(businessEquipmentOfferings.id, equipmentId),
          eq(businessEquipmentOfferings.businessId, businessId),
          isNull(businessEquipmentOfferings.deletedAt),
        ),
      )
      .limit(1);

    if (!row) throw createError(Errors.NotFound);
  }
}

export const adminBusinessService = new AdminBusinessService(dbServiceInstance);
