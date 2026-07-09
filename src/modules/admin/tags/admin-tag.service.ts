import { and, asc, count, desc, eq, like, or, sql } from "drizzle-orm";

import { articleTags, tags, videoTags } from "@/config";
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

const SORT_MAP = {
  createdAt: tags.createdAt,
  id: tags.id,
  name: tags.name,
  slug: tags.slug,
} as const;

export class AdminTagService {
  constructor(private readonly db: DBService) {}

  async find(query: AdminTagListQueryType) {
    const { page, limit, sort, order, search } = query;
    const where = and(
      eq(tags.scope, CONTENT_SCOPE),
      search?.trim()
        ? or(like(tags.name, `%${search.trim()}%`), like(tags.slug, `%${search.trim()}%`))
        : undefined,
    );

    const orderBy = order === "asc" ? asc(SORT_MAP[sort]) : desc(SORT_MAP[sort]);

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select({
          id: tags.id,
          name: tags.name,
          slug: tags.slug,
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
        .orderBy(orderBy)
        .limit(limit)
        .offset(page * limit),
      this.db.instance.select({ total: count() }).from(tags).where(where),
    ]);

    return {
      data: rows.map((row) => ({
        ...row,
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

    return {
      ...row,
      articleCount: Number(row.articleCount) || 0,
      videoCount: Number(row.videoCount) || 0,
      usageCount: (Number(row.articleCount) || 0) + (Number(row.videoCount) || 0),
    };
  }

  async create(data: AdminTagCreateBodyType) {
    return tagServiceInstance.createContentTag(data.name, data.slug);
  }

  async update(id: number, data: AdminTagUpdateBodyType) {
    await this.assertExists(id);

    return this.db.instance.transaction(async (tx) => {
      const [current] = await tx
        .select({ name: tags.name, slug: tags.slug })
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

      const payload = patchPayload({
        name: data.name != null ? nextName : undefined,
        slug: data.slug != null || data.name != null ? nextSlug : undefined,
      });

      if (Object.keys(payload).length > 0) {
        await tx.update(tags).set(payload).where(eq(tags.id, id));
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
}

export const adminTagService = new AdminTagService(dbServiceInstance);
