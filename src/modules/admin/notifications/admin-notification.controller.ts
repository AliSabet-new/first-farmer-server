import { ApiResponse, catchAsync } from "@/core";

import { AdminUtils } from "@modules/admin/admin.utils";
import { AdminNotificationService, adminNotificationService } from "@modules/admin/notifications/admin-notification.service";

import type {
  AdminNotificationDeleteQueryType,
  BulkDeleteNotificationsBodyType,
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
    const query = (req.validatedQuery as AdminNotificationDeleteQueryType | undefined) ?? { hard: true };
    const data = await this.service.remove(AdminUtils.parseId(req), query.hard);
    res.json(ApiResponse.success(data, query.hard ? "اعلان برای همیشه حذف شد" : "اعلان حذف شد"));
  });

  bulkRemove = catchAsync<BulkDeleteNotificationsBodyType>(async (req, res) => {
    const data = await this.service.bulkRemove(req.body);
    res.json(
      ApiResponse.success(
        data,
        data.hard ? `${data.deleted} اعلان برای همیشه حذف شد` : `${data.deleted} اعلان حذف شد`,
      ),
    );
  });
}

export const adminNotificationController = new AdminNotificationController(adminNotificationService);
