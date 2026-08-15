// local modules
import { eventEmitterServiceInstance } from "@/core";
import {
  CLIENT_URL,
  FARAZ_SMS_ADV_PATTERN_ID,
  FARAZ_SMS_ADV_SCHEDULE_PATTERN_ID,
  FARAZ_SMS_NUMBER1,
  FARAZ_SMS_NUMBER2,
  FARAZ_SMS_OTP_PATTERN_ID,
  FARAZ_SMS_PROP_PATTERN_ID,
  FARAZ_SMS_PROP_SCHEDULE_PATTERN_ID,
} from "@/common/constants";
import { publicActionUrl } from "@modules/admin/listings/admin-listing-notify.utils";
import { httpClientInstance } from "@/modules/sms/http/http-client";

const NUMBER1 = FARAZ_SMS_NUMBER1;
const NUMBER2 = FARAZ_SMS_NUMBER2;
const OTP_PATTERN_ID = FARAZ_SMS_OTP_PATTERN_ID;
const PROP_PATTERN_ID = FARAZ_SMS_PROP_PATTERN_ID;
const ADV_PATTERN_ID = FARAZ_SMS_ADV_PATTERN_ID;
const PROP_SCHEDULE_PATTERN_ID = FARAZ_SMS_PROP_SCHEDULE_PATTERN_ID;
const ADV_SCHEDULE_PATTERN_ID = FARAZ_SMS_ADV_SCHEDULE_PATTERN_ID;
const TEHRAN = "Asia/Tehran";

function pickSender() {
  return Math.random() > 0.5 ? NUMBER1 : NUMBER2;
}

/** Faraz pattern title variable is short (Aval truncates to 13). */
function truncateTitle(title: string, maxLength = 13): string {
  const trimmed = title.trim();
  if (trimmed.length <= maxLength) return trimmed;
  return `${trimmed.slice(0, maxLength)}...`;
}

function formatScheduleDate(iso: string): string {
  return new Date(iso).toLocaleDateString("fa-IR-u-nu-latn", {
    timeZone: TEHRAN,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

function formatScheduleHour(iso: string): string {
  return new Date(iso).toLocaleTimeString("fa-IR-u-nu-latn", {
    timeZone: TEHRAN,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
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

  /** Aval scheduleProd: future published_at on admin create. */
  async scheduleProduct(phone: string, title: string, id: number, scheduledAt: string): Promise<void> {
    if (!PROP_SCHEDULE_PATTERN_ID) {
      console.warn("[SMS] PROP schedule pattern id missing; skip scheduleProduct");
      return;
    }
    try {
      await httpClientInstance.smsApi().post("/", {
        code: PROP_SCHEDULE_PATTERN_ID,
        sender: pickSender(),
        recipient: phone,
        variable: {
          title: truncateTitle(title),
          date: formatScheduleDate(scheduledAt),
          hour: formatScheduleHour(scheduledAt),
          link: `${CLIENT_URL}${publicActionUrl("owner-product", id)}`,
        },
      });
    } catch (error) {
      console.error(
        "[SMS] scheduleProduct error:",
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  /** Aval scheduleAdv: future published_at on admin create. */
  async scheduleAd(phone: string, title: string, id: number, scheduledAt: string): Promise<void> {
    if (!ADV_SCHEDULE_PATTERN_ID) {
      console.warn("[SMS] ADV schedule pattern id missing; skip scheduleAd");
      return;
    }
    try {
      await httpClientInstance.smsApi().post("/", {
        code: ADV_SCHEDULE_PATTERN_ID,
        sender: pickSender(),
        recipient: phone,
        variable: {
          title: truncateTitle(title),
          date: formatScheduleDate(scheduledAt),
          hour: formatScheduleHour(scheduledAt),
          link: `${CLIENT_URL}${publicActionUrl("classified", id)}`,
        },
      });
    } catch (error) {
      console.error(
        "[SMS] scheduleAd error:",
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
        scheduledAt,
      }: {
        phone: string;
        title: string;
        id: number;
        kind: "owner-product" | "classified";
        scheduledAt?: string;
      }) => {
        if (kind === "owner-product") {
          if (scheduledAt) {
            void this.scheduleProduct(phone, title, id, scheduledAt);
            return;
          }
          void this.sendVerifiedProduct(phone, title, id);
          return;
        }
        if (scheduledAt) {
          void this.scheduleAd(phone, title, id, scheduledAt);
          return;
        }
        void this.sendVerifiedAd(phone, title, id);
      },
    );

    this.initialized = true;
  }
}

export const smsServiceInstance = new SmsService();
