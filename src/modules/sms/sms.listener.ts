import axios from "axios";

import { eventEmitterServiceInstance } from "@/core";
import {
  FARAZ_SMS_ADV_PATTERN_ID,
  FARAZ_SMS_ADV_SCHEDULE_PATTERN_ID,
  FARAZ_SMS_BULK_ADV_PATTERN_ID,
  FARAZ_SMS_BULK_INPUTS_EQUIPMENT_PATTERN_ID,
  FARAZ_SMS_BULK_NUMBER,
  FARAZ_SMS_BULK_PRODUCT_PATTERN_ID,
  FARAZ_SMS_BULK_PRODUCT_SUPPLIER_PATTERN_ID,
  FARAZ_SMS_NUMBER1,
  FARAZ_SMS_NUMBER2,
  FARAZ_SMS_OTP_PATTERN_ID,
  FARAZ_SMS_PROP_PATTERN_ID,
  FARAZ_SMS_PROP_SCHEDULE_PATTERN_ID,
} from "@/common/constants";
import { httpClientInstance } from "@/modules/sms/http/http-client";
import {
  buildRequestAlertSmsBody,
  type RequestAlertKind,
} from "@modules/request-alert-sms/request-alert-sms.rules";

const NUMBER1 = FARAZ_SMS_NUMBER1;
const NUMBER2 = FARAZ_SMS_NUMBER2;
const OTP_PATTERN_ID = FARAZ_SMS_OTP_PATTERN_ID;
const PROP_PATTERN_ID = FARAZ_SMS_PROP_PATTERN_ID;
const ADV_PATTERN_ID = FARAZ_SMS_ADV_PATTERN_ID;
const PROP_SCHEDULE_PATTERN_ID = FARAZ_SMS_PROP_SCHEDULE_PATTERN_ID;
const ADV_SCHEDULE_PATTERN_ID = FARAZ_SMS_ADV_SCHEDULE_PATTERN_ID;
const BULK_ADV_PATTERN_ID = FARAZ_SMS_BULK_ADV_PATTERN_ID;
const BULK_PRODUCT_PATTERN_ID = FARAZ_SMS_BULK_PRODUCT_PATTERN_ID;
const BULK_INPUTS_EQUIPMENT_PATTERN_ID = FARAZ_SMS_BULK_INPUTS_EQUIPMENT_PATTERN_ID;
const BULK_PRODUCT_SUPPLIER_PATTERN_ID = FARAZ_SMS_BULK_PRODUCT_SUPPLIER_PATTERN_ID;
const BULK_NUMBER = FARAZ_SMS_BULK_NUMBER;
const TEHRAN = "Asia/Tehran";

/** Aval always sends listing SMS from NUMBER2. */
function listingSender() {
  return NUMBER2 || NUMBER1;
}

function otpSender() {
  return NUMBER2 || NUMBER1;
}

/** Aval/main hardcodes the public site. Faraz WAF rejects private IPs in `link`. */
function listingPublicUrl(kind: "owner-product" | "classified", id: number) {
  return kind === "owner-product" ? `https://avalkeshavarz.ir/land/${id}` : `https://avalkeshavarz.ir/ads/${id}`;
}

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

function summarizeSmsResponseData(data: unknown): unknown {
  if (typeof data === "string") {
    const trimmed = data.trim();
    if (trimmed.startsWith("<!DOCTYPE") || trimmed.startsWith("<html")) {
      return "HTML error page from SMS provider (truncated)";
    }
    return trimmed.length > 300 ? `${trimmed.slice(0, 300)}…` : trimmed;
  }
  return data ?? null;
}

function smsErrorDetail(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status ?? null;
    return JSON.stringify({
      status,
      data: summarizeSmsResponseData(error.response?.data),
      message:
        status === 502 || status === 503 || status === 504
          ? "سرویس پیامک (ippanel) موقتاً در دسترس نیست"
          : error.message,
    });
  }
  return error instanceof Error ? error.message : String(error);
}

function farazErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    if (status === 502 || status === 503 || status === 504) {
      return "سرویس پیامک موقتاً قطع است. چند دقیقه بعد دوباره تلاش کنید.";
    }
    if (!error.response) {
      if (error.code === "ECONNABORTED" || error.message?.toLowerCase().includes("timeout")) {
        return "پاسخ سرویس پیامک طول کشید. دوباره ارسال کنید.";
      }
      return "ارتباط با سرویس پیامک برقرار نشد. اتصال اینترنت سرور را بررسی کنید.";
    }
    const data = error.response?.data;
    if (data && typeof data === "object" && "error_message" in data) {
      const message = data.error_message;
      if (typeof message === "string" && message.includes("تکراری")) {
        return "این متن همین الان برای این شماره فرستاده شده. عنوان را عوض کنید یا کمی بعد دوباره ارسال کنید.";
      }
      if (typeof message === "string" && message.trim()) return message.trim();
    }
  }
  return "ارسال پیامک ناموفق بود";
}

class SmsService {
  private initialized = false;

  async sendOTP(phone: string, code: string): Promise<void> {
    if (!OTP_PATTERN_ID) {
      console.warn("[SMS] OTP pattern id missing; skip sendOTP");
      return;
    }
    try {
      await httpClientInstance.smsApi().post("", {
        code: OTP_PATTERN_ID,
        sender: otpSender(),
        recipient: phone,
        variable: { code },
      });
    } catch (error) {
      console.error("[SMS] sendOTP error:", smsErrorDetail(error));
    }
  }

  /** New supply or service request. Same path as OTP: event in, Faraz pattern out. Off until env is filled. */
  async sendRequestAlert(phone: string, title: string, kind: RequestAlertKind): Promise<void> {
    const payload = buildRequestAlertSmsBody({ phone, title, kind, sender: otpSender() });
    if (!payload) {
      console.warn("[SMS] request alert disabled or pattern missing; skip");
      return;
    }
    try {
      await httpClientInstance.smsApi().post("", payload);
    } catch (error) {
      console.error("[SMS] sendRequestAlert error:", smsErrorDetail(error));
    }
  }

  /** Aval: product/land approved (admin create with send_message). */
  async sendVerifiedProduct(phone: string, title: string, id: number): Promise<void> {
    if (!PROP_PATTERN_ID) {
      console.warn("[SMS] PROP pattern id missing; skip sendVerifiedProduct");
      return;
    }
    const payload = {
      code: PROP_PATTERN_ID,
      sender: listingSender(),
      recipient: phone,
      variable: {
        title: truncateTitle(title),
        link: listingPublicUrl("owner-product", id),
      },
    };
    try {
      await httpClientInstance.smsApi().post("", payload);
      console.info("[SMS] sendVerifiedProduct ok", { phone, id });
    } catch (error) {
      console.error("[SMS] sendVerifiedProduct error:", smsErrorDetail(error), payload);
    }
  }

  /** Aval: advertisement approved (admin create with send_message). */
  async sendVerifiedAd(phone: string, title: string, id: number): Promise<void> {
    if (!ADV_PATTERN_ID) {
      console.warn("[SMS] ADV pattern id missing; skip sendVerifiedAd");
      return;
    }
    const payload = {
      code: ADV_PATTERN_ID,
      sender: listingSender(),
      recipient: phone,
      variable: {
        title: truncateTitle(title),
        link: listingPublicUrl("classified", id),
      },
    };
    try {
      await httpClientInstance.smsApi().post("", payload);
      console.info("[SMS] sendVerifiedAd ok", { phone, id });
    } catch (error) {
      console.error("[SMS] sendVerifiedAd error:", smsErrorDetail(error), payload);
    }
  }

  /** Aval scheduleProd: future published_at on admin create. */
  async scheduleProduct(phone: string, title: string, id: number, scheduledAt: string): Promise<void> {
    if (!PROP_SCHEDULE_PATTERN_ID) {
      console.warn("[SMS] PROP schedule pattern id missing; skip scheduleProduct");
      return;
    }
    const payload = {
      code: PROP_SCHEDULE_PATTERN_ID,
      sender: listingSender(),
      recipient: phone,
      variable: {
        title: truncateTitle(title),
        date: formatScheduleDate(scheduledAt),
        hour: formatScheduleHour(scheduledAt),
        link: listingPublicUrl("owner-product", id),
      },
    };
    try {
      await httpClientInstance.smsApi().post("", payload);
      console.info("[SMS] scheduleProduct ok", { phone, id, scheduledAt });
    } catch (error) {
      console.error("[SMS] scheduleProduct error:", smsErrorDetail(error), payload);
    }
  }

