import { FileHelpers, fileHelpers, IMAGE_SIZES } from "@/common";
import { ApiResponse, catchAsync } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

import { AdminUtils } from "@modules/admin/admin.utils";
import { AdminArticleService, adminArticleService } from "@modules/admin/articles/admin-article.service";
import type {
  AdminArticleCreateBodyType,
  AdminArticleDeleteBodyImageBodyType,
  AdminArticleListQueryType,
  AdminArticleUpdateBodyType,
} from "@modules/admin/articles/admin-article.dto";

export class AdminArticleController {
  constructor(
    private readonly service: AdminArticleService,
    private readonly files: FileHelpers,
  ) {}

  find = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminArticleListQueryType;
    const result = await this.service.find(query);
    res.json(ApiResponse.success(result));
  });

  findOne = catchAsync(async (req, res) => {
    const data = await this.service.findOne(AdminUtils.parseId(req));
    res.json(ApiResponse.success(data));
  });

  create = catchAsync<AdminArticleCreateBodyType>(async (req, res) => {
    const cover = this.files.getFileByField(req, "cover")?.path;
    const data = await this.service.create(req.userId!, req.body, cover);
    res.status(201).json(ApiResponse.success(data, "مقاله ایجاد شد"));
  });

  update = catchAsync<AdminArticleUpdateBodyType>(async (req, res) => {
    const coverFile = this.files.getFileByField(req, "cover");
    const cover = coverFile?.path;
    const data = await this.service.update(AdminUtils.parseId(req), req.body, cover);
    res.json(ApiResponse.success(data, "مقاله به‌روزرسانی شد"));
  });

  remove = catchAsync(async (req, res) => {
    const data = await this.service.remove(AdminUtils.parseId(req));
    res.json(ApiResponse.success(data, "مقاله حذف شد"));
  });

  deleteBodyImage = catchAsync<AdminArticleDeleteBodyImageBodyType>(async (req, res) => {
    const data = await this.service.deleteBodyImage(req.body.path);
    res.json(ApiResponse.success(data, "تصویر حذف شد"));
  });

  uploadBodyImage = catchAsync(async (req, res) => {
    const file = this.files.getFileByField(req, "image");
    if (!file?.path) {
      res.status(400).json(ApiResponse.error("فایل تصویر ارسال نشده است."));
      return;
    }

    const path = file.path.replace(/^\.\//, "").replace(/\\/g, "/");
    res.json(ApiResponse.success({ path, url: file.url }, "تصویر آپلود شد"));
  });

  uploadAudio = catchAsync(async (req, res) => {
    const file = this.files.getFileByField(req, "audio");
    if (!file?.path) {
      res.status(400).json(ApiResponse.error("فایل صوتی ارسال نشده است."));
      return;
    }

    const data = await this.service.setAudio(AdminUtils.parseId(req), file.path);
    res.json(ApiResponse.success(data, "فایل صوتی پادکست ذخیره شد"));
  });
}

export const adminArticleController = new AdminArticleController(adminArticleService, fileHelpers);

export const adminArticleCoverUpload = uploadMiddleware.single(
  "cover",
  {
    destination: "./public/articles",
    allowedExtensions: uploadMiddleware.getExtensionPreset("images"),
  },
  { format: "webp", quality: 82, resize: IMAGE_SIZES.LARGE },
);

export const adminArticleBodyImageUpload = uploadMiddleware.single(
  "image",
  {
    destination: "./public/articles",
    allowedExtensions: uploadMiddleware.getExtensionPreset("images"),
  },
  {
    format: "webp",
    quality: 82,
    resize: { width: 1200, height: 2400, fit: "inside" },
  },
);

export const adminArticleAudioUpload = uploadMiddleware.single(
  "audio",
  {
    destination: "./public/articles",
    maxFileSize: 80 * 1024 * 1024,
    allowedExtensions: uploadMiddleware.getExtensionPreset("audio"),
    allowedMimeTypes: [
      "audio/mpeg",
      "audio/mp3",
      "audio/wav",
      "audio/x-wav",
      "audio/ogg",
      "audio/mp4",
      "audio/m4a",
      "audio/x-m4a",
      "audio/aac",
      "audio/flac",
      "application/octet-stream",
    ],
    strictValidation: false,
  },
  { enabled: false, format: "original" },
);
