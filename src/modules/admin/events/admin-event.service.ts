import { and, asc, count, desc, eq, gt, isNull, like, or } from "drizzle-orm";

import { events, eventMedia } from "@/config";
import { assertFound, createError, Errors, patchPayload } from "@/common";
import { DBService, dbServiceInstance, AppError } from "@/core";

import { AdminUtils } from "@modules/admin/admin.utils";
import { EVENT_DETAIL_SELECT, EVENT_LIST_SELECT, MAX_EVENT_MEDIA } from "@modules/event/event.constants";
import {
  appendEventMedia,
  countEventMedia,
  fetchEventCoverMap,
  fetchEventMediaList,
} from "@modules/event/event-media.utils";
import { randomEventSlug } from "@modules/event/event.utils";

import type {
  AdminEventBodyType,
  AdminEventListQueryType,
  AdminEventUpdateBodyType,
} from "@modules/admin/events/admin-event.dto";

const SORT_MAP = {
  startsAt: events.startsAt,
  id: events.id,
  createdAt: events.createdAt,
  title: events.title,
} as const;

export class AdminEventService {
  constructor(private readonly db: DBService) {}

  async find(query: AdminEventListQueryType) {
    const { page, limit, sort, order } = query;
    const where = this.buildFilters(query);
    const orderBy = order === "asc" ? asc(SORT_MAP[sort]) : desc(SORT_MAP[sort]);

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select(EVENT_LIST_SELECT)
        .from(events)
        .where(where)
        .orderBy(orderBy)
        .limit(limit)
        .offset(page * limit),
      this.db.instance.select({ total: count() }).from(events).where(where),
    ]);

    const covers = await fetchEventCoverMap(
      this.db.instance,
      rows.map((r) => r.id),
    );

    return {
      data: rows.map((row) => {
        const cover = covers.get(row.id);
        return { ...row, coverImage: cover?.filePath ?? null };
      }),
      pagination: AdminUtils.buildPagination(page, limit, total),
    };
  }

  async findOne(id: number) {
    const [row] = await this.db.instance
      .select(EVENT_DETAIL_SELECT)
      .from(events)
      .where(and(eq(events.id, id), isNull(events.deletedAt)))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);

    const media = await fetchEventMediaList(this.db.instance, id);
    return { ...row, media };
  }

  async create(data: AdminEventBodyType, mediaPaths: string[]) {
    if (mediaPaths.length > 0) {
      this.assertMediaCount(mediaPaths, 0);
    }

    return this.db.instance.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(events)
        .values({
          title: data.title,
          slug: randomEventSlug(),
          startsAt: data.startsAt,
          endsAt: data.endsAt ?? null,
          publishedAt: data.publishedAt ?? new Date(),
          location: data.location ?? null,
          description: data.description ?? null,
          executor: data.executor ?? null,
          sponsor: data.sponsor ?? null,
          category: data.category ?? null,
        })
        .$returningId();

      assertFound(inserted, Errors.Internal);
      if (mediaPaths.length > 0) {
        await appendEventMedia(tx, inserted.id, mediaPaths);
      }

      const [row] = await tx
        .select(EVENT_DETAIL_SELECT)
        .from(events)
        .where(eq(events.id, inserted.id))
        .limit(1);

      assertFound(row, Errors.Internal);
      const media = await fetchEventMediaList(tx, inserted.id);
      return { ...row, media };
    });
  }

  async update(id: number, data: AdminEventUpdateBodyType, mediaPaths: string[] = []) {
    await this.assertExists(id);

    return this.db.instance.transaction(async (tx) => {
      const payload = patchPayload({
        title: data.title,
        startsAt: data.startsAt,
        endsAt: data.endsAt,
        publishedAt: data.publishedAt,
        location: data.location,
        description: data.description,
        executor: data.executor,
        sponsor: data.sponsor,
        category: data.category,
      });

      if (Object.keys(payload).length > 0) {
        await tx.update(events).set(payload).where(eq(events.id, id));
      }

      if (mediaPaths.length > 0) {
        const existingCount = await countEventMedia(tx, id);
        this.assertMediaCount(mediaPaths, existingCount);
        await appendEventMedia(tx, id, mediaPaths, existingCount);
      }

      const [row] = await tx
        .select(EVENT_DETAIL_SELECT)
        .from(events)
        .where(and(eq(events.id, id), isNull(events.deletedAt)))
        .limit(1);

      assertFound(row, Errors.Internal);
      const media = await fetchEventMediaList(tx, id);
      return { ...row, media };
    });
  }

  async remove(id: number) {
    await this.assertExists(id);
    await this.db.instance.update(events).set({ deletedAt: new Date() }).where(eq(events.id, id));
    return { id, deleted: true };
  }

  async addMedia(eventId: number, mediaPaths: string[]) {
    if (mediaPaths.length < 1) {
      throw new AppError("حداقل ۱ تصویر الزامی است.", 400);
    }

    await this.assertExists(eventId);

    return this.db.instance.transaction(async (tx) => {
      const existingCount = await countEventMedia(tx, eventId);
      this.assertMediaCount(mediaPaths, existingCount);

      await appendEventMedia(tx, eventId, mediaPaths, existingCount);
      return this.findOne(eventId);
    });
  }

  async removeMedia(mediaId: number) {
    const [row] = await this.db.instance
      .select({ id: eventMedia.id, eventId: eventMedia.eventId })
      .from(eventMedia)
      .where(and(eq(eventMedia.id, mediaId), isNull(eventMedia.deletedAt)))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);

    await this.db.instance.update(eventMedia).set({ deletedAt: new Date() }).where(eq(eventMedia.id, mediaId));
    return { id: mediaId, eventId: row.eventId, deleted: true };
  }

  private buildFilters(query: AdminEventListQueryType) {
    const { search, category, upcomingOnly } = query;

    return and(
      isNull(events.deletedAt),
      category ? eq(events.category, category) : undefined,
      upcomingOnly ? gt(events.startsAt, new Date()) : undefined,
      search
        ? or(
            like(events.title, `%${search}%`),
            like(events.description, `%${search}%`),
            like(events.location, `%${search}%`),
          )
        : undefined,
    );
  }

  private async assertExists(id: number) {
    const [row] = await this.db.instance
      .select({ id: events.id })
      .from(events)
      .where(and(eq(events.id, id), isNull(events.deletedAt)))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);
  }

  private assertMediaCount(newPaths: string[], existingCount: number) {
    const total = existingCount + newPaths.length;
    if (total > MAX_EVENT_MEDIA) {
      throw new AppError(`حداکثر ${MAX_EVENT_MEDIA} تصویر برای هر رویداد مجاز است.`, 400);
    }
  }
}

export const adminEventService = new AdminEventService(dbServiceInstance);
