import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import { referralControllerInstance } from "@modules/referral/referral.controller";
import { ReferralCheckPhoneBody } from "@modules/referral/referral.dto";

const router = Router();

router.use(authMiddlewareInstance.authenticate);
router.get("/mine", referralControllerInstance.getMine);
router.post(
  "/check-invite-phone",
  validate({ body: ReferralCheckPhoneBody }),
  referralControllerInstance.checkInvitePhone,
);

export { router as referralRoutes };
