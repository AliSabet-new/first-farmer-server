import { conversationMembers, conversationMessages, conversations, users } from "@/config";

export const CONVERSATION_WS_EVENTS = {
  MESSAGE: "conversation:message",
  READ: "conversation:read",
  UNREAD_COUNT: "conversation:unread-count",
  TYPING: "conversation:typing",
  VIEWING: "conversation:viewing",
  ERROR: "conversation:error",
} as const;

export const DEFAULT_MESSAGE_PAGE_SIZE = 30;
export const MAX_MESSAGE_PAGE_SIZE = 50;
export const MESSAGE_PREVIEW_MAX_LENGTH = 255;

export const USER_PEER_SELECT = {
  id: users.id,
  firstName: users.firstName,
  lastName: users.lastName,
  avatar: users.avatar,
};

export const INBOX_ROW_SELECT = {
  conversationId: conversations.id,
  publicId: conversations.publicId,
  kind: conversations.kind,
  title: conversations.title,
  avatarPath: conversations.avatarPath,
  contextType: conversations.contextType,
  contextId: conversations.contextId,
  lastMessageId: conversations.lastMessageId,
  lastMessageAt: conversations.lastMessageAt,
  lastMessagePreview: conversations.lastMessagePreview,
  memberCount: conversations.memberCount,
  unreadCount: conversationMembers.unreadCount,
  isPinned: conversationMembers.isPinned,
  lastReadMessageId: conversationMembers.lastReadMessageId,
  notificationLevel: conversationMembers.notificationLevel,
  mutedUntil: conversationMembers.mutedUntil,
  joinedAt: conversationMembers.joinedAt,
};

export const CONVERSATION_DETAIL_SELECT = {
  publicId: conversations.publicId,
  kind: conversations.kind,
  title: conversations.title,
  avatarPath: conversations.avatarPath,
  contextType: conversations.contextType,
  contextId: conversations.contextId,
  lastMessageId: conversations.lastMessageId,
  lastMessageAt: conversations.lastMessageAt,
  lastMessagePreview: conversations.lastMessagePreview,
  memberCount: conversations.memberCount,
  messageCount: conversations.messageCount,
  createdAt: conversations.createdAt,
};

export const MEMBER_STATE_SELECT = {
  unreadCount: conversationMembers.unreadCount,
  isPinned: conversationMembers.isPinned,
  lastReadMessageId: conversationMembers.lastReadMessageId,
  notificationLevel: conversationMembers.notificationLevel,
  mutedUntil: conversationMembers.mutedUntil,
  role: conversationMembers.role,
  joinedAt: conversationMembers.joinedAt,
};

export const MESSAGE_SELECT = {
  id: conversationMessages.id,
  senderUserId: conversationMessages.senderUserId,
  kind: conversationMessages.kind,
  body: conversationMessages.body,
  metadata: conversationMessages.metadata,
  replyToId: conversationMessages.replyToId,
  clientMessageId: conversationMessages.clientMessageId,
  editedAt: conversationMessages.editedAt,
  createdAt: conversationMessages.createdAt,
};
