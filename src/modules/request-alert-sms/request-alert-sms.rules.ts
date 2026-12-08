export type RequestAlertKind = "supply" | "service";
export type RequestAlertPack = "PACK_20" | "PACK_50" | "PACK_100";

const PACK_CREDITS: Record<RequestAlertPack, number> = {
  PACK_20: 20,
  PACK_50: 50,
  PACK_100: 100,
};

const PACK_FEE_ENV: Record<RequestAlertPack, string> = {
  PACK_20: "REQUEST_ALERT_SMS_PACK_20_TOMAN",
  PACK_50: "REQUEST_ALERT_SMS_PACK_50_TOMAN",
  PACK_100: "REQUEST_ALERT_SMS_PACK_100_TOMAN",
};

export const REQUEST_ALERT_PERIOD_MS = 30 * 24 * 60 * 60 * 1000;

/** Off unless REQUEST_ALERT_SMS_ENABLED=true and the Faraz pattern id for that kind is set. */
export function requestAlertSmsReady(kind: RequestAlertKind): boolean {
  if (process.env.REQUEST_ALERT_SMS_ENABLED !== "true") return false;
  return Boolean(requestAlertPatternId(kind));
}

export function requestAlertPatternId(kind: RequestAlertKind): string {
  const raw =
    kind === "supply"
      ? process.env.FARAZ_SMS_SUPPLY_REQUEST_PATTERN_ID
      : process.env.FARAZ_SMS_SERVICE_REQUEST_PATTERN_ID;
  return raw?.trim() ?? "";
}

/** Faraz listing-style title variable: trimmed, then cut at 13 characters. */
export function requestAlertSmsTitle(title: string, maxLength = 13): string {
  const trimmed = title.trim();
  if (trimmed.length <= maxLength) return trimmed;
  return `${trimmed.slice(0, maxLength)}...`;
}

/** Body posted by the SMS listener. Null means do not call Faraz. */
export function buildRequestAlertSmsBody(input: {
  phone: string;
  title: string;
  kind: RequestAlertKind;
  sender: string;
}) {
  const code = requestAlertPatternId(input.kind);
  if (!requestAlertSmsReady(input.kind) || !code) return null;
  return {
    code,
    sender: input.sender,
    recipient: input.phone,
    variable: { title: requestAlertSmsTitle(input.title) },
  };
}

export function requestAlertFreeQuota(): number {
  const n = Number(process.env.REQUEST_ALERT_SMS_FREE_QUOTA ?? "5");
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.floor(n);
}

export function requestAlertPackCredits(pack: RequestAlertPack): number {
  return PACK_CREDITS[pack];
}

/** Null when the toman price env is empty or not a positive number. */
export function requestAlertPackFeeToman(pack: RequestAlertPack): number | null {
  const raw = process.env[PACK_FEE_ENV[pack]]?.trim();
  if (!raw) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n);
}

export function requestAlertPackCatalog() {
  return (Object.keys(PACK_CREDITS) as RequestAlertPack[]).map((pack) => ({
    pack,
    credits: PACK_CREDITS[pack],
    feeToman: requestAlertPackFeeToman(pack),
  }));
}
