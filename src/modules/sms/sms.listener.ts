// local modules
import { eventEmitterServiceInstance } from "@/core";
import {
  CLIENT_URL,
  FARAZ_SMS_ADV_PATTERN_ID,
  FARAZ_SMS_NUMBER1,
  FARAZ_SMS_NUMBER2,
  FARAZ_SMS_OTP_PATTERN_ID,
  FARAZ_SMS_PROP_PATTERN_ID,
} from "@/common/constants";
import { publicActionUrl } from "@modules/admin/listings/admin-listing-notify.utils";
import { httpClientInstance } from "@/modules/sms/http/http-client";

const NUMBER1 = FARAZ_SMS_NUMBER1;
const NUMBER2 = FARAZ_SMS_NUMBER2;
const OTP_PATTERN_ID = FARAZ_SMS_OTP_PATTERN_ID;
const PROP_PATTERN_ID = FARAZ_SMS_PROP_PATTERN_ID;
const ADV_PATTERN_ID = FARAZ_SMS_ADV_PATTERN_ID;

function pickSender() {
  return Math.random() > 0.5 ? NUMBER1 : NUMBER2;
}

/** Faraz pattern title variable is short (Aval truncates to 13). */
function truncateTitle(title: string, maxLength = 13): string {
  const trimmed = title.trim();
  if (trimmed.length <= maxLength) return trimmed;
  return `${trimmed.slice(0, maxLength)}...`;
}

class SmsService {
  private initialized = false;

  async sendOTP(phone: string, code: string): Promise<void> {
    if (!OTP_PATTERN_ID) {
      console.warn("[SMS] OTP pattern id missing; skip sendOTP");
      return;
    }
    try {
      await httpClientInstance.smsApi().post("/", {
        code: OTP_PATTERN_ID,
        sender: pickSender(),
        recipient: phone,
        variable: { code },
      });
    } catch (error) {
      console.error("[SMS] sendOTP error:", error instanceof Error ? error.message : String(error));
    }
  }

  /** Aval: product/land approved (admin create with send_message). */
  async sendVerifiedProduct(phone: string, title: string, id: number): Promise<void> {
    if (!PROP_PATTERN_ID) {
      console.warn("[SMS] PROP pattern id missing; skip sendVerifiedProduct");
      return;
    }
    try {
      await httpClientInstance.smsApi().post("/", {
        code: PROP_PATTERN_ID,
        sender: pickSender(),
        recipient: phone,
        variable: {
          title: truncateTitle(title),
          link: `${CLIENT_URL}${publicActionUrl("owner-product", id)}`,
        },
      });
    } catch (error) {
      console.error(
        "[SMS] sendVerifiedProduct error:",
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  /** Aval: advertisement approved (admin create with send_message). */
  async sendVerifiedAd(phone: string, title: string, id: number): Promise<void> {
    if (!ADV_PATTERN_ID) {
      console.warn("[SMS] ADV pattern id missing; skip sendVerifiedAd");
      return;
    }
    try {
      await httpClientInstance.smsApi().post("/", {
        code: ADV_PATTERN_ID,
        sender: pickSender(),
        recipient: phone,
        variable: {
          title: truncateTitle(title),
          link: `${CLIENT_URL}${publicActionUrl("classified", id)}`,
        },
      });
    } catch (error) {
      console.error(
        "[SMS] sendVerifiedAd error:",
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  registerListeners(): void {
    if (this.initialized) return;

    eventEmitterServiceInstance.on("sms.otp", ({ phone, code }: { phone: string; code: string }) => {
      void this.sendOTP(phone, code);
    });

    eventEmitterServiceInstance.on(
      "sms.listingApproved",
      ({
        phone,
        title,
        id,
        kind,
      }: {
        phone: string;
        title: string;
        id: number;
        kind: "owner-product" | "classified";
      }) => {
        if (kind === "owner-product") {
          void this.sendVerifiedProduct(phone, title, id);
        } else {
          void this.sendVerifiedAd(phone, title, id);
        }
      },
    );

    this.initialized = true;
  }
}

export const smsServiceInstance = new SmsService();
