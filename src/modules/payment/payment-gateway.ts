import { AppError } from "@/core";

export type PaymentGatewayTarget = "bazaar" | "myket" | "googleplay";

type PaymentGatewayConfig =
  | { enabled: true; provider: "SEP"; label: string }
  | { enabled: false; provider: null; label: string };

export const PAYMENT_GATEWAYS: Record<PaymentGatewayTarget, PaymentGatewayConfig> = {
  bazaar: { enabled: false, provider: null, label: "بازار" },
  myket: { enabled: false, provider: null, label: "مایکت" },
  googleplay: { enabled: true, provider: "SEP", label: "Google Play" },
};

export function resolvePaymentGatewayTarget(target?: string | null): PaymentGatewayTarget {
  const normalized = target?.trim().toLowerCase();
  if (normalized === "none") return "googleplay";
  if (normalized === "bazaar" || normalized === "bazar" || normalized === "بازار") {
    return "bazaar";
  }
  if (normalized === "myket" || normalized === "مایکت") return "myket";
  if (
    normalized === "googleplay" ||
    normalized === "google-play" ||
    normalized === "google_play" ||
    normalized === "گوگل‌پلی"
  ) {
    return "googleplay";
  }
  return "googleplay";
}

export function requirePaymentGateway(target?: string | null) {
  const gateway = PAYMENT_GATEWAYS[resolvePaymentGatewayTarget(target)];
  if (!gateway.enabled) {
    throw new AppError("به زودی !", 503);
  }
  return gateway;
}
