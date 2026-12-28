import { createHash, randomUUID, timingSafeEqual } from "crypto";
import { and, eq, lt, sql } from "drizzle-orm";

import { payments, users } from "@/config";
import {
  CLIENT_URL,
  NODE_ENV,
  PAYMENT_PENDING_TTL_MS,
  PAYMENT_PROXY_SECRET,
  PAYMENT_RESULT_PATH,
  tomanToRials,
} from "@/common/constants";
import { AppError } from "@/core";
import { DBService, dbServiceInstance } from "@/core";
import { WalletService, walletServiceInstance } from "@modules/wallet/wallet.service";
import { invoiceServiceInstance } from "@modules/billing/invoice.service";
import { requestSepToken, verifySepTransaction } from "@modules/payment/sep.client";
import {
  PromotionPaymentMetadataSchema,
  SupplyFinalPaymentMetadataSchema,
  SupplyInitialPaymentMetadataSchema,
  SupplyRequestPromotionMetadataSchema,
  SupplierRfpPackMetadataSchema,
  type PaymentMetadata,
  type SepCallbackBodyType,
} from "@modules/payment/payment.dto";
import { requirePaymentGateway } from "@modules/payment/payment-gateway";
import type { GatewayPaymentPurpose } from "@/config/schema/enums";

const toTomanInt = (value: number) => Math.round(Number(value));

const clientOrigin = () => (CLIENT_URL.split(",")[0] || "https://avalkeshavarz.ir").replace(/\/$/, "");

const safeReturnPath = (raw?: string | null) => {
  if (!raw) return "/profile/wallet";
  const path = raw.trim();
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\") || path.includes("://")) {
    return "/profile/wallet";
  }
  return path;
};

const asString = (value: unknown) => (value == null ? "" : String(value).trim());

const resultStatus = (
  fulfillment: string,
  purpose: GatewayPaymentPurpose,
) => {
  if (fulfillment === "COMPLETED") return "success";
  if (purpose === "WALLET_TOPUP") return "success";
  if (fulfillment === "FAILED" || fulfillment === "SKIPPED") return "credited";
  return "success";
};

export type InitiatePaymentInput = {
  userId: number;
  purpose: GatewayPaymentPurpose;
  amount: number;
  metadata?: PaymentMetadata;
  target?: string | null;
};

export class PaymentService {
  constructor(
    private readonly db: DBService,
    private readonly wallet: WalletService,
  ) {}

  assertProxySecret(headerValue?: string | string[] | null) {
    const expected = PAYMENT_PROXY_SECRET || (NODE_ENV === "development" ? "dev-payment-proxy" : "");
    if (!expected) throw new AppError("درگاه پرداخت پیکربندی نشده است.", 503);

    const provided = Array.isArray(headerValue) ? headerValue[0] : headerValue;
    if (!provided || !secretsEqual(provided, expected)) {
      throw new AppError("دسترسی غیرمجاز به تأیید پرداخت.", 401);
    }
  }

  async getMine(userId: number, publicId: string) {
    const [row] = await this.db.instance
      .select({
        publicId: payments.publicId,
        purpose: payments.purpose,
        status: payments.status,
        fulfillmentStatus: payments.fulfillmentStatus,
        amount: payments.amount,
        paidAt: payments.paidAt,
        failureReason: payments.failureReason,
        metadata: payments.metadata,
      })
      .from(payments)
      .where(and(eq(payments.publicId, publicId), eq(payments.userId, userId)))
      .limit(1);

    if (!row) throw new AppError("پرداخت یافت نشد.", 404);
    return {
      ...row,
      amount: Number(row.amount),
      returnPath: safeReturnPath((row.metadata as PaymentMetadata | null)?.returnPath),
    };
  }

