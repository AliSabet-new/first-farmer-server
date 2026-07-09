import { and, asc, count, desc, eq, isNull } from "drizzle-orm";

import { classifiedListings, orders, ownerProductRegistrations, ticketMessages, tickets } from "@/config";
import { ErrorDefinitions } from "@/common";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import type { DbOrTx } from "@/common/types/db.types";
import { AppError, DBService, dbServiceInstance } from "@/core";

import { TICKET_DETAIL_SELECT, TICKET_LIST_SELECT, TICKET_MESSAGE_SELECT } from "@modules/ticket/ticket.constants";
import { generateTicketNumber } from "@modules/ticket/ticket.utils";
import type {
  AddTicketMessageSchemaType,
  CreateTicketSchemaType,
  TicketMineQuerySchemaType,
} from "@modules/ticket/ticket.dto";

export class TicketService {
  constructor(private readonly db: DBService) {}

  async listMine(userId: number, query: TicketMineQuerySchemaType) {
    const { page, limit } = query;
    const offset = page * limit;
    const where = and(eq(tickets.userId, userId), isNull(tickets.deletedAt));

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select(TICKET_LIST_SELECT)
        .from(tickets)
        .where(where)
        .orderBy(desc(tickets.createdAt))
        .limit(limit)
        .offset(offset),
      this.db.instance.select({ total: count() }).from(tickets).where(where),
    ]);

    return { data: rows, pagination: buildPagePagination(page, limit, total) };
  }

  async getMine(userId: number, id: number) {
    const row = await this.findOwnedTicket(id, userId);
    const messages = await this.fetchPublicMessages(id);
    return { ...row, messages };
  }

  async create(userId: number, data: CreateTicketSchemaType) {
    return this.db.instance.transaction(async (tx) => {
      await this.assertRelatedEntities(tx, userId, data);

      const [inserted] = await tx
        .insert(tickets)
        .values({
          ticketNumber: generateTicketNumber(),
          userId,
          subject: data.subject,
          category: data.category,
          priority: data.priority,
          relatedOrderId: data.relatedOrderId ?? null,
          relatedClassifiedListingId: data.relatedClassifiedListingId ?? null,
          relatedOwnerProductId: data.relatedOwnerProductId ?? null,
        })
        .$returningId();

      await tx.insert(ticketMessages).values({
        ticketId: inserted.id,
        senderId: userId,
        body: data.body,
        isInternal: false,
      });

      const [row] = await tx
        .select(TICKET_DETAIL_SELECT)
        .from(tickets)
        .where(eq(tickets.id, inserted.id))
        .limit(1);

      if (!row) throw new AppError(...ErrorDefinitions.Http.Internal);
      const messages = await this.fetchPublicMessages(inserted.id, tx);
      return { ...row, messages };
    });
  }

  async addMessage(userId: number, ticketId: number, data: AddTicketMessageSchemaType) {
    const ticket = await this.findOwnedTicket(ticketId, userId);

    if (ticket.status === "CLOSED" || ticket.status === "RESOLVED") {
      throw new AppError("این تیکت بسته شده است.", 400);
    }

    await this.db.instance.insert(ticketMessages).values({
      ticketId,
      senderId: userId,
      body: data.body,
      isInternal: false,
    });

    await this.db.instance
      .update(tickets)
      .set({ status: "OPEN" })
      .where(and(eq(tickets.id, ticketId), eq(tickets.status, "WAITING_USER")));

    return this.getMine(userId, ticketId);
  }

  async close(userId: number, ticketId: number) {
    const ticket = await this.findOwnedTicket(ticketId, userId);

    if (ticket.status === "CLOSED" || ticket.status === "RESOLVED") {
      throw new AppError("این تیکت قبلاً بسته شده است.", 400);
    }

    await this.db.instance
      .update(tickets)
      .set({ status: "CLOSED", closedAt: new Date() })
      .where(eq(tickets.id, ticketId));

    return this.getMine(userId, ticketId);
  }

  private async findOwnedTicket(id: number, userId: number, tx: DbOrTx = this.db.instance) {
    const [row] = await tx
      .select(TICKET_DETAIL_SELECT)
      .from(tickets)
      .where(and(eq(tickets.id, id), eq(tickets.userId, userId), isNull(tickets.deletedAt)))
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return row;
  }

  private async fetchPublicMessages(ticketId: number, tx: DbOrTx = this.db.instance) {
    return tx
      .select(TICKET_MESSAGE_SELECT)
      .from(ticketMessages)
      .where(and(eq(ticketMessages.ticketId, ticketId), eq(ticketMessages.isInternal, false)))
      .orderBy(asc(ticketMessages.createdAt));
  }

  private async assertRelatedEntities(tx: DbOrTx, userId: number, data: CreateTicketSchemaType) {
    if (data.relatedOrderId != null) {
      const [row] = await tx
        .select({ id: orders.id })
        .from(orders)
        .where(and(eq(orders.id, data.relatedOrderId), eq(orders.buyerUserId, userId)))
        .limit(1);
      if (!row) throw new AppError("سفارش مرتبط یافت نشد.", 404);
    }

    if (data.relatedClassifiedListingId != null) {
      const [row] = await tx
        .select({ id: classifiedListings.id })
        .from(classifiedListings)
        .where(
          and(
            eq(classifiedListings.id, data.relatedClassifiedListingId),
            eq(classifiedListings.userId, userId),
            isNull(classifiedListings.deletedAt),
          ),
        )
        .limit(1);
      if (!row) throw new AppError("آگهی مرتبط یافت نشد.", 404);
    }

    if (data.relatedOwnerProductId != null) {
      const [row] = await tx
        .select({ id: ownerProductRegistrations.id })
        .from(ownerProductRegistrations)
        .where(
          and(
            eq(ownerProductRegistrations.id, data.relatedOwnerProductId),
            eq(ownerProductRegistrations.userId, userId),
            isNull(ownerProductRegistrations.deletedAt),
          ),
        )
        .limit(1);
      if (!row) throw new AppError("محصول مرتبط یافت نشد.", 404);
    }
  }
}

export const ticketServiceInstance = new TicketService(dbServiceInstance);
