import { ApiResponse, catchAsync } from "@/core";

import { NotificationService, notificationServiceInstance } from "@modules/notification/notification.service";

import type { NotificationListQueryType, UserNotificationBulkDeleteBodyType } from "@modules/notification/notification.dto";

export class NotificationController {
  constructor(private readonly service: NotificationService) {}

  list = catchAsync(async (req, res) => {
    const query: NotificationListQueryType = (req.validatedQuery as NotificationListQueryType | undefined) ?? {
      page: 0,
      limit: 5,
      unreadOnly: false,
    };
    const result = await this.service.list(req.userId!, query);
    res.json(ApiResponse.success(result));
  });

  getOne = catchAsync(async (req, res) => {
    const data = await this.service.getOne(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  markAsRead = catchAsync(async (req, res) => {
    const data = await this.service.markAsRead(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data, "اعلان خوانده شد"));
  });

  markAllAsRead = catchAsync(async (req, res) => {
    const data = await this.service.markAllAsRead(req.userId!);
    res.json(ApiResponse.success(data, "همه اعلان‌ها خوانده شدند"));
  });

  remove = catchAsync(async (req, res) => {
    const data = await this.service.remove(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data, "اعلان حذف شد"));
  });

  bulkRemove = catchAsync(async (req, res) => {
    const data = await this.service.bulkRemove(req.userId!, req.body as UserNotificationBulkDeleteBodyType);
    res.json(ApiResponse.success(data, "اعلان‌ها حذف شدند"));
  });

  unreadCount = catchAsync(async (req, res) => {
    const data = await this.service.unreadCount(req.userId!);
    res.json(ApiResponse.success(data));
  });
}

export const notificationControllerInstance = new NotificationController(notificationServiceInstance);