  async initiate(input: InitiatePaymentInput) {
    const amount = toTomanInt(input.amount);
    if (!Number.isFinite(amount) || amount <= 0) throw new AppError("مبلغ پرداخت نامعتبر است.", 400);

    const gateway = requirePaymentGateway(input.target);

    await this.expireStalePending(input.userId);

    if (input.purpose === "LISTING_PROMOTION") {
      const meta = PromotionPaymentMetadataSchema.parse(input.metadata);
      await this.cancelOpenListingPayments(input.userId, meta.entity, meta.listingId);
    }

    const publicId = randomUUID();
    const expiresAt = new Date(Date.now() + PAYMENT_PENDING_TTL_MS);
    const phone = await this.getUserPhone(input.userId);
    const tokenResult = await requestSepToken({
      amount,
      resNum: publicId,
      cellNumber: phone,
    });

    await this.db.instance.insert(payments).values({
      publicId,
      userId: input.userId,
      purpose: input.purpose,
      status: "PENDING",
      fulfillmentStatus: "PENDING",
      gateway: gateway.provider,
      amount: amount.toFixed(2),
      resNum: publicId,
      token: tokenResult.token,
      metadata: input.metadata ?? null,
      expiresAt,
    });

    return {
      outcome: "GATEWAY_REDIRECT" as const,
      paymentPublicId: publicId,
      token: tokenResult.token,
      gatewayUrl: tokenResult.gatewayUrl,
      amount,
    };
  }

  async handleCallback(raw: SepCallbackBodyType, options?: { json?: boolean }) {
    const resNum = asString(raw.ResNum);
    const refNum = asString(raw.RefNum);
    const resultUrl = (status: string, extra?: Record<string, string>) => {
      const url = new URL(`${clientOrigin()}${PAYMENT_RESULT_PATH}`);
      url.searchParams.set("status", status);
      if (resNum) url.searchParams.set("pid", resNum);
      for (const [key, value] of Object.entries(extra ?? {})) {
        if (value) url.searchParams.set(key, value);
      }
      return url.toString();
    };

    const fail = async (status: "failed" | "error", message: string, paymentId?: number) => {
      if (paymentId) {
        await this.db.instance
          .update(payments)
          .set({
            status: "FAILED",
            failureReason: message.slice(0, 500),
            refNum: refNum || null,
            rrn: asString(raw.RRN) || null,
            traceNo: asString(raw.TraceNo) || null,
          })
          .where(and(eq(payments.id, paymentId), eq(payments.status, "PENDING")));
      }
      return this.callbackResponse(resultUrl(status, { message }), options);
    };

    if (!resNum) return fail("error", "شناسه پرداخت نامعتبر است.");

    const [payment] = await this.db.instance.select().from(payments).where(eq(payments.resNum, resNum)).limit(1);
    if (!payment) return fail("error", "پرداخت یافت نشد.");

    const returnPath = safeReturnPath((payment.metadata as PaymentMetadata | null)?.returnPath);

    if (payment.status === "PAID") {
      const fulfillment =
        payment.fulfillmentStatus === "PENDING"
          ? await this.fulfillPaidPayment(payment)
          : payment.fulfillmentStatus;
      if (fulfillment === "COMPLETED" || (payment.purpose === "WALLET_TOPUP" && fulfillment === "SKIPPED")) {
        await invoiceServiceInstance.tryAutoIssueFromPayment(payment.id);
      }
      const status = resultStatus(fulfillment, payment.purpose);
      return this.callbackResponse(resultUrl(status, { next: returnPath }), options);
    }

    if (payment.status !== "PENDING" && payment.status !== "CANCELLED") {
      return this.callbackResponse(
        resultUrl("failed", { message: payment.failureReason || "این پرداخت قابل تأیید نیست.", next: returnPath }),
        options,
      );
    }

    const resCode = asString(raw.ResCode || raw.Status || raw.State);
    const stateOk =
      asString(raw.State).toUpperCase() === "OK" ||
      asString(raw.Status).toUpperCase() === "OK" ||
      asString(raw.Status) === "2" ||
      resCode === "0" ||
      resCode === "00";

    if (!refNum) return fail("failed", "رسید بانکی دریافت نشد.", payment.id);
    if (!stateOk) return fail("failed", "پرداخت در درگاه ناموفق بود.", payment.id);

    let verified;
    try {
      verified = await verifySepTransaction(refNum);
    } catch (error) {
      const message = error instanceof AppError ? error.message : "تأیید تراکنش ناموفق بود.";
      return this.callbackResponse(resultUrl("error", { message, next: returnPath }), options);
    }

    if (!verified.success) {
      return fail("failed", verified.description || "تأیید تراکنش ناموفق بود.", payment.id);
    }

    const expectedGatewayAmount = tomanToRials(Number(payment.amount));
    if (verified.amount != null && Number.isFinite(verified.amount) && toTomanInt(verified.amount) !== expectedGatewayAmount) {
      return fail("error", "مبلغ تأییدشده با پرداخت ثبت‌شده یکسان نیست.", payment.id);
    }

    try {
      const paid = await this.markPaymentPaid({
        payment,
        refNum: verified.refNum || refNum,
        rrn: verified.rrn || asString(raw.RRN),
        traceNo: verified.traceNo || asString(raw.TraceNo),
      });
      const fulfillment = await this.fulfillPaidPayment(paid);
      if (fulfillment === "COMPLETED" || (paid.purpose === "WALLET_TOPUP" && fulfillment === "SKIPPED")) {
        await invoiceServiceInstance.tryAutoIssueFromPayment(paid.id);
      }
      const status = resultStatus(fulfillment, paid.purpose);
      return this.callbackResponse(resultUrl(status, { next: returnPath }), options);
    } catch (error) {
      const message = error instanceof AppError ? error.message : "ثبت پرداخت ناموفق بود.";
      return this.callbackResponse(resultUrl("error", { message, next: returnPath }), options);
    }
  }

