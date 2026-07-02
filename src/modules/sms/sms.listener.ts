// local modules
import { eventEmitterServiceInstance } from "@/core";
import { FARAZ_SMS_OTP_PATTERN_ID, FARAZ_SMS_NUMBER1, FARAZ_SMS_NUMBER2 } from "@/common/constants";
import { httpClientInstance } from "@/modules/sms/http/http-client";

const NUMBER1 = FARAZ_SMS_NUMBER1;
const NUMBER2 = FARAZ_SMS_NUMBER2;
const OTP_PATTERN_ID = FARAZ_SMS_OTP_PATTERN_ID;

class SmsService {
  private initialized = false;

  async sendOTP(phone: string, code: string): Promise<void> {
    try {
      await httpClientInstance.smsApi().post("/", {
        code: OTP_PATTERN_ID,
        sender: Math.random() > 0.5 ? NUMBER1 : NUMBER2,
        recipient: phone,
        variable: { code },
      });
    } catch (error) {
      console.error("[SMS] sendOTP error:", error instanceof Error ? error.message : String(error));
    }
  }

  registerListeners(): void {
    if (this.initialized) return;

    eventEmitterServiceInstance.on("sms.otp", ({ phone, code }: { phone: string; code: string }) => {
      void this.sendOTP(phone, code);
    });

    this.initialized = true;
  }
}

export const smsServiceInstance = new SmsService();
