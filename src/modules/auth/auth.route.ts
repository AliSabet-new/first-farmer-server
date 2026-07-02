import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import { authController } from "@modules/auth/auth.controller";
import { LogoutSchema, OtpLoginSchema, VerifyOtpSchema } from "@modules/auth/auth.dto";

const router = Router();

router.post(
  "/otp-login",
  validate({
    body: OtpLoginSchema,
  }),
  authController.otpLogin,
);

router.post("/otp-verify", validate({ body: VerifyOtpSchema }), authController.otpVerfiy);

router.post("/refresh", authController.refresh);

router.post("/logout", authMiddlewareInstance.authenticate, validate({ body: LogoutSchema }), authController.logout);

export { router as authRoutes };
