import { ApiResponse, catchAsync } from "@/core";

import type { AdminCreateTagBodySchemaType, TagListQuerySchemaType } from "@modules/tag/tag.dto";
import { TagService, tagServiceInstance } from "@modules/tag/tag.service";

export class TagController {
  constructor(private readonly service: TagService) {}

  listContent = catchAsync(async (req, res) => {
    const query = (req.validatedQuery as TagListQuerySchemaType | undefined) ?? {};
    const data = await this.service.listContentTags(query.search);
    res.json(ApiResponse.success(data));
  });

  createContent = catchAsync<AdminCreateTagBodySchemaType>(async (req, res) => {
    const data = await this.service.createContentTag(req.body.name, req.body.slug);
    res.json(ApiResponse.success(data, "برچسب ایجاد شد"));
  });
}

export const tagControllerInstance = new TagController(tagServiceInstance);
