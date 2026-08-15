import { ApiResponse, catchAsync } from "@/core";

import {
  ProductAnalyticsService,
  productAnalyticsServiceInstance,
} from "@modules/product-analytics/product-analytics.service";
import type { ProductAnalyticsQuerySchemaType } from "@modules/product-analytics/product-analytics.dto";

export class ProductAnalyticsController {
  constructor(private readonly service: ProductAnalyticsService) {}

  ownerProductStats = catchAsync(async (req, res) => {
    const query = req.validatedQuery as ProductAnalyticsQuerySchemaType;
    const data = await this.service.getOwnerProductStats(query);
    res.json(ApiResponse.success(data, "آمار محصولات"));
  });
}

export const productAnalyticsControllerInstance = new ProductAnalyticsController(
  productAnalyticsServiceInstance,
);
