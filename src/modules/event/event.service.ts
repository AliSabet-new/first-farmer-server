import { and, asc, count, eq, exists, gt, isNull, lte, or } from "drizzle-orm";

import { eventMedia, events } from "@/config";
import { ErrorDefinitions } from "@/common";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import { AppError, DBService, dbServiceInstance } from "@/core";

import { EVENT_DETAIL_SELECT, EVENT_LIST_SELECT } from "@modules/event/event.constants";
import { fetchEventCoverMap, fetchEventMediaList } from "@modules/event/event-media.utils";
import type { EventListQuerySchemaType } from "@modules/event/event.dto";

export class EventService {
  constructor(private readonly db: DBService) {}

  private buildNotEndedWhere(now: Date) {
    return or(
      gt(events.endsAt, now),
      and(isNull(events.endsAt), gt(events.startsAt, now)),
    );
  }

  /** Visible when publish time is null (legacy) or already reached. */
  private buildPublishedWhere(now: Date) {
    return or(isNull(events.publishedAt), lte(events.publishedAt, now));
  }

  async listUpcoming(query: EventListQuerySchemaType) {
    const { page, limit, category } = query;
    const offset = page * limit;
    const now = new Date();

    const where = and(
      isNull(events.deletedAt),
      this.buildPublishedWhere(now),
      this.buildNotEndedWhere(now),
      category ? eq(events.category, category) : undefined,
    );

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select(EVENT_LIST_SELECT)
        .from(events)
        .where(where)
        .orderBy(asc(events.startsAt), asc(events.id))
        .limit(limit)
        .offset(offset),
      this.db.instance.select({ total: count() }).from(events).where(where),
    ]);

    const covers = await fetchEventCoverMap(
      this.db.instance,
      rows.map((r) => r.id),
    );

    return {
      data: rows.map((row) => {
        const cover = covers.get(row.id);
        return {
          ...row,
          coverImage: cover?.filePath ?? null,
        };
      }),
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async listRecentForLanding(limit = 4) {
    const now = new Date();

    const rows = await this.db.instance
      .select({
        id: events.id,
        title: events.title,
        slug: events.slug,
        startsAt: events.startsAt,
        location: events.location,
      })
      .from(events)
      .where(
        and(
          isNull(events.deletedAt),
          this.buildPublishedWhere(now),
          this.buildNotEndedWhere(now),
          exists(
            this.db.instance
              .select({ id: eventMedia.id })
              .from(eventMedia)
              .where(
                and(
                  eq(eventMedia.eventId, events.id),
                  eq(eventMedia.mediaKind, "IMAGE"),
                  isNull(eventMedia.deletedAt),
                ),
              ),
          ),
        ),
      )
      .orderBy(asc(events.startsAt), asc(events.id))
      .limit(limit);

    const covers = await fetchEventCoverMap(
      this.db.instance,
      rows.map((row) => row.id),
    );

    return rows
      .map((row) => ({
        ...row,
        coverImage: covers.get(row.id)?.filePath ?? null,
      }))
      .filter((row) => Boolean(row.coverImage?.trim()));
  }

  async getPublic(id: number) {
    const now = new Date();
    const [row] = await this.db.instance
      .select(EVENT_DETAIL_SELECT)
      .from(events)
      .where(and(eq(events.id, id), isNull(events.deletedAt), this.buildPublishedWhere(now)))
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const media = await fetchEventMediaList(this.db.instance, id);
    return { ...row, media };
  }
}

export const eventServiceInstance = new EventService(dbServiceInstance);
