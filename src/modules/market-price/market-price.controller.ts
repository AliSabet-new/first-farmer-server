import { ApiResponse, catchAsync } from "@/core";

import { marketPriceServiceInstance, MarketPriceService } from "@modules/market-price/market-price.service";
import type { MarketPriceLandingQuerySchemaType } from "@modules/market-price/market-price.dto";

export class MarketPriceController {
  constructor(private readonly service: MarketPriceService) {}

  listHubs = catchAsync(async (_req, res) => {
    const data = await this.service.listActiveHubs();
    res.json(ApiResponse.success(data));
  });

  listLanding = catchAsync(async (req, res) => {
    const query = req.validatedQuery as MarketPriceLandingQuerySchemaType;
    const data = await this.service.listLanding(query);
    res.json(ApiResponse.success(data));
  });
}

export const marketPriceControllerInstance = new MarketPriceController(marketPriceServiceInstance);