  private callbackResponse(redirectTo: string, options?: { json?: boolean }) {
    return { redirectTo, json: Boolean(options?.json) };
  }

  private async markPaymentPaid(input: {
    payment: typeof payments.$inferSelect;
    refNum: string;
    rrn: string;
    traceNo: string;
  }) {
    return this.db.instance.transaction(async (tx) => {
      await tx.execute(sql`SELECT id FROM payments WHERE id = ${input.payment.id} FOR UPDATE`);
      const [locked] = await tx.select().from(payments).where(eq(payments.id, input.payment.id)).limit(1);
      if (!locked) throw new AppError("پرداخت یافت نشد.", 404);
      if (locked.status === "PAID") return locked;
      if (locked.status !== "PENDING" && locked.status !== "CANCELLED") {
        throw new AppError("این پرداخت قابل تأیید نیست.", 409);
      }

      try {
        await tx
          .update(payments)
          .set({
            status: "PAID",
            refNum: input.refNum,
            rrn: input.rrn || null,
            traceNo: input.traceNo || null,
            paidAt: new Date(),
          })
          .where(eq(payments.id, locked.id));
      } catch (error) {
        const [byRef] = await tx.select().from(payments).where(eq(payments.refNum, input.refNum)).limit(1);
        if (byRef?.status === "PAID") return byRef;
        throw error;
      }

      const [updated] = await tx.select().from(payments).where(eq(payments.id, locked.id)).limit(1);
      return updated ?? { ...locked, status: "PAID" as const, refNum: input.refNum };
    });
  }

  async adminRetryFulfill(paymentId: number) {
    const [payment] = await this.db.instance.select().from(payments).where(eq(payments.id, paymentId)).limit(1);
    if (!payment) throw new AppError("پرداخت یافت نشد.", 404);
    if (payment.status !== "PAID") throw new AppError("فقط پرداخت‌های تأییدشده قابل تکمیل مجدد هستند.", 409);
    if (payment.fulfillmentStatus === "COMPLETED" || payment.fulfillmentStatus === "SKIPPED") {
      throw new AppError("این پرداخت قبلاً تکمیل شده است.", 409);
    }

    if (payment.fulfillmentStatus === "FAILED") {
      await this.db.instance
        .update(payments)
        .set({ fulfillmentStatus: "PENDING", failureReason: null, fulfilledAt: null })
        .where(eq(payments.id, payment.id));
    }

    const [fresh] = await this.db.instance.select().from(payments).where(eq(payments.id, payment.id)).limit(1);
    const fulfillment = await this.fulfillPaidPayment(fresh ?? payment);
    if (fulfillment === "COMPLETED" || ((fresh ?? payment).purpose === "WALLET_TOPUP" && fulfillment === "SKIPPED")) {
      await invoiceServiceInstance.tryAutoIssueFromPayment(payment.id);
    }

    const [updated] = await this.db.instance.select().from(payments).where(eq(payments.id, payment.id)).limit(1);
    return updated!;
  }

