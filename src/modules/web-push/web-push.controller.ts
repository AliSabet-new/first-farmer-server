import { ApiResponse, catchAsync } from "@/core";

import type {
  RemoveWebPushSubscriptionSchemaType,
  SaveWebPushSubscriptionSchemaType,
} from "@/modules/web-push/web-push.dto";
import { webPushServiceInstance, WebPushService } from "@/modules/web-push/web-push.service";

export class WebPushController {
  constructor(private readonly service: WebPushService) {}

  publicKey = catchAsync(async (_req, res) => {
    res.json(ApiResponse.success({ publicKey: this.service.publicKey(), enabled: this.service.isConfigured() }));
  });

  save = catchAsync<SaveWebPushSubscriptionSchemaType>(async (req, res) => {
    const body = req.body as SaveWebPushSubscriptionSchemaType;
    await this.service.saveSubscription(req.userId!, {
      endpoint: body.endpoint,
      p256dh: body.keys.p256dh,
      auth: body.keys.auth,
      userAgent: req.get("user-agent"),
    });
    res.status(201).json(ApiResponse.success(null, "اعلان مرورگر روشن شد"));
  });

  remove = catchAsync<RemoveWebPushSubscriptionSchemaType>(async (req, res) => {
    const body = req.body as RemoveWebPushSubscriptionSchemaType;
    await this.service.removeSubscription(req.userId!, body.endpoint);
    res.json(ApiResponse.success(null, "اعلان مرورگر خاموش شد"));
  });
}

export const webPushControllerInstance = new WebPushController(webPushServiceInstance);
