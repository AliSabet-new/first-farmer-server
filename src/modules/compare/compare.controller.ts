import { ApiResponse, catchAsync } from "@/core";

import { compareServiceInstance, CompareService } from "@modules/compare/compare.service";
import type {
  CompareHandoffInsightsQuerySchemaType,
  CompareHomeQuerySchemaType,
  CompareMarketplaceQuerySchemaType,
  CompareOverviewQuerySchemaType,
  CompareResolveQuerySchemaType,
  CompareSearchQuerySchemaType,
} from "@modules/compare/compare.dto";

export class CompareController {
  constructor(private readonly service: CompareService) {}

  home = catchAsync(async (req, res) => {
    const query = req.validatedQuery as CompareHomeQuerySchemaType;
    const data = await this.service.getHome(query);
    res.json(ApiResponse.success(data));
  });

  overview = catchAsync(async (req, res) => {
    const query = req.validatedQuery as CompareOverviewQuerySchemaType;
    const data = await this.service.getOverview(query);
    res.json(ApiResponse.success(data));
  });

  search = catchAsync(async (req, res) => {
    const query = req.validatedQuery as CompareSearchQuerySchemaType;
    const data = await this.service.search(query);
    res.json(ApiResponse.success(data));
  });

  resolve = catchAsync(async (req, res) => {
    const query = req.validatedQuery as CompareResolveQuerySchemaType;
    const data = await this.service.resolve(query);
    res.json(ApiResponse.success(data));
  });

  marketplace = catchAsync(async (req, res) => {
    const query = req.validatedQuery as CompareMarketplaceQuerySchemaType;
    const data = await this.service.getMarketplace(query);
    res.json(ApiResponse.success(data));
  });

  handoffInsights = catchAsync(async (req, res) => {
    const query = req.validatedQuery as CompareHandoffInsightsQuerySchemaType;
    const data = await this.service.getHandoffInsights(query);
    res.json(ApiResponse.success(data));
  });
}

export const compareControllerInstance = new CompareController(compareServiceInstance);
