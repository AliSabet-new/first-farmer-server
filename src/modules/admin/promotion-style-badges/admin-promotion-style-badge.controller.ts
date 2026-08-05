import { ApiResponse, catchAsync } from "@/core";

import { adminPromotionStyleBadgeService } from "@modules/admin/promotion-style-badges/admin-promotion-style-badge.service";
import type {
  AdminPromotionStyleBadgeCreateBodyType,
  AdminPromotionStyleBadgeUpdateBodyType,
} from "@modules/promotion-style-badge/promotion-style-badge.dto";

export class AdminPromotionStyleBadgeController {
  find = catchAsync(async (_req, res) => {
    const data = await adminPromotionStyleBadgeService.find();
    res.json(ApiResponse.success(data));
  });

  findOne = catchAsync(async (req, res) => {
    const data = await adminPromotionStyleBadgeService.findOne(Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  create = catchAsync<AdminPromotionStyleBadgeCreateBodyType>(async (req, res) => {
    const created = await adminPromotionStyleBadgeService.create(req.body);
    res.status(201).json(ApiResponse.success(created, "برچسب فروش ویژه ایجاد شد"));
  });

  update = catchAsync<AdminPromotionStyleBadgeUpdateBodyType>(async (req, res) => {
    const updated = await adminPromotionStyleBadgeService.update(Number(req.params.id), req.body);
    res.json(ApiResponse.success(updated, "برچسب فروش ویژه به‌روزرسانی شد"));
  });

  remove = catchAsync(async (req, res) => {
    const data = await adminPromotionStyleBadgeService.remove(Number(req.params.id));
    res.json(ApiResponse.success(data, "برچسب فروش ویژه حذف شد"));
  });
}

export const adminPromotionStyleBadgeController = new AdminPromotionStyleBadgeController();
