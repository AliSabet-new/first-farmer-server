import { ApiResponse, catchAsync } from "@/core";

import { blogServiceInstance, BlogService } from "@modules/blog/blog.service";
import type { BlogFeedQuerySchemaType, BlogRecommendedQuerySchemaType } from "@modules/blog/blog.dto";

export class BlogController {
  constructor(private readonly service: BlogService) {}

  listTags = catchAsync(async (_req, res) => {
    const data = await this.service.listTags();
    res.json(ApiResponse.success(data, "برچسب‌های مجله"));
  });

  listPosts = catchAsync(async (req, res) => {
    const query = req.validatedQuery as BlogFeedQuerySchemaType;
    const result = await this.service.listPosts(query);
    res.json(ApiResponse.success(result, "فهرست مقالات مجله"));
  });

  getSpotlight = catchAsync(async (_req, res) => {
    const data = await this.service.getSpotlight();
    res.json(ApiResponse.success(data, data ? "مقاله ویژه" : "مقاله ویژه‌ای یافت نشد"));
  });

  listRecommended = catchAsync(async (req, res) => {
    const query = req.validatedQuery as BlogRecommendedQuerySchemaType;
    const data = await this.service.listRecommended(query);
    res.json(ApiResponse.success(data, "مقالات پیشنهادی"));
  });

  getPostById = catchAsync(async (req, res) => {
    const data = await this.service.getPostById(Number(req.params.id));
    res.json(ApiResponse.success(data, "مقاله یافت شد"));
  });

  listPodcastGroups = catchAsync(async (_req, res) => {
    const data = await this.service.listPodcastGroups();
    res.json(ApiResponse.success(data, "گروه‌های پادکست"));
  });

  getPodcastGroupBySlug = catchAsync(async (req, res) => {
    const data = await this.service.getPodcastGroupBySlug(String(req.params.slug));
    res.json(ApiResponse.success(data, "گروه پادکست"));
  });
}

export const blogControllerInstance = new BlogController(blogServiceInstance);
