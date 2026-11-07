import { ApiResponse, catchAsync } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";
import { createErrorWithMessage, Errors } from "@/common";

import {
  adminSmsBroadcastService,
  type SmsBroadcastKind,
} from "@modules/admin/sms-broadcast/admin-sms-broadcast.service";

const KINDS = new Set<SmsBroadcastKind>(["classified", "owner-product", "inputs-equipment", "product-supplier"]);

export class AdminSmsBroadcastController {
  list = catchAsync(async (_req, res) => {
    res.json(ApiResponse.success(await adminSmsBroadcastService.listContacts()));
  });

  preview = catchAsync(async (req, res) => {
    const kind = String(req.body?.kind ?? "");
    if (!KINDS.has(kind as SmsBroadcastKind)) {
      throw createErrorWithMessage(Errors.BadRequest, "نوع ارسال نامعتبر است.");
    }
    if (!req.file?.path) {
      throw createErrorWithMessage(Errors.BadRequest, "فایل اکسل را انتخاب کنید.");
    }
    const data = await adminSmsBroadcastService.previewFromFile(kind as SmsBroadcastKind, req.file.path);
    res.json(ApiResponse.success(data));
  });

  send = catchAsync(async (req, res) => {
    const kind = String(req.body?.kind ?? "");
    if (!KINDS.has(kind as SmsBroadcastKind)) {
      throw createErrorWithMessage(Errors.BadRequest, "نوع ارسال نامعتبر است.");
    }
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    const data = await adminSmsBroadcastService.sendSelected(kind as SmsBroadcastKind, rows);
    res.json(ApiResponse.success(data));
  });

  keep = catchAsync(async (req, res) => {
    const kind = String(req.body?.kind ?? "");
    if (!KINDS.has(kind as SmsBroadcastKind)) {
      throw createErrorWithMessage(Errors.BadRequest, "نوع ارسال نامعتبر است.");
    }
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    const data = await adminSmsBroadcastService.keepNonUsers(kind as SmsBroadcastKind, rows);
    res.json(ApiResponse.success(data));
  });
}

export const adminSmsBroadcastController = new AdminSmsBroadcastController();

export const adminSmsBroadcastUpload = uploadMiddleware.single(
  "file",
  {
    destination: "./tmp/sms-broadcast",
    allowedExtensions: [".xlsx", ".xls"],
    allowedMimeTypes: [
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/vnd.ms-excel",
      "application/octet-stream",
    ],
    strictValidation: false,
    maxFileSize: 5 * 1024 * 1024,
  },
  { enabled: false },
);
