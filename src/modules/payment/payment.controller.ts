import { ApiResponse, catchAsync } from "@/core";

import { PaymentService, paymentServiceInstance } from "@modules/payment/payment.service";
import type { SepCallbackBodyType, WalletTopUpInitiateBodyType } from "@modules/payment/payment.dto";

export class PaymentController {
  constructor(private readonly service: PaymentService) {}

  initiateTopUp = catchAsync<WalletTopUpInitiateBodyType>(async (req, res) => {
    const data = await this.service.initiate({
      userId: req.userId!,
      purpose: "WALLET_TOPUP",
      amount: req.body.amount,
      metadata: { returnPath: "/profile/wallet" },
      target: req.get("x-target"),
    });
    res.json(ApiResponse.success(data, "در حال انتقال به درگاه پرداخت"));
  });

  getMine = catchAsync(async (req, res) => {
    const publicId = String(req.params.publicId ?? "");
    const data = await this.service.getMine(req.userId!, publicId);
    res.json(ApiResponse.success(data));
  });

  sepCallback = catchAsync(async (req, res) => {
    this.service.assertProxySecret(req.headers["x-payment-proxy-secret"]);
    const payload = { ...(req.query as object), ...(req.body as object) } as SepCallbackBodyType;
    const json =
      String(req.headers.accept ?? "").includes("application/json") ||
      String(req.headers["x-payment-proxy"] ?? "") === "1";
    const result = await this.service.handleCallback(payload, { json });

    if (json) {
      res.json(ApiResponse.success({ redirectTo: result.redirectTo }));
      return;
    }

    res.redirect(302, result.redirectTo);
  });
}

export const paymentControllerInstance = new PaymentController(paymentServiceInstance);
