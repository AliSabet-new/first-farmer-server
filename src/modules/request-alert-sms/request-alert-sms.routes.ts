import { Router } from "express";
import { z } from "zod";

import { ApiResponse, authMiddlewareInstance, catchAsync, validate } from "@/core";

import { requestAlertSmsServiceInstance } from "@modules/request-alert-sms/request-alert-sms.service";

const PackSchema = z.object({
  pack: z.enum(["PACK_20", "PACK_50", "PACK_100"]),
});

const router = Router();
router.use(authMiddlewareInstance.authenticate);

router.get(
  "/",
  catchAsync(async (req, res) => {
    const data = await requestAlertSmsServiceInstance.getMyQuota(req.userId!);
    res.json(ApiResponse.success(data));
  }),
);

router.post(
  "/packs",
  validate({ body: PackSchema }),
  catchAsync(async (req, res) => {
    const data = await requestAlertSmsServiceInstance.purchasePack(req.userId!, req.body.pack);
    res.status(201).json(ApiResponse.success(data, "بسته پیامک خریداری شد"));
  }),
);

export const requestAlertSmsRoutes = router;
