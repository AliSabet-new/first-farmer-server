import { FileHelpers, fileHelpers, IMAGE_SIZES } from "@/common";
import { ApiResponse, catchAsync } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

import { articleServiceInstance, ArticleService } from "@modules/article/article.service";
import type {
  ArticleBreakingNewsQuerySchemaType,
  ArticleFeedQuerySchemaType,
  ArticleMineQuerySchemaType,
  CreateArticleSchemaType,
  UpdateArticleSchemaType,
} from "@modules/article/article.dto";

export class ArticleController {
  constructor(
    private readonly service: ArticleService,
    private readonly files: FileHelpers,
  ) {}

  listFeed = catchAsync(async (req, res) => {
    const query = req.validatedQuery as ArticleFeedQuerySchemaType;
    const result = await this.service.listFeed(query);
    res.json(ApiResponse.success(result, "فهرست مقالات"));
  });

  listBreakingNews = catchAsync(async (req, res) => {
    const query = req.validatedQuery as ArticleBreakingNewsQuerySchemaType;
    const items = await this.service.listBreakingNews(query.limit);
    res.json(ApiResponse.success({ items }, "اخبار فوری"));
  });

  getPublicById = catchAsync(async (req, res) => {
    const data = await this.service.getPublicById(Number(req.params.id));
    res.json(ApiResponse.success(data, "مقاله یافت شد"));
  });

  getPublicBySlug = catchAsync(async (req, res) => {
    const data = await this.service.getPublicBySlug(req.params.slug);
    res.json(ApiResponse.success(data, "مقاله یافت شد"));
  });

  listMine = catchAsync(async (req, res) => {
    const query = req.validatedQuery as ArticleMineQuerySchemaType;
    const result = await this.service.listMine(req.userId!, query);
    res.json(ApiResponse.success(result));
  });

  getMine = catchAsync(async (req, res) => {
    const data = await this.service.getMine(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  create = catchAsync<CreateArticleSchemaType>(async (req, res) => {
    const cover = this.files.getFileByField(req, "cover")?.path;
    const data = await this.service.create(req.userId!, req.body, cover);
    res.status(201).json(ApiResponse.success(data, "مقاله با موفقیت ثبت شد"));
  });

  update = catchAsync<UpdateArticleSchemaType>(async (req, res) => {
    const coverFile = this.files.getFileByField(req, "cover");
    const cover = coverFile?.path;
    const data = await this.service.update(req.userId!, Number(req.params.id), req.body, cover);
    res.json(ApiResponse.success(data, "مقاله به‌روزرسانی شد"));
  });

  remove = catchAsync(async (req, res) => {
    const data = await this.service.remove(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data, "مقاله حذف شد"));
  });
}

export const articleControllerInstance = new ArticleController(articleServiceInstance, fileHelpers);

export const articleCoverUpload = uploadMiddleware.single(
  "cover",
  {
    destination: "./public/articles",
    allowedExtensions: uploadMiddleware.getExtensionPreset("images"),
  },
  { format: "webp", quality: 82, resize: IMAGE_SIZES.LARGE },
);
