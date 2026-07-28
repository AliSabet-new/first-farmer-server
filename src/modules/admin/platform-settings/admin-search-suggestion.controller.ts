import { ApiResponse, catchAsync } from "@/core";

import {
  AdminSearchSuggestionService,
  adminSearchSuggestionService,
} from "@modules/admin/platform-settings/admin-search-suggestion.service";
import type {
  AdminSearchSuggestionBodyType,
  AdminSearchSuggestionSettingsBodyType,
  AdminSearchSuggestionBlockTermBodyType,
  AdminSearchSuggestionUpdateBodyType,
} from "@modules/admin/platform-settings/admin-platform-settings.dto";

export class AdminSearchSuggestionController {
  constructor(private readonly service: AdminSearchSuggestionService) {}

  list = catchAsync(async (_req, res) => {
    const data = await this.service.list();
    res.json(ApiResponse.success(data));
  });

  create = catchAsync<AdminSearchSuggestionBodyType>(async (req, res) => {
    const data = await this.service.create(req.userId!, req.body);
    res.status(201).json(ApiResponse.success(data, "پیشنهاد جستجو اضافه شد"));
  });

  update = catchAsync<AdminSearchSuggestionUpdateBodyType>(async (req, res) => {
    const data = await this.service.update(req.userId!, req.params.itemId, req.body);
    res.json(ApiResponse.success(data, "پیشنهاد جستجو به‌روزرسانی شد"));
  });

  remove = catchAsync(async (req, res) => {
    const data = await this.service.remove(req.userId!, req.params.itemId);
    res.json(ApiResponse.success(data, "پیشنهاد جستجو حذف شد"));
  });

  updateSettings = catchAsync<AdminSearchSuggestionSettingsBodyType>(async (req, res) => {
    const data = await this.service.updateSettings(req.userId!, req.body);
    res.json(ApiResponse.success(data, "تنظیمات پیشنهادهای جستجو به‌روزرسانی شد"));
  });

  blockTrendingTerm = catchAsync<AdminSearchSuggestionBlockTermBodyType>(async (req, res) => {
    const data = await this.service.blockTrendingTerm(req.userId!, req.body.term);
    res.json(ApiResponse.success(data, "عبارت از پیشنهادهای پرطرفدار پنهان شد"));
  });

  purgeTrendingTerm = catchAsync<AdminSearchSuggestionBlockTermBodyType>(async (req, res) => {
    const data = await this.service.purgeTrendingTerm(req.body.term);
    res.json(ApiResponse.success(data, "جستجوهای کاربران برای این عبارت حذف شد"));
  });
}

export const adminSearchSuggestionController = new AdminSearchSuggestionController(adminSearchSuggestionService);
