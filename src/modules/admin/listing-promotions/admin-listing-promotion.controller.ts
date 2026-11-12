import { ApiResponse, catchAsync } from "@/core";
import { AdminUtils } from "@modules/admin/admin.utils";
import { adminListingPromotionServiceInstance } from "@modules/admin/listing-promotions/admin-listing-promotion.service";
import type { AdminListingPromotionRecordsQueryType } from "@modules/admin/listing-promotions/admin-listing-promotion.dto";
import { listingPromotionServiceInstance } from "@modules/listing-promotion/listing-promotion.service";
import type { AdminListingPromotionGrantBodyType } from "@modules/listing-promotion/listing-promotion.dto";

export class AdminListingPromotionController {
  listRecords = catchAsync(async (req, res) => {
    const data = await adminListingPromotionServiceInstance.listRecords(
      req.query as unknown as AdminListingPromotionRecordsQueryType,
    );
    res.json(ApiResponse.success(data));
  });

  getRecord = catchAsync(async (req, res) => {
    const data = await adminListingPromotionServiceInstance.getRecord(AdminUtils.parseId(req));
    res.json(ApiResponse.success(data));
  });

  grant = catchAsync<AdminListingPromotionGrantBodyType>(async (req, res) => {
    const data = await listingPromotionServiceInstance.grantPromotion(
      req.params.entity,
      Number(req.params.id),
      req.body,
      req.userId,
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
