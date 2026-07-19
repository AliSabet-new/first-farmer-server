import type { AnyColumn } from "drizzle-orm";
import { and, asc, count, desc, eq, isNull, like, or } from "drizzle-orm";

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
        ...row,
        ownerName: [row.ownerFirstName, row.ownerLastName].filter(Boolean).join(" ") || null,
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
          createdAt: businessEquipmentOfferings.createdAt,
        })
        .from(businessEquipmentOfferings)
        .where(and(eq(businessEquipmentOfferings.businessId, id), isNull(businessEquipmentOfferings.deletedAt)))
        .orderBy(desc(businessEquipmentOfferings.createdAt)),
    ]);

    return {
      ...row.profile,
      ownerPhone: row.ownerPhone,
      ownerName: [row.ownerFirstName, row.ownerLastName].filter(Boolean).join(" ") || null,
      types,
      equipmentOfferings,
      equipmentCount: equipmentOfferings.length,
    };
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
    const { search, status } = query;

    return and(
      isNull(businessProfiles.deletedAt),
      status ? eq(businessProfiles.status, status) : undefined,
      search
        ? or(like(businessProfiles.name, `%${search}%`), like(businessProfiles.slug, `%${search}%`))
        : undefined,
    );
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
