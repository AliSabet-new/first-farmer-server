import { ApiResponse, AppError, analyticsServiceInstance, catchAsync } from "@/core";

import type { EntryChannelBodyType } from "@modules/entry-channel/entry-channel.dto";

export class EntryChannelController {
  record = catchAsync(async (req, res) => {
    const body = req.body as EntryChannelBodyType;
    const sessionPublicId = req.trackSessionPublicId;
    const visitorHash = req.visitorHash;

    if (!sessionPublicId || !visitorHash) {
      throw new AppError("نشست نامعتبر است", 400);
    }

    const data = await analyticsServiceInstance.recordEntry({
      sessionPublicId,
      userId: req.userId,
      visitorHash,
      userAgent: req.headers["user-agent"],
      channel: body.channel,
      path: body.path,
    });

    res.json(ApiResponse.success(data, "ورود ثبت شد"));
  });
}

export const entryChannelControllerInstance = new EntryChannelController();
