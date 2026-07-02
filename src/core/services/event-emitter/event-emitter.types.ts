export type AuthActivityType = "LOGIN" | "LOGOUT" | "VERIFY_OTP";

export interface AppEventMap {
  "sms.otp": { phone: string; code: string };
  "auth.activity": {
    userId: number;
    type: AuthActivityType;
    ip?: string | null;
    userAgent?: string | null;
  };
  [event: string]: unknown;
}
