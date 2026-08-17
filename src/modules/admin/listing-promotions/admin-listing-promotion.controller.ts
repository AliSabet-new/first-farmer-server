import { ApiResponse, catchAsync } from "@/core";

import { listingPromotionServiceInstance } from "@modules/listing-promotion/listing-promotion.service";
import type { AdminListingPromotionGrantBodyType } from "@modules/listing-promotion/listing-promotion.dto";

export class AdminListingPromotionController {
  grant = catchAsync<AdminListingPromotionGrantBodyType>(async (req, res) => {
    const data = await listingPromotionServiceInstance.grantPromotion(
      req.params.entity,
      Number(req.params.id),
      req.body,
    );
    res.json(
      ApiResponse.success(
        data,
        req.body.clearPromotion ? "ارتقاء حذف شد" : "ارتقاء با موفقیت اعمال شد",
      ),
    );
  });
}

export const adminListingPromotionController = new AdminListingPromotionController();
