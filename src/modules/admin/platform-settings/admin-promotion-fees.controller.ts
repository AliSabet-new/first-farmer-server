import { ApiResponse, catchAsync } from "@/core";

import {
  AdminPromotionFeesService,
  adminPromotionFeesService,
} from "@modules/admin/platform-settings/admin-promotion-fees.service";
import type { PromotionFeesSettingsPartial } from "@modules/platform-settings/platform-settings.registry";

export class AdminPromotionFeesController {
  constructor(private readonly service: AdminPromotionFeesService) {}

  get = catchAsync(async (_req, res) => {
    const data = await this.service.get();
    res.json(ApiResponse.success(data));
  });

  update = catchAsync<PromotionFeesSettingsPartial>(async (req, res) => {
    const data = await this.service.update(req.userId!, req.body);
    res.json(ApiResponse.success(data, "تعرفه ارتقا به‌روزرسانی شد"));
  });
}

export const adminPromotionFeesController = new AdminPromotionFeesController(adminPromotionFeesService);