  /** Aval scheduleAdv: future published_at on admin create. */
  async scheduleAd(phone: string, title: string, id: number, scheduledAt: string): Promise<void> {
    if (!ADV_SCHEDULE_PATTERN_ID) {
      console.warn("[SMS] ADV schedule pattern id missing; skip scheduleAd");
      return;
    }
    const payload = {
      code: ADV_SCHEDULE_PATTERN_ID,
      sender: listingSender(),
      recipient: phone,
      variable: {
        title: truncateTitle(title),
        date: formatScheduleDate(scheduledAt),
        hour: formatScheduleHour(scheduledAt),
        link: listingPublicUrl("classified", id),
      },
    };
    try {
      await httpClientInstance.smsApi().post("", payload);
      console.info("[SMS] scheduleAd ok", { phone, id, scheduledAt });
    } catch (error) {
      console.error("[SMS] scheduleAd error:", smsErrorDetail(error), payload);
    }
  }

  /** Admin Excel broadcast. Ads and products fill `title`. Supplier invites fill `titel` and `phone`. */
  async sendBulkTitle(
    kind: "classified" | "owner-product" | "inputs-equipment" | "product-supplier",
    phone: string,
    title: string,
  ): Promise<{ ok: boolean; error?: string; sentTitle: string }> {
    const sentTitle = truncateTitle(title);
    const patterns = {
      classified: { id: BULK_ADV_PATTERN_ID, env: "FARAZ_SMS_BULK_ADV_PATTERN_ID" },
      "owner-product": { id: BULK_PRODUCT_PATTERN_ID, env: "FARAZ_SMS_BULK_PRODUCT_PATTERN_ID" },
      "inputs-equipment": { id: BULK_INPUTS_EQUIPMENT_PATTERN_ID, env: "FARAZ_SMS_BULK_INPUTS_EQUIPMENT_PATTERN_ID" },
      "product-supplier": { id: BULK_PRODUCT_SUPPLIER_PATTERN_ID, env: "FARAZ_SMS_BULK_PRODUCT_SUPPLIER_PATTERN_ID" },
    } as const;
    const pattern = patterns[kind];
    if (!pattern.id) {
      return { ok: false, sentTitle, error: `الگوی پیامک تنظیم نشده (${pattern.env})` };
    }
    if (!BULK_NUMBER) {
      return { ok: false, sentTitle, error: "شماره ارسال پیامک گروهی تنظیم نشده (FARAZ_SMS_BULK_NUMBER)" };
    }
    const invite = kind === "inputs-equipment" || kind === "product-supplier";
    const payload = {
      code: pattern.id,
      sender: BULK_NUMBER,
      recipient: phone,
      // Supplier patterns on Faraz spell the title variable `titel`.
      variable: invite ? { titel: sentTitle, phone } : { title: sentTitle },
    };
    try {
      await httpClientInstance.smsApi().post("", payload);
      return { ok: true, sentTitle };
    } catch (error) {
      console.error("[SMS] sendBulkTitle error:", smsErrorDetail(error), { kind, phone });
      return { ok: false, sentTitle, error: farazErrorMessage(error) };
    }
  }

  async sendListingApproved(input: {
    phone: string;
    title: string;
    id: number;
    kind: "owner-product" | "classified";
    scheduledAt?: string;
  }): Promise<void> {
    const { phone, title, id, kind, scheduledAt } = input;
    if (kind === "owner-product") {
      if (scheduledAt) {
        await this.scheduleProduct(phone, title, id, scheduledAt);
        return;
      }
      await this.sendVerifiedProduct(phone, title, id);
      return;
    }
    if (scheduledAt) {
      await this.scheduleAd(phone, title, id, scheduledAt);
      return;
    }
    await this.sendVerifiedAd(phone, title, id);
  }

  registerListeners(): void {
    if (this.initialized) return;

    eventEmitterServiceInstance.on("sms.otp", ({ phone, code }: { phone: string; code: string }) => {
      void this.sendOTP(phone, code);
    });

    eventEmitterServiceInstance.on("sms.requestAlert", ({ phone, title, kind }) => {
      void this.sendRequestAlert(phone, title, kind);
    });

    eventEmitterServiceInstance.on("sms.listingApproved", (payload) => {
      void this.sendListingApproved(payload);
    });

    this.initialized = true;
  }
}

export const smsServiceInstance = new SmsService();