  private async fulfillPaidPayment(payment: typeof payments.$inferSelect) {
    return this.db.instance.transaction(async (tx) => {
      await tx.execute(sql`SELECT id FROM payments WHERE id = ${payment.id} FOR UPDATE`);
      const [locked] = await tx.select().from(payments).where(eq(payments.id, payment.id)).limit(1);
      if (!locked) throw new AppError("پرداخت یافت نشد.", 404);
      if (locked.status !== "PAID") throw new AppError("این پرداخت هنوز تأیید نشده است.", 409);
      if (locked.fulfillmentStatus !== "PENDING") return locked.fulfillmentStatus;

      const now = new Date();
      const topUpAmount = toTomanInt(Number(locked.amount));
      await this.wallet.deposit(locked.userId, topUpAmount, "شارژ کیف پول از درگاه بانکی", {
        referenceCode: locked.refNum ? `SEP-${locked.refNum}` : `PAY-${locked.publicId}`,
        tx,
      });

      const metadata = (locked.metadata ?? {}) as PaymentMetadata & { superseded?: boolean };
      if (metadata.superseded) {
        await tx
          .update(payments)
          .set({ fulfillmentStatus: "SKIPPED", fulfilledAt: now })
          .where(eq(payments.id, locked.id));
        return "SKIPPED" as const;
      }

      if (locked.purpose === "LISTING_PROMOTION") {
        try {
          const promoMeta = PromotionPaymentMetadataSchema.parse(locked.metadata);
          const { listingPromotionServiceInstance } = await import(
            "@modules/listing-promotion/listing-promotion.service"
          );
          await listingPromotionServiceInstance.fulfillAfterTopUp(locked.userId, promoMeta, tx);
          await tx
            .update(payments)
            .set({ fulfillmentStatus: "COMPLETED", fulfilledAt: now })
            .where(eq(payments.id, locked.id));
          return "COMPLETED" as const;
        } catch (error) {
          const message = error instanceof AppError ? error.message : "اعمال ارتقاء پس از پرداخت ناموفق بود.";
          await tx
            .update(payments)
            .set({
              fulfillmentStatus: "FAILED",
              failureReason: message.slice(0, 500),
              fulfilledAt: now,
            })
            .where(eq(payments.id, locked.id));
          return "FAILED" as const;
        }
      }

      if (locked.purpose === "SUPPLY_CONTRACT_DEPOSIT") {
        try {
          const supplyMeta = SupplyInitialPaymentMetadataSchema.parse(locked.metadata);
          const { supplyContractServiceInstance } = await import("@modules/supply/supply-contract.service");
          await supplyContractServiceInstance.fulfillInitialAfterTopUp(locked.userId, supplyMeta, tx);
          await tx
            .update(payments)
            .set({ fulfillmentStatus: "COMPLETED", fulfilledAt: now })
            .where(eq(payments.id, locked.id));
          return "COMPLETED" as const;
        } catch (error) {
          const message =
            error instanceof AppError ? error.message : "فعال‌سازی سفارش پس از پرداخت ناموفق بود.";
          await tx
            .update(payments)
            .set({
              fulfillmentStatus: "FAILED",
              failureReason: message.slice(0, 500),
              fulfilledAt: now,
            })
            .where(eq(payments.id, locked.id));
          return "FAILED" as const;
        }
      }

      if (locked.purpose === "SUPPLY_FINAL_PAYMENT") {
        try {
          const supplyMeta = SupplyFinalPaymentMetadataSchema.parse(locked.metadata);
          const { supplyContractServiceInstance } = await import("@modules/supply/supply-contract.service");
          await supplyContractServiceInstance.fulfillFinalAfterTopUp(locked.userId, supplyMeta, tx);
          await tx
            .update(payments)
            .set({ fulfillmentStatus: "COMPLETED", fulfilledAt: now })
            .where(eq(payments.id, locked.id));
          return "COMPLETED" as const;
        } catch (error) {
          const message =
            error instanceof AppError ? error.message : "پرداخت نهایی سفارش پس از درگاه ناموفق بود.";
          await tx
            .update(payments)
            .set({
              fulfillmentStatus: "FAILED",
              failureReason: message.slice(0, 500),
              fulfilledAt: now,
            })
            .where(eq(payments.id, locked.id));
          return "FAILED" as const;
        }
      }

      if (locked.purpose === "SUPPLY_REQUEST_PROMOTION") {
        try {
          const promoMeta = SupplyRequestPromotionMetadataSchema.parse(locked.metadata);
          const { supplyPromotionServiceInstance } = await import("@modules/supply/supply-promotion.service");
          await supplyPromotionServiceInstance.fulfillAfterTopUp(locked.userId, promoMeta, tx);
          await tx
            .update(payments)
            .set({ fulfillmentStatus: "COMPLETED", fulfilledAt: now })
            .where(eq(payments.id, locked.id));
          return "COMPLETED" as const;
        } catch (error) {
          const message =
            error instanceof AppError ? error.message : "اعمال ارتقای درخواست پس از پرداخت ناموفق بود.";
          await tx
            .update(payments)
            .set({
              fulfillmentStatus: "FAILED",
              failureReason: message.slice(0, 500),
              fulfilledAt: now,
            })
            .where(eq(payments.id, locked.id));
          return "FAILED" as const;
        }
      }

      if (locked.purpose === "SUPPLIER_RFP_PACK") {
        try {
          const packMeta = SupplierRfpPackMetadataSchema.parse(locked.metadata);
          const { supplyRfpCreditsServiceInstance } = await import("@modules/supply/supply-rfp-credits.service");
          await supplyRfpCreditsServiceInstance.fulfillPackAfterTopUp(locked.userId, packMeta, tx);
          await tx
            .update(payments)
            .set({ fulfillmentStatus: "COMPLETED", fulfilledAt: now })
            .where(eq(payments.id, locked.id));
          return "COMPLETED" as const;
        } catch (error) {
          const message =
            error instanceof AppError ? error.message : "اعمال بسته سهمیه پس از پرداخت ناموفق بود.";
          await tx
            .update(payments)
            .set({
              fulfillmentStatus: "FAILED",
              failureReason: message.slice(0, 500),
              fulfilledAt: now,
            })
            .where(eq(payments.id, locked.id));
          return "FAILED" as const;
        }
      }

      await tx
        .update(payments)
        .set({ fulfillmentStatus: "SKIPPED", fulfilledAt: now })
        .where(eq(payments.id, locked.id));
      return "SKIPPED" as const;
    });
  }

