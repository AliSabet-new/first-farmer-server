import { and, asc, count, desc, eq, like, ne, or, sql } from "drizzle-orm";

import { persianContainsWhere } from "@/common/utils/persian-search.utils";
import { tags } from "@/config";
import { createError, Errors, patchPayload } from "@/common";
import type { DbOrTx } from "@/common/types/db.types";
import { AppError, DBService, dbServiceInstance } from "@/core";

import { AdminUtils } from "@modules/admin/admin.utils";
import { slugifyTagName } from "@modules/tag/tag.utils";
import { tagServiceInstance } from "@modules/tag";

import type {
  AdminTagCreateBodyType,
  AdminTagListQueryType,
  AdminTagUpdateBodyType,
} from "@modules/admin/tags/admin-tag.dto";

const CONTENT_SCOPE = "CONTENT" as const;
const normalizeMosaicStyle = (style: "AUTO" | "BOLD" | "NORMAL" | "BANNER" | undefined | null) =>
  style ?? "AUTO";
const PARTITION_SIZE = 7;

type ImagePayload = { icon?: string | null };

const SORT_MAP = {
  createdAt: tags.createdAt,
  id: tags.id,
  name: tags.name,
  slug: tags.slug,
  sortOrder: tags.sortOrder,
  isBold: tags.isBold,
} as const;

export class AdminTagService {
  constructor(private readonly db: DBService) {}

