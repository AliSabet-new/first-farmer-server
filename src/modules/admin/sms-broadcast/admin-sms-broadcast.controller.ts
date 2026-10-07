import { ApiResponse, catchAsync } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";
import { createErrorWithMessage, Errors } from "@/common";

import {
  adminSmsBroadcastService,
  type SmsBroadcastKind,
} from "@modules/admin/sms-broadcast/admin-sms-broadcast.service";

const KINDS = new Set<SmsBroadcastKind>(["classified", "owner-product", "inputs-equipment", "product-supplier"]);

export class AdminSmsBroadcastController {
  send = catchAsync(async (req, res) => {
    const kind = String(req.body?.kind ?? "");
    if (!KINDS.has(kind as SmsBroadcastKind)) {
      throw createErrorWithMessage(Errors.BadRequest, "نوع ارسال نامعتبر است.");
    }
    if (!req.file?.path) {
      throw createErrorWithMessage(Errors.BadRequest, "فایل اکسل را انتخاب کنید.");
    }
    const data = await adminSmsBroadcastService.sendFromFile(kind as SmsBroadcastKind, req.file.path);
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
