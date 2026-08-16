import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import { paymentControllerInstance } from "@modules/payment/payment.controller";
import { PaymentPublicIdParamSchema, WalletTopUpInitiateBodySchema } from "@modules/payment/payment.dto";

const router = Router();

router.post("/sep/callback", paymentControllerInstance.sepCallback);
router.get("/sep/callback", paymentControllerInstance.sepCallback);

router.post(
  "/sep/initiate",
  authMiddlewareInstance.authenticate,
  validate({ body: WalletTopUpInitiateBodySchema }),
  paymentControllerInstance.initiateTopUp,
);

router.get(
  "/mine/:publicId",
  authMiddlewareInstance.authenticate,
  validate({ params: PaymentPublicIdParamSchema }),
  paymentControllerInstance.getMine,
);

export { router as paymentRoutes };
