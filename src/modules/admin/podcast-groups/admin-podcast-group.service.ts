import { and, asc, count, desc, eq, isNull, like, ne, or, sql } from "drizzle-orm";

import { articles, podcastGroups } from "@/config";
import { createError, Errors, patchPayload } from "@/common";
import { DBService, dbServiceInstance } from "@/core";

import { AdminUtils } from "@modules/admin/admin.utils";
import { slugifyTagName } from "@modules/tag/tag.utils";

import type {
  AdminPodcastGroupCreateBodyType,
  AdminPodcastGroupListQueryType,
  AdminPodcastGroupUpdateBodyType,
} from "@modules/admin/podcast-groups/admin-podcast-group.dto";

const SORT_MAP = {
  createdAt: podcastGroups.createdAt,
  id: podcastGroups.id,
  title: podcastGroups.title,
  slug: podcastGroups.slug,
  sortOrder: podcastGroups.sortOrder,
} as const;

export class AdminPodcastGroupService {
  constructor(private readonly db: DBService) {}

  async find(query: AdminPodcastGroupListQueryType) {
    const { page, limit, sort, order, search } = query;
    const where = and(
      isNull(podcastGroups.deletedAt),
      search?.trim()
        ? or(
            like(podcastGroups.title, `%${search.trim()}%`),
            like(podcastGroups.slug, `%${search.trim()}%`),
          )
        : undefined,
    );
    const orderBy = order === "asc" ? asc(SORT_MAP[sort]) : desc(SORT_MAP[sort]);

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select({
          id: podcastGroups.id,
          title: podcastGroups.title,
          slug: podcastGroups.slug,
          description: podcastGroups.description,
          coverImagePath: podcastGroups.coverImagePath,
          sortOrder: podcastGroups.sortOrder,
          isActive: podcastGroups.isActive,
          createdAt: podcastGroups.createdAt,
          updatedAt: podcastGroups.updatedAt,
          episodeCount: sql<number>`(
            SELECT COUNT(*) FROM articles a
            WHERE a.podcast_group_id = podcast_groups.id
              AND a.deleted_at IS NULL
          )`,
        })
        .from(podcastGroups)
        .where(where)
        .orderBy(orderBy, asc(podcastGroups.id))
        .limit(limit)
        .offset(page * limit),
      this.db.instance.select({ total: count() }).from(podcastGroups).where(where),
    ]);

    return {
      data: rows.map((row) => ({
        ...row,
        episodeCount: Number(row.episodeCount) || 0,
      })),
      pagination: AdminUtils.buildPagination(page, limit, total),
    };
  }

  async findOne(id: number) {
    const [row] = await this.db.instance
      .select({
        id: podcastGroups.id,
        title: podcastGroups.title,
        slug: podcastGroups.slug,
        description: podcastGroups.description,
        coverImagePath: podcastGroups.coverImagePath,
        sortOrder: podcastGroups.sortOrder,
        isActive: podcastGroups.isActive,
        createdAt: podcastGroups.createdAt,
        updatedAt: podcastGroups.updatedAt,
        episodeCount: sql<number>`(
          SELECT COUNT(*) FROM articles a
          WHERE a.podcast_group_id = podcast_groups.id
            AND a.deleted_at IS NULL
        )`,
      })
      .from(podcastGroups)
      .where(and(eq(podcastGroups.id, id), isNull(podcastGroups.deletedAt)))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);

    return {
      ...row,
      episodeCount: Number(row.episodeCount) || 0,
    };
  }

  async create(data: AdminPodcastGroupCreateBodyType, coverPath?: string | null) {
    const slug = await this.resolveUniqueSlug(data.title, data.slug);

    const [inserted] = await this.db.instance
      .insert(podcastGroups)
      .values({
        title: data.title,
        slug,
        description: data.description ?? null,
        coverImagePath: coverPath ?? data.coverImagePath ?? null,
        sortOrder: data.sortOrder ?? 0,
        isActive: data.isActive ?? true,
      })
      .$returningId();

    if (!inserted) throw createError(Errors.Internal);
    return this.findOne(inserted.id);
  }

  async update(id: number, data: AdminPodcastGroupUpdateBodyType, coverPath?: string | null) {
    const existing = await this.findOne(id);

    let slug: string | undefined;
    if (data.slug != null || data.title != null) {
      slug = await this.resolveUniqueSlug(data.title ?? existing.title, data.slug ?? existing.slug, id);
    }

    const payload = patchPayload({
      title: data.title,
      slug,
      description: data.description,
      sortOrder: data.sortOrder,
      isActive: data.isActive,
      coverImagePath: data.clearCover ? null : coverPath !== undefined ? coverPath : data.coverImagePath,
    });

    if (Object.keys(payload).length > 0) {
      await this.db.instance
        .update(podcastGroups)
        .set(payload)
        .where(and(eq(podcastGroups.id, id), isNull(podcastGroups.deletedAt)));
    }

    return this.findOne(id);
  }

  async remove(id: number) {
    await this.findOne(id);

    await this.db.instance.transaction(async (tx) => {
      await tx
        .update(articles)
        .set({ podcastGroupId: null })
        .where(eq(articles.podcastGroupId, id));
      await tx
        .update(podcastGroups)
        .set({ deletedAt: new Date(), isActive: false })
        .where(eq(podcastGroups.id, id));
    });

    return { id };
  }

  private async resolveUniqueSlug(title: string, slugInput?: string | null, excludeId?: number) {
    const base = (slugInput?.trim() || slugifyTagName(title)).slice(0, 240) || `podcast-${Date.now()}`;
    let candidate = base;
    let attempt = 1;

    while (true) {
      const [existing] = await this.db.instance
        .select({ id: podcastGroups.id })
        .from(podcastGroups)
        .where(
          and(
            eq(podcastGroups.slug, candidate),
            isNull(podcastGroups.deletedAt),
            excludeId ? ne(podcastGroups.id, excludeId) : undefined,
          ),
        )
        .limit(1);

      if (!existing) return candidate;
      attempt += 1;
      candidate = `${base}-${attempt}`.slice(0, 255);
    }
  }
}

export const adminPodcastGroupService = new AdminPodcastGroupService(dbServiceInstance);
