import { ApiResponse, catchAsync } from "@/core";

import {
  listingPromotionServiceInstance,
  ListingPromotionService,
} from "@modules/listing-promotion/listing-promotion.service";
import type { ListingPromotionPurchaseBodyType } from "@modules/listing-promotion/listing-promotion.dto";

export class ListingPromotionController {
  constructor(private readonly service: ListingPromotionService) {}

  getFees = catchAsync(async (_req, res) => {
    const data = await this.service.getFees();
    res.json(ApiResponse.success(data));
  });

  purchase = catchAsync<ListingPromotionPurchaseBodyType>(async (req, res) => {
    const data = await this.service.purchase(
      req.userId!,
      req.params.entity,
      Number(req.params.id),
      req.body,
      req.get("x-target"),
    );
    const redirected = data.outcome === "GATEWAY_REDIRECT";
    res.json(
      ApiResponse.success(
        data,
        redirected ? "در حال انتقال به درگاه پرداخت" : "ارتقاء با موفقیت انجام شد",
      ),
    );
  });
}

export const listingPromotionControllerInstance = new ListingPromotionController(
  listingPromotionServiceInstance,
);
