import { FileHelpers, fileHelpers } from "@/common";
import { ApiResponse, catchAsync } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

import { conversationMessageServiceInstance, ConversationMessageService } from "@modules/conversation/conversation-message.service";
import { conversationServiceInstance, ConversationService } from "@modules/conversation/conversation.service";
import type {
  CreateContextConversationSchemaType,
  CreateDirectConversationSchemaType,
  InboxQuerySchemaType,
  MarkReadSchemaType,
  MessagesQuerySchemaType,
  SendMessageSchemaType,
  UpdatePreferencesSchemaType,
} from "@modules/conversation/conversation.dto";

export class ConversationController {
  constructor(
    private readonly service: ConversationService,
    private readonly messages: ConversationMessageService,
    private readonly files: FileHelpers,
  ) {}

  listInbox = catchAsync(async (req, res) => {
    const query = req.validatedQuery as InboxQuerySchemaType;
    const result = await this.service.listInbox(req.userId!, query);
    res.json(ApiResponse.success(result));
  });

  unreadCount = catchAsync(async (req, res) => {
    const data = await this.service.getUnreadCount(req.userId!);
    res.json(ApiResponse.success(data));
  });

  getMine = catchAsync(async (req, res) => {
    const data = await this.service.getMine(req.userId!, req.params.publicId);
    res.json(ApiResponse.success(data));
  });

  listMessages = catchAsync(async (req, res) => {
    const query = req.validatedQuery as MessagesQuerySchemaType;
    const result = await this.messages.listMessages(req.userId!, req.params.publicId, query);
    res.json(ApiResponse.success(result));
  });

  createDirect = catchAsync<CreateDirectConversationSchemaType>(async (req, res) => {
    const data = await this.service.findOrCreateDirect(req.userId!, req.body);
    res.status(201).json(ApiResponse.success(data, "گفتگو آماده است"));
  });

  createContext = catchAsync<CreateContextConversationSchemaType>(async (req, res) => {
    const data = await this.service.findOrCreateContext(req.userId!, req.body);
    res.status(201).json(ApiResponse.success(data, "گفتگو درباره آگهی آماده است"));
  });

  sendMessage = catchAsync<SendMessageSchemaType>(async (req, res) => {
    const data = await this.messages.sendMessage(req.userId!, req.params.publicId, req.body, req.role);
    res.status(201).json(ApiResponse.success(data, "پیام ارسال شد"));
  });

  sendAttachment = catchAsync(async (req, res) => {
    const file = this.files.getTypedFile(req);
    const data = await this.messages.sendAttachment(req.userId!, req.params.publicId, {
      path: file.path,
      originalName: file.filename,
      mimeType: file.mimetype,
      size: file.size,
    }, {
      body: typeof req.body.body === "string" ? req.body.body : undefined,
      replyToId: req.body.replyToId ? Number(req.body.replyToId) : undefined,
      clientMessageId: typeof req.body.clientMessageId === "string" ? req.body.clientMessageId : undefined,
    }, req.role);
    res.status(201).json(ApiResponse.success(data, "فایل ارسال شد"));
  });

  markRead = catchAsync<MarkReadSchemaType>(async (req, res) => {
    const data = await this.messages.markRead(req.userId!, req.params.publicId, req.body);
    res.json(ApiResponse.success(data));
  });

  updatePreferences = catchAsync<UpdatePreferencesSchemaType>(async (req, res) => {
    const data = await this.service.updatePreferences(req.userId!, req.params.publicId, req.body);
    res.json(ApiResponse.success(data, "تنظیمات به‌روزرسانی شد"));
  });

  hide = catchAsync(async (req, res) => {
    const data = await this.service.hideConversation(req.userId!, req.params.publicId);
    res.json(ApiResponse.success(data, "گفتگو پنهان شد"));
  });

  deleteMessage = catchAsync(async (req, res) => {
    const data = await this.messages.deleteMessage(
      req.userId!,
      req.params.publicId,
      Number(req.params.messageId),
      req.role,
    );
    res.json(ApiResponse.success(data, "پیام حذف شد"));
  });
}

export const conversationControllerInstance = new ConversationController(
  conversationServiceInstance,
  conversationMessageServiceInstance,
  fileHelpers,
);

export const conversationAttachmentUpload = uploadMiddleware.single(
  "file",
  {
    destination: "./public/conversation-attachments",
    allowedExtensions: uploadMiddleware.getExtensionPreset("images"),
    maxFileSize: 8 * 1024 * 1024,
  },
  // Keep original dimensions — only convert/compress (no crop/resize).
  { format: "webp", quality: 82 },
);
