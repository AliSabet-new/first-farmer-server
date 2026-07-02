import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import {
  conversationAttachmentUpload,
  conversationControllerInstance,
} from "@modules/conversation/conversation.controller";
import {
  ConversationMessageParamSchema,
  ConversationPublicIdParamSchema,
  CreateContextConversationSchema,
  CreateDirectConversationSchema,
  InboxQuerySchema,
  MarkReadSchema,
  MessagesQuerySchema,
  SendMessageSchema,
  UpdatePreferencesSchema,
} from "@modules/conversation/conversation.dto";

const router = Router();

router.use(authMiddlewareInstance.authenticate);

router.get("/mine/unread-count", conversationControllerInstance.unreadCount);
router.get("/mine", validate({ query: InboxQuerySchema }), conversationControllerInstance.listInbox);
router.get(
  "/mine/:publicId/messages",
  validate({ params: ConversationPublicIdParamSchema, query: MessagesQuerySchema }),
  conversationControllerInstance.listMessages,
);
router.get(
  "/mine/:publicId",
  validate({ params: ConversationPublicIdParamSchema }),
  conversationControllerInstance.getMine,
);

router.post("/direct", validate({ body: CreateDirectConversationSchema }), conversationControllerInstance.createDirect);
router.post(
  "/context",
  validate({ body: CreateContextConversationSchema }),
  conversationControllerInstance.createContext,
);

router.post(
  "/mine/:publicId/messages",
  validate({ params: ConversationPublicIdParamSchema, body: SendMessageSchema }),
  conversationControllerInstance.sendMessage,
);
router.post(
  "/mine/:publicId/messages/attachments",
  validate({ params: ConversationPublicIdParamSchema }),
  conversationAttachmentUpload,
  conversationControllerInstance.sendAttachment,
);

router.patch(
  "/mine/:publicId/read",
  validate({ params: ConversationPublicIdParamSchema, body: MarkReadSchema }),
  conversationControllerInstance.markRead,
);
router.patch(
  "/mine/:publicId/preferences",
  validate({ params: ConversationPublicIdParamSchema, body: UpdatePreferencesSchema }),
  conversationControllerInstance.updatePreferences,
);

router.delete(
  "/mine/:publicId",
  validate({ params: ConversationPublicIdParamSchema }),
  conversationControllerInstance.hide,
);
router.delete(
  "/mine/:publicId/messages/:messageId",
  validate({ params: ConversationMessageParamSchema }),
  conversationControllerInstance.deleteMessage,
);

export { router as conversationRoutes };
