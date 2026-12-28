import { AppError } from "@/core";

export type PaymentGatewayTarget = "default" | "bazaar" | "myket" | "googleplay";

type PaymentGatewayConfig =
  | { enabled: true; provider: "SEP"; label: string }
  | { enabled: false; provider: null; label: string };

export const PAYMENT_GATEWAYS: Record<PaymentGatewayTarget, PaymentGatewayConfig> = {
  default: { enabled: true, provider: "SEP", label: "درگاه پیش‌فرض" },
  bazaar: { enabled: false, provider: null, label: "بازار" },
  myket: { enabled: false, provider: null, label: "مایکت" },
  googleplay: { enabled: false, provider: null, label: "Google Play" },
};

export function resolvePaymentGatewayTarget(target?: string | null): PaymentGatewayTarget {
  const normalized = target?.trim().toLowerCase();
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
  return "default";
}

export function requirePaymentGateway(target?: string | null) {
  const gateway = PAYMENT_GATEWAYS[resolvePaymentGatewayTarget(target)];
  if (!gateway.enabled) {
    throw new AppError(`درگاه پرداخت ${gateway.label} هنوز فعال نشده است.`, 503);
  }
  return gateway;
}
