import { FileHelpers, fileHelpers, IMAGE_SIZES } from "@/common";
import { ApiResponse, catchAsync } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

import { AdminUtils } from "@modules/admin/admin.utils";
import { MAX_EVENT_MEDIA } from "@modules/event/event.constants";
import { AdminEventService, adminEventService } from "@modules/admin/events/admin-event.service";

import type { AdminEventBodyType, AdminEventListQueryType, AdminEventUpdateBodyType } from "@modules/admin/events/admin-event.dto";

export class AdminEventController {
  constructor(
    private readonly service: AdminEventService,
    private readonly files: FileHelpers,
  ) {}

  find = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminEventListQueryType;
    const result = await this.service.find(query);
    res.json(ApiResponse.success(result));
  });

  findOne = catchAsync(async (req, res) => {
    const data = await this.service.findOne(AdminUtils.parseId(req));
    res.json(ApiResponse.success(data));
  });

  create = catchAsync<AdminEventBodyType>(async (req, res) => {
    const media = this.files.getFilesByField(req, "media").map((f) => f.path);
    const data = await this.service.create(req.body, media);
    res.status(201).json(ApiResponse.success(data, "رویداد ایجاد شد"));
  });

  update = catchAsync<AdminEventUpdateBodyType>(async (req, res) => {
    const media = this.files.getFilesByField(req, "media").map((f) => f.path);
    const data = await this.service.update(AdminUtils.parseId(req), req.body, media);
    res.json(ApiResponse.success(data, "رویداد به‌روزرسانی شد"));
  });

  remove = catchAsync(async (req, res) => {
    const data = await this.service.remove(AdminUtils.parseId(req));
    res.json(ApiResponse.success(data, "رویداد حذف شد"));
  });

  addMedia = catchAsync(async (req, res) => {
    const media = this.files.getFilesByField(req, "media").map((f) => f.path);
    const data = await this.service.addMedia(AdminUtils.parseId(req), media);
    res.json(ApiResponse.success(data, "تصاویر رویداد افزوده شد"));
  });

  removeMedia = catchAsync(async (req, res) => {
    const data = await this.service.removeMedia(Number(req.params.mediaId));
    res.json(ApiResponse.success(data, "تصویر حذف شد"));
  });
}

export const adminEventController = new AdminEventController(adminEventService, fileHelpers);

export const adminEventMediaUpload = uploadMiddleware.multiple(
  "media",
  MAX_EVENT_MEDIA,
  {
    destination: "./public/events",
    allowedExtensions: uploadMiddleware.getExtensionPreset("images"),
  },
  { format: "webp", quality: 82, resize: IMAGE_SIZES.LARGE },
);