  private async expireStalePending(userId: number) {
    await this.db.instance
      .update(payments)
      .set({ status: "EXPIRED" })
      .where(
        and(eq(payments.userId, userId), eq(payments.status, "PENDING"), lt(payments.expiresAt, new Date())),
      );
  }

  private async cancelOpenListingPayments(userId: number, entity: string, listingId: number) {
    const open = await this.db.instance
      .select({ id: payments.id, metadata: payments.metadata })
      .from(payments)
      .where(
        and(
          eq(payments.userId, userId),
          eq(payments.purpose, "LISTING_PROMOTION"),
          eq(payments.status, "PENDING"),
          sql`JSON_UNQUOTE(JSON_EXTRACT(${payments.metadata}, '$.entity')) = ${entity}`,
          sql`JSON_UNQUOTE(JSON_EXTRACT(${payments.metadata}, '$.listingId')) = ${String(listingId)}`,
        ),
      );

    for (const row of open) {
      await this.db.instance
        .update(payments)
        .set({
          status: "CANCELLED",
          metadata: { ...((row.metadata as Record<string, unknown> | null) ?? {}), superseded: true },
        })
        .where(eq(payments.id, row.id));
    }
  }

  private async getUserPhone(userId: number) {
    const [row] = await this.db.instance
      .select({ phone: users.phone })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    return row?.phone ?? null;
  }
}

function secretsEqual(provided: string, expected: string) {
  const left = createHash("sha256").update(provided).digest();
  const right = createHash("sha256").update(expected).digest();
  return timingSafeEqual(left, right);
}

export const paymentServiceInstance = new PaymentService(dbServiceInstance, walletServiceInstance);
