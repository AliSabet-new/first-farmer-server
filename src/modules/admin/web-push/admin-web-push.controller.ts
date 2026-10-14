import { ApiResponse, catchAsync } from "@/core";

import type { AdminSendWebPushSchemaType } from "@/modules/admin/web-push/admin-web-push.dto";
import { adminWebPushServiceInstance, AdminWebPushService } from "@/modules/admin/web-push/admin-web-push.service";

export class AdminWebPushController {
  constructor(private readonly service: AdminWebPushService) {}

  stats = catchAsync(async (_req, res) => {
    res.json(ApiResponse.success(await this.service.stats()));
  });

  send = catchAsync<AdminSendWebPushSchemaType>(async (req, res) => {
    const result = await this.service.send(req.body as AdminSendWebPushSchemaType);
    res.json(ApiResponse.success(result, "اعلان مرورگر ارسال شد"));
  });
}

export const adminWebPushController = new AdminWebPushController(adminWebPushServiceInstance);
