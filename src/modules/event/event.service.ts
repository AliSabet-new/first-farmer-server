import { and, asc, count, eq, gt, isNull } from "drizzle-orm";

import { events } from "@/config";
import { ErrorDefinitions } from "@/common";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import { AppError, DBService, dbServiceInstance } from "@/core";

import { EVENT_DETAIL_SELECT, EVENT_LIST_SELECT } from "@modules/event/event.constants";
import { fetchEventCoverMap, fetchEventMediaList } from "@modules/event/event-media.utils";
import type { EventListQuerySchemaType } from "@modules/event/event.dto";

export class EventService {
  constructor(private readonly db: DBService) {}

  async listUpcoming(query: EventListQuerySchemaType) {
    const { page, limit, category } = query;
    const offset = page * limit;
    const now = new Date();

    const where = and(
      isNull(events.deletedAt),
      gt(events.startsAt, now),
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

  async getPublic(id: number) {
    const [row] = await this.db.instance
      .select(EVENT_DETAIL_SELECT)
      .from(events)
      .where(and(eq(events.id, id), isNull(events.deletedAt)))
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const media = await fetchEventMediaList(this.db.instance, id);
    return { ...row, media };
  }
}

export const eventServiceInstance = new EventService(dbServiceInstance);
