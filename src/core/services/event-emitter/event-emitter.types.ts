export type AuthActivityType = "LOGIN" | "LOGOUT" | "VERIFY_OTP";

export interface AppEventMap {
  "sms.otp": { phone: string; code: string };
  "sms.requestAlert": {
    phone: string;
    title: string;
    kind: "supply" | "service";
  };
  "sms.listingApproved": {
    phone: string;
    title: string;
    id: number;
    kind: "owner-product" | "classified";
    scheduledAt?: string;
  };
  "auth.activity": {
    userId: number;
    type: AuthActivityType;
    ip?: string | null;
    userAgent?: string | null;
  };
  [event: string]: unknown;
}
