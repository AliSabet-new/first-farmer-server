import { z } from "zod";

import { PaginationQuerySchema } from "@/common/dto/pagination-query.dto";
import {
  CONVERSATION_CONTEXT_TYPES,
  CONVERSATION_MESSAGE_KINDS,
  CONVERSATION_NOTIFICATION_LEVELS,
} from "@/config/schema/enums";

import { DEFAULT_MESSAGE_PAGE_SIZE, MAX_MESSAGE_PAGE_SIZE } from "@modules/conversation/conversation.constants";

export const ConversationPublicIdParamSchema = z.object({
  publicId: z.string().uuid(),
});

export const ConversationMessageParamSchema = ConversationPublicIdParamSchema.extend({
  messageId: z.coerce.number().int().positive(),
});

export const InboxQuerySchema = PaginationQuerySchema;

export const MessagesQuerySchema = z.object({
  before: z.coerce.number().int().positive().optional(),
  after: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(MAX_MESSAGE_PAGE_SIZE).default(DEFAULT_MESSAGE_PAGE_SIZE),
});

export const CreateDirectConversationSchema = z.object({
  targetUserId: z.coerce.number().int().positive(),
});

export const CreateContextConversationSchema = z.object({
  targetUserId: z.coerce.number().int().positive(),
  contextType: z.enum(["CLASSIFIED", "OWNER_PRODUCT"]),
  contextId: z.coerce.number().int().positive(),
});

export const SendMessageSchema = z.object({
  body: z.string().trim().min(1).max(5000).optional(),
  kind: z.enum(CONVERSATION_MESSAGE_KINDS).default("TEXT"),
  replyToId: z.coerce.number().int().positive().optional(),
  clientMessageId: z.string().uuid().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
}).superRefine((data, ctx) => {
  if (data.kind === "TEXT" && !data.body) {
    ctx.addIssue({ code: "custom", message: "متن پیام الزامی است.", path: ["body"] });
  }

  if (data.kind === "LISTING_CARD" && !data.metadata) {
    ctx.addIssue({ code: "custom", message: "metadata برای کارت آگهی الزامی است.", path: ["metadata"] });
  }
});

export const MarkReadSchema = z.object({
  lastReadMessageId: z.coerce.number().int().positive(),
});

export const UpdatePreferencesSchema = z.object({
  isPinned: z.boolean().optional(),
  notificationLevel: z.enum(CONVERSATION_NOTIFICATION_LEVELS).optional(),
  mutedUntil: z.coerce.date().nullable().optional(),
});

export type InboxQuerySchemaType = z.infer<typeof InboxQuerySchema>;
export type MessagesQuerySchemaType = z.infer<typeof MessagesQuerySchema>;
export type CreateDirectConversationSchemaType = z.infer<typeof CreateDirectConversationSchema>;
export type CreateContextConversationSchemaType = z.infer<typeof CreateContextConversationSchema>;
export type SendMessageSchemaType = z.infer<typeof SendMessageSchema>;
export type MarkReadSchemaType = z.infer<typeof MarkReadSchema>;
export type UpdatePreferencesSchemaType = z.infer<typeof UpdatePreferencesSchema>;

export const CONTEXT_TYPES = CONVERSATION_CONTEXT_TYPES;
