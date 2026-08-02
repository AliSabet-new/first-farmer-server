import { and, asc, eq, isNull } from "drizzle-orm";

import { businessCoworkers, businessProfiles } from "@/config";
import { ErrorDefinitions, toPublicStoragePath } from "@/common";
import { AppError, DBService, dbServiceInstance } from "@/core";

import type {
  CreateBusinessCoworkerSchemaType,
  UpdateBusinessCoworkerSchemaType,
} from "@modules/business-coworker/business-coworker.dto";

const mapCoworker = (row: typeof businessCoworkers.$inferSelect) => ({
  id: row.id,
  businessId: row.businessId,
  name: row.name,
  phone: row.phone,
  specialty: row.specialty,
  description: row.description,
  avatarPath: row.avatarPath,
  avatarUrl: toPublicStoragePath(row.avatarPath) ?? row.avatarPath,
  displayOrder: row.displayOrder,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});

export class BusinessCoworkerService {
  constructor(private readonly db: DBService) {}

  private async assertOwnedBusiness(userId: number, businessId: number) {
    const [row] = await this.db.instance
      .select({ id: businessProfiles.id })
      .from(businessProfiles)
      .where(
        and(
          eq(businessProfiles.id, businessId),
          eq(businessProfiles.ownerUserId, userId),
          isNull(businessProfiles.deletedAt),
        ),
      )
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return row;
  }

  private async assertActiveBusiness(businessId: number) {
    const [row] = await this.db.instance
      .select({ id: businessProfiles.id, status: businessProfiles.status })
      .from(businessProfiles)
      .where(and(eq(businessProfiles.id, businessId), isNull(businessProfiles.deletedAt)))
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    if (row.status !== "ACTIVE") throw new AppError("این فروشگاه در دسترس نیست.", 400);
    return row;
  }

  async listPublic(businessId: number) {
    await this.assertActiveBusiness(businessId);
    return this.listByBusinessId(businessId);
  }

  async listMine(userId: number, businessId: number) {
    await this.assertOwnedBusiness(userId, businessId);
    return this.listByBusinessId(businessId);
  }

  private async listByBusinessId(businessId: number) {
    const rows = await this.db.instance
      .select()
      .from(businessCoworkers)
      .where(and(eq(businessCoworkers.businessId, businessId), isNull(businessCoworkers.deletedAt)))
      .orderBy(asc(businessCoworkers.displayOrder), asc(businessCoworkers.id));

    return rows.map(mapCoworker);
  }

  async create(
    userId: number,
    businessId: number,
    data: CreateBusinessCoworkerSchemaType,
    avatarPath: string | null,
  ) {
    await this.assertOwnedBusiness(userId, businessId);

    const [inserted] = await this.db.instance
      .insert(businessCoworkers)
      .values({
        businessId,
        name: data.name,
        phone: data.phone ?? null,
        specialty: data.specialty ?? null,
        description: data.description ?? null,
        avatarPath,
        displayOrder: data.displayOrder ?? 0,
      })
      .$returningId();

    const [row] = await this.db.instance
      .select()
      .from(businessCoworkers)
      .where(eq(businessCoworkers.id, inserted.id))
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Http.Internal);
    return mapCoworker(row);
  }

  async update(
    userId: number,
    businessId: number,
    coworkerId: number,
    data: UpdateBusinessCoworkerSchemaType,
    avatarPath: string | null | undefined,
  ) {
    await this.assertOwnedBusiness(userId, businessId);

    const [existing] = await this.db.instance
      .select()
      .from(businessCoworkers)
      .where(
        and(
          eq(businessCoworkers.id, coworkerId),
          eq(businessCoworkers.businessId, businessId),
          isNull(businessCoworkers.deletedAt),
        ),
      )
      .limit(1);

    if (!existing) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const patch: Partial<typeof businessCoworkers.$inferInsert> = {};
    if (data.name !== undefined) patch.name = data.name;
    if (data.phone !== undefined) patch.phone = data.phone ?? null;
    if (data.specialty !== undefined) patch.specialty = data.specialty ?? null;
    if (data.description !== undefined) patch.description = data.description ?? null;
    if (data.displayOrder !== undefined) patch.displayOrder = data.displayOrder;
    if (data.clearAvatar) patch.avatarPath = null;
    else if (avatarPath !== undefined) patch.avatarPath = avatarPath;

    if (Object.keys(patch).length > 0) {
      await this.db.instance
        .update(businessCoworkers)
        .set(patch)
        .where(eq(businessCoworkers.id, coworkerId));
    }

    const [row] = await this.db.instance
      .select()
      .from(businessCoworkers)
      .where(eq(businessCoworkers.id, coworkerId))
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Http.Internal);
    return mapCoworker(row);
  }

  async remove(userId: number, businessId: number, coworkerId: number) {
    await this.assertOwnedBusiness(userId, businessId);

    const [existing] = await this.db.instance
      .select({ id: businessCoworkers.id })
      .from(businessCoworkers)
      .where(
        and(
          eq(businessCoworkers.id, coworkerId),
          eq(businessCoworkers.businessId, businessId),
          isNull(businessCoworkers.deletedAt),
        ),
      )
      .limit(1);

    if (!existing) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    await this.db.instance
      .update(businessCoworkers)
      .set({ deletedAt: new Date() })
      .where(eq(businessCoworkers.id, coworkerId));

    return { removed: true as const };
  }
}

export const businessCoworkerServiceInstance = new BusinessCoworkerService(dbServiceInstance);
