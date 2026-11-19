import { ApiResponse, catchAsync } from "@/core";

import { searchServiceInstance, SearchService } from "@modules/search/search.service";
import type { SearchQuerySchemaType } from "@modules/search/search.dto";

export class SearchController {
  constructor(private readonly service: SearchService) {}

  search = catchAsync(async (req, res) => {
    const { q, scope, forceOriginal } = req.validatedQuery as SearchQuerySchemaType;
    const data = await this.service.search(q, req.userId, scope, Boolean(forceOriginal));
    res.json(ApiResponse.success(data, "نتایج جستجو"));
  });

  getSuggestions = catchAsync(async (_req, res) => {
    const data = await this.service.getSuggestions();
    res.json(ApiResponse.success(data, "پیشنهادهای جستجو"));
  });
}

export const searchControllerInstance = new SearchController(searchServiceInstance);
