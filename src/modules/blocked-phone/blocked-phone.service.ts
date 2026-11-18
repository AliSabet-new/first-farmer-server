import { and, desc, eq, isNull, like, ne, or } from "drizzle-orm";

import { blockedPhones, users } from "@/config";
import { persianLike } from "@/common/utils/persian-search.utils";
import { normalizeIranPhone, toLatinDigits } from "@/common/utils/phone";
import type { DbOrTx } from "@/common/types/db.types";
import { AppError, DBService, dbServiceInstance } from "@/core";

export const BLOCKED_PHONE_MESSAGE = "این شماره ممنوع است.";

const normalizedPhone = (raw: string | null | undefined) => normalizeIranPhone(String(raw ?? ""));

export async function assertPhoneNotBlocked(db: DbOrTx, phoneRaw: string | null | undefined) {
  const phone = normalizedPhone(phoneRaw);
  if (!/^09\d{9}$/.test(phone)) return;
  const [row] = await db
    .select({ id: blockedPhones.id })
    .from(blockedPhones)
    .where(and(eq(blockedPhones.phone, phone), isNull(blockedPhones.deletedAt)))
    .limit(1);
  if (row) throw new AppError(BLOCKED_PHONE_MESSAGE, 403);
}

export async function assertUserIdNotBlocked(db: DbOrTx, userId: number) {
  const [user] = await db.select({ phone: users.phone }).from(users).where(eq(users.id, userId)).limit(1);
  if (user?.phone) await assertPhoneNotBlocked(db, user.phone);
}

export class BlockedPhoneService {
  constructor(private readonly db: DBService) {}

  async list(search?: string) {
    const term = search?.trim() ?? "";
    const digits = toLatinDigits(term).replace(/\D/g, "");
    const rows = await this.db.instance
      .select({
        id: blockedPhones.id,
        phone: blockedPhones.phone,
        note: blockedPhones.note,
        createdAt: blockedPhones.createdAt,
        updatedAt: blockedPhones.updatedAt,
      })
      .from(blockedPhones)
      .where(
        and(
          isNull(blockedPhones.deletedAt),
          term
            ? or(
                digits ? like(blockedPhones.phone, `%${digits}%`) : undefined,
                persianLike(blockedPhones.note, term),
              )
            : undefined,
        ),
      )
      .orderBy(desc(blockedPhones.createdAt));
    return rows;
  }

  async create(phoneRaw: string, note?: string | null) {
    const phone = normalizedPhone(phoneRaw);
    if (!/^09\d{9}$/.test(phone)) throw new AppError("فرمت شماره تلفن معتبر نیست.", 400);
    const [existing] = await this.db.instance
      .select({ id: blockedPhones.id, deletedAt: blockedPhones.deletedAt })
      .from(blockedPhones)
      .where(eq(blockedPhones.phone, phone))
      .limit(1);
    if (existing && !existing.deletedAt) throw new AppError("این شماره قبلاً در فهرست ممنوع است.", 409);
    const value = { phone, note: note?.trim() || null, deletedAt: null };
    if (existing) {
      await this.db.instance.update(blockedPhones).set(value).where(eq(blockedPhones.id, existing.id));
      return this.findOne(existing.id);
    }
    const [inserted] = await this.db.instance.insert(blockedPhones).values(value).$returningId();
    return this.findOne(inserted.id);
  }

  async update(id: number, phoneRaw: string, note?: string | null) {
    await this.findOne(id);
    const phone = normalizedPhone(phoneRaw);
    if (!/^09\d{9}$/.test(phone)) throw new AppError("فرمت شماره تلفن معتبر نیست.", 400);
    const [duplicate] = await this.db.instance
      .select({ id: blockedPhones.id })
      .from(blockedPhones)
      .where(and(eq(blockedPhones.phone, phone), ne(blockedPhones.id, id), isNull(blockedPhones.deletedAt)))
      .limit(1);
    if (duplicate) throw new AppError("این شماره قبلاً در فهرست ممنوع است.", 409);
    await this.db.instance
      .update(blockedPhones)
      .set({ phone, note: note?.trim() || null })
      .where(eq(blockedPhones.id, id));
    return this.findOne(id);
  }

  async remove(id: number) {
    await this.findOne(id);
    await this.db.instance.delete(blockedPhones).where(eq(blockedPhones.id, id));
  }

  private async findOne(id: number) {
    const [row] = await this.db.instance
      .select({
        id: blockedPhones.id,
        phone: blockedPhones.phone,
        note: blockedPhones.note,
        createdAt: blockedPhones.createdAt,
        updatedAt: blockedPhones.updatedAt,
      })
      .from(blockedPhones)
      .where(and(eq(blockedPhones.id, id), isNull(blockedPhones.deletedAt)))
      .limit(1);
    if (!row) throw new AppError("شماره ممنوع یافت نشد.", 404);
    return row;
  }
}

export const blockedPhoneService = new BlockedPhoneService(dbServiceInstance);
