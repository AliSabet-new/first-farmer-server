import type { AnyColumn } from "drizzle-orm";
import { and, asc, count, desc, eq, isNull, like, or } from "drizzle-orm";

import { ticketMessages, tickets, users } from "@/config";
import { createError, createErrorWithMessage, Errors, patchPayload } from "@/common";
import { persianContainsWhere, persianLike } from "@/common/utils/persian-search.utils";
import { toLatinDigits } from "@/common/utils/phone";
import { DBService, dbServiceInstance } from "@/core";

import { AdminUtils } from "@modules/admin/admin.utils";
import { TICKET_DETAIL_SELECT, TICKET_LIST_SELECT, TICKET_MESSAGE_SELECT } from "@modules/ticket/ticket.constants";

import type {
  AdminAddTicketMessageBodyType,
  AdminTicketListQueryType,
  AdminTicketUpdateBodyType,
} from "@modules/admin/tickets/admin-ticket.dto";

const SORT_MAP: Record<string, AnyColumn> = {
  createdAt: tickets.createdAt,
  id: tickets.id,
  priority: tickets.priority,
  status: tickets.status,
};

export class AdminTicketService {
  constructor(private readonly db: DBService) {}

  async find(query: AdminTicketListQueryType) {
    const { page, limit, sort, order } = query;
    const where = this.buildFilters(query);
    const orderBy = order === "asc" ? asc(SORT_MAP[sort]) : desc(SORT_MAP[sort]);

    const [data, [{ total }]] = await Promise.all([
      this.db.instance
        .select({
          ...TICKET_LIST_SELECT,
          userPhone: users.phone,
          userFirstName: users.firstName,
          userLastName: users.lastName,
        })
        .from(tickets)
        .leftJoin(users, eq(users.id, tickets.userId))
        .where(where)
        .orderBy(orderBy)
        .limit(limit)
        .offset(page * limit),
      this.db.instance
        .select({ total: count() })
        .from(tickets)
        .leftJoin(users, eq(users.id, tickets.userId))
        .where(where),
    ]);

    return { data, pagination: AdminUtils.buildPagination(page, limit, total) };
  }

  async findOne(id: number) {
    const [row] = await this.db.instance
      .select({
        ...TICKET_DETAIL_SELECT,
        userPhone: users.phone,
        userFirstName: users.firstName,
        userLastName: users.lastName,
      })
      .from(tickets)
      .leftJoin(users, eq(users.id, tickets.userId))
      .where(and(eq(tickets.id, id), isNull(tickets.deletedAt)))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);

    const messages = await this.db.instance
      .select(TICKET_MESSAGE_SELECT)
      .from(ticketMessages)
      .where(eq(ticketMessages.ticketId, id))
      .orderBy(asc(ticketMessages.createdAt));

    return { ...row, messages };
  }

  async update(id: number, data: AdminTicketUpdateBodyType) {
    await this.assertExists(id);

    const payload: Record<string, unknown> = patchPayload({
      subject: data.subject,
      category: data.category,
      priority: data.priority,
    });

    if (data.assignedToId !== undefined) {
      if (data.assignedToId !== null) await this.assertUserExists(data.assignedToId);
      payload.assignedToId = data.assignedToId;
    }

    if (data.status !== undefined) {
      payload.status = data.status;
      payload.closedAt = data.status === "CLOSED" || data.status === "RESOLVED" ? new Date() : null;
      if (data.status === "WAITING_USER") payload.closedAt = null;
    }

    if (Object.keys(payload).length > 0) {
      await this.db.instance.update(tickets).set(payload).where(eq(tickets.id, id));
    }

    return this.findOne(id);
  }

  async addMessage(ticketId: number, senderId: number, data: AdminAddTicketMessageBodyType) {
    await this.assertExists(ticketId);

    await this.db.instance.insert(ticketMessages).values({
      ticketId,
      senderId,
      body: data.body,
      isInternal: data.isInternal,
    });

    if (!data.isInternal) {
      await this.db.instance
        .update(tickets)
        .set({ status: "WAITING_USER" })
        .where(eq(tickets.id, ticketId));
    }

    return this.findOne(ticketId);
  }

  async remove(id: number) {
    await this.assertExists(id);
    await this.db.instance.update(tickets).set({ deletedAt: new Date() }).where(eq(tickets.id, id));
    return { id, deleted: true };
  }

  private buildFilters(query: AdminTicketListQueryType) {
    const { search, category, priority, status, userId, assignedToId } = query;

    return and(
      isNull(tickets.deletedAt),
      category ? eq(tickets.category, category) : undefined,
      priority ? eq(tickets.priority, priority) : undefined,
      status ? eq(tickets.status, status) : undefined,
      userId ? eq(tickets.userId, userId) : undefined,
      assignedToId ? eq(tickets.assignedToId, assignedToId) : undefined,
      search ? this.ticketSearch(search) : undefined,
    );
  }

  private ticketSearch(search: string) {
    const latin = toLatinDigits(search.trim());
    const digits = latin.replace(/\D/g, "");
    const userId = /^\d{1,15}$/.test(latin) ? Number(latin) : null;

    return or(
      persianLike(tickets.subject, search),
      like(tickets.ticketNumber, `%${latin || search}%`),
      digits ? like(users.phone, `%${digits}%`) : undefined,
      persianContainsWhere([users.firstName, users.lastName], search),
      userId != null && Number.isSafeInteger(userId) && userId > 0 ? eq(tickets.userId, userId) : undefined,
    );
  }

  private async assertExists(id: number) {
    const [row] = await this.db.instance
      .select({ id: tickets.id })
      .from(tickets)
      .where(and(eq(tickets.id, id), isNull(tickets.deletedAt)))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);
  }

  private async assertUserExists(userId: number) {
    const [row] = await this.db.instance.select({ id: users.id }).from(users).where(eq(users.id, userId)).limit(1);
    if (!row) throw createErrorWithMessage(Errors.BadRequest, "کاربر مورد نظر یافت نشد.");
  }
}

export const adminTicketService = new AdminTicketService(dbServiceInstance);