  async find(query: AdminTagListQueryType) {
    const { page, limit, sort, order, search } = query;
    const where = and(
      eq(tags.scope, CONTENT_SCOPE),
      persianContainsWhere([tags.name, tags.slug], search),
    );

    // Keep sortOrder stable for 7-item partitions regardless client query order.
    const orderBy = sort === "sortOrder" ? asc(tags.sortOrder) : order === "asc" ? asc(SORT_MAP[sort]) : desc(SORT_MAP[sort]);

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select({
          id: tags.id,
          name: tags.name,
          slug: tags.slug,
          displayStyle: tags.displayStyle,
          isBold: tags.isBold,
          sortOrder: tags.sortOrder,
          icon: tags.icon,
          createdAt: tags.createdAt,
          articleCount: sql<number>`(
            SELECT COUNT(*) FROM article_tags at WHERE at.tag_id = ${tags.id}
          )`,
          videoCount: sql<number>`(
            SELECT COUNT(*) FROM video_tags vt WHERE vt.tag_id = ${tags.id}
          )`,
        })
        .from(tags)
        .where(where)
        .orderBy(orderBy, desc(tags.isBold), asc(tags.id))
        .limit(limit)
        .offset(page * limit),
      this.db.instance.select({ total: count() }).from(tags).where(where),
    ]);

    return {
      data: rows.map((row, idx) => ({
        ...row,
        displayStyle: normalizeMosaicStyle(row.displayStyle),
        groupIndex: Math.floor(idx / PARTITION_SIZE),
        indexInGroup: idx % PARTITION_SIZE,
        articleCount: Number(row.articleCount) || 0,
        videoCount: Number(row.videoCount) || 0,
        usageCount: (Number(row.articleCount) || 0) + (Number(row.videoCount) || 0),
      })),
      pagination: AdminUtils.buildPagination(page, limit, total),
    };
  }

  async findOne(id: number) {
    const [row] = await this.db.instance
      .select({
        id: tags.id,
        name: tags.name,
        slug: tags.slug,
        displayStyle: tags.displayStyle,
        isBold: tags.isBold,
        sortOrder: tags.sortOrder,
        icon: tags.icon,
        createdAt: tags.createdAt,
        articleCount: sql<number>`(
          SELECT COUNT(*) FROM article_tags at WHERE at.tag_id = ${tags.id}
        )`,
        videoCount: sql<number>`(
          SELECT COUNT(*) FROM video_tags vt WHERE vt.tag_id = ${tags.id}
        )`,
      })
      .from(tags)
      .where(and(eq(tags.id, id), eq(tags.scope, CONTENT_SCOPE)))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);

    const orderRows = await this.db.instance
      .select({ id: tags.id })
      .from(tags)
      .where(eq(tags.scope, CONTENT_SCOPE))
      .orderBy(asc(tags.sortOrder), asc(tags.id));
    const idx = Math.max(
      0,
      orderRows.findIndex((item) => item.id === row.id),
    );

    return {
      ...row,
      displayStyle: normalizeMosaicStyle(row.displayStyle),
      groupIndex: Math.floor(idx / PARTITION_SIZE),
      indexInGroup: idx % PARTITION_SIZE,
      articleCount: Number(row.articleCount) || 0,
      videoCount: Number(row.videoCount) || 0,
      usageCount: (Number(row.articleCount) || 0) + (Number(row.videoCount) || 0),
    };
  }

  async create(data: AdminTagCreateBodyType, images: ImagePayload = {}) {
    return this.db.instance.transaction(async (tx) => {
      const created = await tagServiceInstance.createContentTag(data.name, data.slug);
      const displayStyle = normalizeMosaicStyle(data.displayStyle ?? (data.isBold ? "BOLD" : "AUTO"));
      const isBold = data.isBold ?? displayStyle === "BOLD";
      const sortOrder = data.sortOrder ?? (await this.nextSortOrder(tx));
      const icon = images.icon;

      if (isBold) {
        await this.demotePartitionBoldTagsById(tx, created.id);
      }

      if (displayStyle !== "AUTO" || isBold || sortOrder !== 0 || icon != null) {
        await tx
          .update(tags)
          .set({
            displayStyle,
            isBold,
            sortOrder,
            ...(icon !== undefined ? { icon } : {}),
          })
          .where(eq(tags.id, created.id));
      }

      if (isBold) {
        await this.demotePartitionBoldTagsById(tx, created.id);
      }

      return this.findOne(created.id);
    });
  }

  async update(id: number, data: AdminTagUpdateBodyType, images: ImagePayload = {}) {
    await this.assertExists(id);

    return this.db.instance.transaction(async (tx) => {
      const [current] = await tx
        .select({
          name: tags.name,
          slug: tags.slug,
          displayStyle: tags.displayStyle,
          isBold: tags.isBold,
          sortOrder: tags.sortOrder,
          icon: tags.icon,
        })
        .from(tags)
        .where(eq(tags.id, id))
        .limit(1);

      if (!current) throw createError(Errors.NotFound);

      const nextName = data.name?.trim() ?? current.name;
      const nextSlug = (
        data.slug?.trim() ||
        (data.name ? slugifyTagName(data.name) : current.slug)
      ).slice(0, 255);

      if (nextSlug !== current.slug) {
        await this.assertSlugAvailable(tx, nextSlug, id);
      }

      let nextStyle = normalizeMosaicStyle(data.displayStyle ?? current.displayStyle);
      let nextBold = data.isBold ?? current.isBold;

      if (data.displayStyle != null) {
        nextBold = data.displayStyle === "BOLD";
      } else if (data.isBold != null) {
        nextStyle = data.isBold
          ? "BOLD"
          : normalizeMosaicStyle(current.displayStyle === "BOLD" ? "AUTO" : current.displayStyle);
        nextBold = data.isBold;
      }

      const payload = patchPayload({
        name: data.name != null ? nextName : undefined,
        slug: data.slug != null || data.name != null ? nextSlug : undefined,
        displayStyle: nextStyle,
        isBold: nextBold,
        sortOrder: data.sortOrder,
        icon: images.icon,
      });

      if (Object.keys(payload).length > 0) {
        await tx.update(tags).set(payload).where(eq(tags.id, id));
        if (nextBold) {
          await this.demotePartitionBoldTagsById(tx, id);
        }
      }

      return this.findOne(id);
    });
  }

  async remove(id: number) {
    const row = await this.findOne(id);

    if (row.usageCount > 0) {
      throw new AppError(
        "این برچسب در مقالات یا ویدیوها استفاده شده و قابل حذف نیست. ابتدا آن را از محتواها بردارید.",
        409,
      );
    }

    await this.db.instance.delete(tags).where(eq(tags.id, id));
    return { id, deleted: true };
  }

  private async assertExists(id: number) {
    const [row] = await this.db.instance
      .select({ id: tags.id })
      .from(tags)
      .where(and(eq(tags.id, id), eq(tags.scope, CONTENT_SCOPE)))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);
  }

  private async assertSlugAvailable(tx: DbOrTx, slug: string, excludeId?: number) {
    const [row] = await tx
      .select({ id: tags.id })
      .from(tags)
      .where(and(eq(tags.scope, CONTENT_SCOPE), eq(tags.slug, slug)))
      .limit(1);

    if (row && row.id !== excludeId) {
      throw new AppError("برچسبی با این اسلاگ از قبل وجود دارد.", 409);
    }
  }

  private async demotePartitionBoldTagsById(tx: DbOrTx, keepId: number) {
    const ordered = await tx
      .select({ id: tags.id })
      .from(tags)
      .where(eq(tags.scope, CONTENT_SCOPE))
      .orderBy(asc(tags.sortOrder), asc(tags.id));

    const keepIndex = ordered.findIndex((item) => item.id === keepId);
    if (keepIndex < 0) return;

    const partitionStart = Math.floor(keepIndex / PARTITION_SIZE) * PARTITION_SIZE;
    const partitionIds = ordered.slice(partitionStart, partitionStart + PARTITION_SIZE).map((item) => item.id);
    if (partitionIds.length === 0) return;

    await tx
      .update(tags)
      .set({
        isBold: false,
        displayStyle: sql`CASE WHEN ${tags.displayStyle} = 'BOLD' THEN 'AUTO' ELSE ${tags.displayStyle} END`,
      })
      .where(
        and(
          eq(tags.scope, CONTENT_SCOPE),
          eq(tags.isBold, true),
          or(...partitionIds.map((partitionId) => eq(tags.id, partitionId))),
          ne(tags.id, keepId),
        ),
      );
  }

  private async nextSortOrder(tx: DbOrTx) {
    const [maxRow] = await tx
      .select({ maxSort: sql<number>`COALESCE(MAX(${tags.sortOrder}), -1)` })
      .from(tags)
      .where(eq(tags.scope, CONTENT_SCOPE))
      .limit(1);
    return Number(maxRow?.maxSort ?? -1) + 1;
  }
}

export const adminTagService = new AdminTagService(dbServiceInstance);
