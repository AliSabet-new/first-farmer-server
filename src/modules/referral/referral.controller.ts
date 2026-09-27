import { ApiResponse, catchAsync } from "@/core";

import { referralServiceInstance, ReferralService } from "@modules/referral/referral.service";
import type { ReferralCheckPhoneBodyType } from "@modules/referral/referral.dto";

export class ReferralController {
  constructor(private readonly service: ReferralService) {}

  getMine = catchAsync(async (req, res) => {
    const data = await this.service.getMine(req.userId!);
    res.json(ApiResponse.success(data));
  });

  listInvitees = catchAsync(async (req, res) => {
    const data = await this.service.listInvitees(req.userId!);
    res.json(ApiResponse.success(data));
  });

  checkInvitePhone = catchAsync(async (req, res) => {
    const body = req.body as ReferralCheckPhoneBodyType;
    const data = await this.service.assertInvitePhoneIsNew(req.userId!, body.phone);
    res.json(ApiResponse.success(data, "شماره برای دعوت مجاز است"));
  });
}

export const referralControllerInstance = new ReferralController(referralServiceInstance);
