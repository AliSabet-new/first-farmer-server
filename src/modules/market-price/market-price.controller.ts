import { ApiResponse, AppError, catchAsync } from "@/core";

import { marketPriceServiceInstance, MarketPriceService } from "@modules/market-price/market-price.service";
import type {
  MarketPriceHubItemsQuerySchemaType,
  MarketPriceLandingQuerySchemaType,
} from "@modules/market-price/market-price.dto";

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

  listHubItems = catchAsync(async (req, res) => {
    const { hubId } = req.validatedParams as { hubId: number };
    const { search } = req.validatedQuery as MarketPriceHubItemsQuerySchemaType;
    const data = await this.service.listHubPrices(hubId, search);

    if (!data) {
      throw new AppError("میدان قیمت یافت نشد.", 404);
    }

    res.json(ApiResponse.success(data));
  });
}

export const marketPriceControllerInstance = new MarketPriceController(marketPriceServiceInstance);
