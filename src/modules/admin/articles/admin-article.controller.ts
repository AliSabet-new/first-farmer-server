import { FileHelpers, fileHelpers, IMAGE_SIZES } from "@/common";
import { ApiResponse, catchAsync } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

import { AdminUtils } from "@modules/admin/admin.utils";
import { AdminArticleService, adminArticleService } from "@modules/admin/articles/admin-article.service";
import type {
  AdminArticleCreateBodyType,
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
