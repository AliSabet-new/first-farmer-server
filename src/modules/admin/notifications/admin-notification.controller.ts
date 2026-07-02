import { ApiResponse, catchAsync } from "@/core";

import { AdminUtils } from "@modules/admin/admin.utils";
import { AdminNotificationService, adminNotificationService } from "@modules/admin/notifications/admin-notification.service";

import type {
  CreateNotificationBodyType,
  FindNotificationsQueryType,
  UpdateNotificationBodyType,
} from "@modules/admin/notifications/admin-notification.dto";

export class AdminNotificationController {
  constructor(private readonly service: AdminNotificationService) {}

  find = catchAsync(async (req, res) => {
    const query = req.validatedQuery as FindNotificationsQueryType;
    const result = await this.service.find(query);
    res.json(ApiResponse.success(result));
  });

  findOne = catchAsync(async (req, res) => {
    const data = await this.service.findOne(AdminUtils.parseId(req));
    res.json(ApiResponse.success(data));
  });

  create = catchAsync<CreateNotificationBodyType>(async (req, res) => {
    const notification = await this.service.create(req.body);
    res.status(201).json(ApiResponse.success(notification, "اعلان با موفقیت ایجاد و ارسال شد"));
  });

  update = catchAsync<UpdateNotificationBodyType>(async (req, res) => {
    const notification = await this.service.update(AdminUtils.parseId(req), req.body);
    res.json(ApiResponse.success(notification, "اعلان با موفقیت به‌روزرسانی شد"));
  });

  remove = catchAsync(async (req, res) => {
    const data = await this.service.remove(AdminUtils.parseId(req));
    res.json(ApiResponse.success(data, "اعلان حذف شد"));
  });
}

export const adminNotificationController = new AdminNotificationController(adminNotificationService);
