import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";

import { businessCoworkers, businessProfiles, productBusinessProfiles } from "@/config";
import { ErrorDefinitions } from "@/common";
import type { DbOrTx } from "@/common/types/db.types";
import { AppError, DBService, dbServiceInstance } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

import type {
  CreateBusinessCoworkerSchemaType,
  UpdateBusinessCoworkerSchemaType,
} from "@modules/business/business-coworker.dto";

const MAX_COWORKERS_PER_BUSINESS = 30;
const COWORKER_AVATAR_DIR = "public/business-coworkers";

type CoworkerRow = typeof businessCoworkers.$inferSelect;

function toStoredPublicPath(raw?: string | null): string | null {
  if (!raw?.trim()) return null;
  let path = raw.trim().replace(/\\/g, "/").replace(/^\.\//, "").replace(/^\/+/, "");
  const publicIdx = path.indexOf("public/");
  if (publicIdx >= 0) path = path.slice(publicIdx);
  if (!path.startsWith("public/")) path = `${COWORKER_AVATAR_DIR}/${path.replace(/^business-coworkers\//, "")}`;
  return path;
}

function toPublicUrl(raw?: string | null): string | null {
  const stored = toStoredPublicPath(raw);
  return stored ? `/${stored}` : null;
}

function toFsPath(stored?: string | null): string | null {
  const path = toStoredPublicPath(stored);
  return path ? `./${path}` : null;
}

function serializeCoworker(row: CoworkerRow) {
  const avatarPath = toStoredPublicPath(row.avatarPath);
  return {
    id: row.id,
    businessId: row.businessId,
    name: row.name,
    phone: row.phone,
    specialty: row.specialty,
    description: row.description,
    avatarPath,
    avatarUrl: toPublicUrl(row.avatarPath),
    displayOrder: row.displayOrder,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class BusinessCoworkerService {
  constructor(private readonly db: DBService) {}

  async listPublic(businessId: number) {
    await this.requirePublicProductBusiness(businessId);
    return this.listByBusinessId(businessId);
  }

  async listMine(ownerUserId: number, businessId: number) {
    await this.requireOwnedBusiness(ownerUserId, businessId);
    return this.listByBusinessId(businessId);
  }

  async create(
    ownerUserId: number,
    businessId: number,
    data: CreateBusinessCoworkerSchemaType,
    avatarPath?: string | null,
  ) {
    await this.requireOwnedBusiness(ownerUserId, businessId);
    const existing = await this.listByBusinessId(businessId);
    if (existing.length >= MAX_COWORKERS_PER_BUSINESS) {
      throw new AppError(`حداکثر ${MAX_COWORKERS_PER_BUSINESS} کشاورز همکار قابل ثبت است.`, 400);
    }

    const displayOrder =
      data.displayOrder ??
      (existing.length > 0 ? Math.max(...existing.map((row) => row.displayOrder)) + 1 : 0);

    const [inserted] = await this.db.instance
      .insert(businessCoworkers)
      .values({
        businessId,
        name: data.name.trim(),
        phone: data.phone ?? null,
        specialty: data.specialty ?? null,
        description: data.description ?? null,
        avatarPath: toStoredPublicPath(avatarPath),
        displayOrder,
      })
      .$returningId();

    const row = await this.requireCoworker(inserted.id, businessId);
    return serializeCoworker(row);
  }

  async update(
    ownerUserId: number,
    businessId: number,
    coworkerId: number,
    data: UpdateBusinessCoworkerSchemaType,
    avatarPath?: string | null,
  ) {
    await this.requireOwnedBusiness(ownerUserId, businessId);
    const existing = await this.requireCoworker(coworkerId, businessId);

    const nextAvatarPath = data.clearAvatar
      ? null
      : avatarPath !== undefined
        ? toStoredPublicPath(avatarPath)
        : existing.avatarPath;

    if (data.clearAvatar && existing.avatarPath) {
      const fsPath = toFsPath(existing.avatarPath);
      if (fsPath) uploadMiddleware.deleteFile(fsPath);
    } else if (avatarPath && existing.avatarPath && existing.avatarPath !== nextAvatarPath) {
      const fsPath = toFsPath(existing.avatarPath);
      if (fsPath) uploadMiddleware.deleteFile(fsPath);
    }

    await this.db.instance
      .update(businessCoworkers)
      .set({
        name: data.name?.trim() ?? existing.name,
        phone: data.phone !== undefined ? data.phone : existing.phone,
        specialty: data.specialty !== undefined ? data.specialty : existing.specialty,
        description: data.description !== undefined ? data.description : existing.description,
        avatarPath: nextAvatarPath,
        displayOrder: data.displayOrder ?? existing.displayOrder,
        updatedAt: sql`CURRENT_TIMESTAMP(3)`,
      })
      .where(and(eq(businessCoworkers.id, coworkerId), eq(businessCoworkers.businessId, businessId)));

    const row = await this.requireCoworker(coworkerId, businessId);
    return serializeCoworker(row);
  }

  async remove(ownerUserId: number, businessId: number, coworkerId: number) {
    await this.requireOwnedBusiness(ownerUserId, businessId);
    const existing = await this.requireCoworker(coworkerId, businessId);

    await this.db.instance
      .update(businessCoworkers)
      .set({ deletedAt: sql`CURRENT_TIMESTAMP(3)` })
      .where(and(eq(businessCoworkers.id, coworkerId), eq(businessCoworkers.businessId, businessId)));

    if (existing.avatarPath) {
      const fsPath = toFsPath(existing.avatarPath);
      if (fsPath) uploadMiddleware.deleteFile(fsPath);
    }
  }

  async listForBusinessIds(businessIds: number[], tx: DbOrTx = this.db.instance) {
    if (businessIds.length === 0) return new Map<number, ReturnType<typeof serializeCoworker>[]>();

    const rows = await tx
      .select()
      .from(businessCoworkers)
      .where(and(inArray(businessCoworkers.businessId, businessIds), isNull(businessCoworkers.deletedAt)))
      .orderBy(asc(businessCoworkers.displayOrder), desc(businessCoworkers.createdAt));

    const grouped = new Map<number, ReturnType<typeof serializeCoworker>[]>();
    for (const row of rows) {
      const list = grouped.get(row.businessId) ?? [];
      list.push(serializeCoworker(row));
      grouped.set(row.businessId, list);
    }
    return grouped;
  }

  private async listByBusinessId(businessId: number) {
    const rows = await this.db.instance
      .select()
      .from(businessCoworkers)
      .where(and(eq(businessCoworkers.businessId, businessId), isNull(businessCoworkers.deletedAt)))
      .orderBy(asc(businessCoworkers.displayOrder), desc(businessCoworkers.createdAt));

    return rows.map(serializeCoworker);
  }

  private async requireCoworker(coworkerId: number, businessId: number) {
    const [row] = await this.db.instance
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
    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return row;
  }

  private async requireOwnedBusiness(ownerUserId: number, businessId: number) {
    const [row] = await this.db.instance
      .select()
      .from(businessProfiles)
      .where(
        and(
          eq(businessProfiles.id, businessId),
          eq(businessProfiles.ownerUserId, ownerUserId),
          isNull(businessProfiles.deletedAt),
        ),
      )
      .limit(1);
    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return row;
  }

  private async requirePublicProductBusiness(businessId: number) {
    const [parent] = await this.db.instance
      .select()
      .from(businessProfiles)
      .where(
        and(
          eq(businessProfiles.id, businessId),
          eq(businessProfiles.status, "ACTIVE"),
          isNull(businessProfiles.deletedAt),
        ),
      )
      .limit(1);
    if (!parent) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const [productChild] = await this.db.instance
      .select()
      .from(productBusinessProfiles)
      .where(
        and(eq(productBusinessProfiles.businessId, businessId), eq(productBusinessProfiles.status, "ACTIVE")),
      )
      .limit(1);
    if (!productChild) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    return parent;
  }
}

export const businessCoworkerServiceInstance = new BusinessCoworkerService(dbServiceInstance);
