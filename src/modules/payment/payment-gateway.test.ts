import { describe, expect, it } from "bun:test";

import {
  PAYMENT_GATEWAYS,
  requirePaymentGateway,
  resolvePaymentGatewayTarget,
} from "@modules/payment/payment-gateway";

describe("payment gateway target resolution", () => {
  it("uses the default SEP gateway when the target is missing or none", () => {
    expect(resolvePaymentGatewayTarget()).toBe("default");
    expect(resolvePaymentGatewayTarget("none")).toBe("default");
    expect(PAYMENT_GATEWAYS.default).toEqual({
      enabled: true,
      provider: "SEP",
      label: "درگاه پیش‌فرض",
    });
  });

  it("resolves store targets to empty, disabled gateways", () => {
    expect(resolvePaymentGatewayTarget("bazaar")).toBe("bazaar");
    expect(resolvePaymentGatewayTarget("مایکت")).toBe("myket");
    expect(resolvePaymentGatewayTarget("googleplay")).toBe("googleplay");

    expect(PAYMENT_GATEWAYS.bazaar.enabled).toBe(false);
    expect(PAYMENT_GATEWAYS.myket.enabled).toBe(false);
    expect(PAYMENT_GATEWAYS.googleplay.enabled).toBe(false);

    expect(() => requirePaymentGateway("bazaar")).toThrow("درگاه پرداخت بازار هنوز فعال نشده است.");
    expect(() => requirePaymentGateway("myket")).toThrow("درگاه پرداخت مایکت هنوز فعال نشده است.");
    expect(() => requirePaymentGateway("googleplay")).toThrow(
      "درگاه پرداخت Google Play هنوز فعال نشده است.",
    );
  });
});
