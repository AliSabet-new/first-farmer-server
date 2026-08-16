import axios from "axios";

import {
  SEP_AMOUNT_MULTIPLIER,
  SEP_CALLBACK_URL,
  SEP_SEND_TOKEN_URL,
  SEP_TERMINAL_ID,
  SEP_TOKEN_URL,
  SEP_VERIFY_URL,
} from "@/common/constants";
import { AppError } from "@/core";

export type SepTokenResult = {
  token: string;
  gatewayUrl: string;
};

export type SepVerifyResult = {
  success: boolean;
  resultCode: number;
  description?: string;
  amount?: number;
  refNum?: string;
  rrn?: string;
  traceNo?: string;
};

const toRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" ? (value as Record<string, unknown>) : {};

function sepNetworkError(error: unknown, action: string) {
  const err = error as { code?: string; message?: string; cause?: { code?: string } };
  const code = err.code || err.cause?.code || "";
  console.error(`[SEP] ${action} failed`, { code, message: err.message });

  if (code === "ETIMEDOUT" || code === "ECONNABORTED" || code === "UND_ERR_CONNECT_TIMEOUT") {
    return new AppError(
      "ارتباط با درگاه شاپرک برقرار نشد. VPN یا پروکسی را خاموش کنید و با اینترنت ایران دوباره تلاش کنید.",
      502,
    );
  }

  if (code === "ENOTFOUND" || code === "EAI_AGAIN") {
    return new AppError("آدرس درگاه شاپرک پیدا نشد. تنظیمات DNS یا VPN را بررسی کنید.", 502);
  }

  return new AppError("ارتباط با درگاه پرداخت برقرار نشد. لطفاً دوباره تلاش کنید.", 502);
}

export function buildSepGatewayUrl(token: string) {
  return `${SEP_SEND_TOKEN_URL}?token=${encodeURIComponent(token)}`;
}

export async function requestSepToken(input: {
  amount: number;
  resNum: string;
  cellNumber?: string | null;
}): Promise<SepTokenResult> {
  if (!SEP_TERMINAL_ID) {
    throw new AppError("درگاه پرداخت پیکربندی نشده است.", 503);
  }

  const amount = Math.round(input.amount * SEP_AMOUNT_MULTIPLIER);
  if (amount <= 0) throw new AppError("مبلغ پرداخت نامعتبر است.", 400);

  let response: { data?: Record<string, unknown> };
  try {
    response = await axios.post(
      SEP_TOKEN_URL,
      {
        action: "token",
        TerminalId: SEP_TERMINAL_ID,
        Amount: amount,
        ResNum: input.resNum,
        RedirectUrl: SEP_CALLBACK_URL,
        ...(input.cellNumber ? { CellNumber: input.cellNumber } : {}),
      },
      {
        timeout: 15_000,
        headers: { "Content-Type": "application/json" },
        family: 4,
      },
    );
  } catch (error) {
    throw sepNetworkError(error, "صدور توکن");
  }

  const data = toRecord(response.data);
  const status = Number(data.status ?? data.Status ?? -1);
  const token = String(data.token ?? data.Token ?? "").trim();

  if (status === -1 || !token) {
    const message = String(data.errorDesc ?? data.ErrorDesc ?? data.message ?? "").trim();
    throw new AppError(message || "صدور توکن درگاه ناموفق بود.", 502);
  }

  return { token, gatewayUrl: buildSepGatewayUrl(token) };
}

export async function verifySepTransaction(refNum: string): Promise<SepVerifyResult> {
  if (!SEP_TERMINAL_ID) {
    throw new AppError("درگاه پرداخت پیکربندی نشده است.", 503);
  }

  let response: { data?: Record<string, unknown> };
  try {
    response = await axios.post(
      SEP_VERIFY_URL,
      {
        RefNum: refNum,
        TerminalNumber: Number(SEP_TERMINAL_ID) || SEP_TERMINAL_ID,
      },
      {
        headers: { "Content-Type": "application/json" },
        timeout: 15_000,
        family: 4,
      },
    );
  } catch (error) {
    throw sepNetworkError(error, "تأیید تراکنش");
  }

  const data = toRecord(response.data);
  const detail = toRecord(data.TransactionDetail ?? data.transactionDetail);
  const resultCode = Number(data.ResultCode ?? data.resultCode ?? -1);
  const success = data.Success === true || data.success === true || resultCode === 0;
  const rawAmount = detail.AffectiveAmount ?? detail.OrginalAmount ?? detail.OriginalAmount;

  return {
    success: success && (resultCode === 0 || Number.isNaN(resultCode)),
    resultCode: Number.isFinite(resultCode) ? resultCode : -1,
    description: String(data.ResultDescription ?? data.resultDescription ?? "").trim() || undefined,
    amount: rawAmount != null && rawAmount !== "" ? Number(rawAmount) : undefined,
    refNum: detail.RefNum != null ? String(detail.RefNum) : undefined,
    rrn: detail.RRN != null ? String(detail.RRN) : undefined,
    traceNo: detail.StraceNo != null ? String(detail.StraceNo) : undefined,
  };
}
