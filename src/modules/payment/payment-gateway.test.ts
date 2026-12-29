import { describe, expect, it } from "bun:test";

import {
  PAYMENT_GATEWAYS,
  requirePaymentGateway,
  resolvePaymentGatewayTarget,
} from "@modules/payment/payment-gateway";

describe("payment gateway target resolution", () => {
  it("uses the existing SEP gateway for Google Play and missing/default targets", () => {
    expect(resolvePaymentGatewayTarget()).toBe("googleplay");
    expect(resolvePaymentGatewayTarget(null)).toBe("googleplay");
    expect(resolvePaymentGatewayTarget("none")).toBe("googleplay");
    expect(PAYMENT_GATEWAYS.googleplay).toEqual({
      enabled: true,
      provider: "SEP",
      label: "Google Play",
    });
    expect(requirePaymentGateway()).toEqual(PAYMENT_GATEWAYS.googleplay);
    expect(requirePaymentGateway("googleplay")).toEqual(PAYMENT_GATEWAYS.googleplay);
  });

  it("resolves Bazaar and Myket to disabled gateways that show the coming-soon message", () => {
    expect(resolvePaymentGatewayTarget("bazaar")).toBe("bazaar");
    expect(resolvePaymentGatewayTarget("مایکت")).toBe("myket");
    expect(resolvePaymentGatewayTarget("googleplay")).toBe("googleplay");

    expect(PAYMENT_GATEWAYS.bazaar.enabled).toBe(false);
    expect(PAYMENT_GATEWAYS.myket.enabled).toBe(false);

    expect(() => requirePaymentGateway("bazaar")).toThrow("به زودی !");
    expect(() => requirePaymentGateway("myket")).toThrow("به زودی !");
  });
});
