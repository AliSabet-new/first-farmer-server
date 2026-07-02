import { ticketMessages, tickets } from "@/config";

export const TICKET_LIST_SELECT = {
  id: tickets.id,
  ticketNumber: tickets.ticketNumber,
  userId: tickets.userId,
  assignedToId: tickets.assignedToId,
  subject: tickets.subject,
  category: tickets.category,
  priority: tickets.priority,
  status: tickets.status,
  createdAt: tickets.createdAt,
  updatedAt: tickets.updatedAt,
};

export const TICKET_DETAIL_SELECT = {
  ...TICKET_LIST_SELECT,
  relatedOrderId: tickets.relatedOrderId,
  relatedClassifiedListingId: tickets.relatedClassifiedListingId,
  relatedOwnerProductId: tickets.relatedOwnerProductId,
  closedAt: tickets.closedAt,
};

export const TICKET_MESSAGE_SELECT = {
  id: ticketMessages.id,
  senderId: ticketMessages.senderId,
  body: ticketMessages.body,
  isInternal: ticketMessages.isInternal,
  attachments: ticketMessages.attachments,
  createdAt: ticketMessages.createdAt,
};
