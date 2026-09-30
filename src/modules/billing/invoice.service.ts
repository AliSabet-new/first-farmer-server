import { randomUUID } from "crypto";
import { and, eq, isNull } from "drizzle-orm";

import { invoices, payments } from "@/config";
import type { GatewayPaymentPurpose, InvoiceSourceType } from "@/config/schema/enums";
import { AppError, DBService, dbServiceInstance } from "@/core";

type InvoiceLineItem = { label: string; amount: number };

const PURPOSE_TITLES: Record<GatewayPaymentPurpose, string> = {
  WALLET_TOPUP: "شارژ کیف پول",
  LISTING_PROMOTION: "ارتقای آگهی / محصول",
  SUPPLY_REQUEST_PROMOTION: "ارتقای درخواست تأمین",
  SUPPLIER_RFP_PACK: "بسته سهمیه درخواست",
  SUPPLY_ACCEPT_FEE: "کارمزد پذیرش سفارش",
  SUPPLY_CONTRACT_DEPOSIT: "بیعانه قرارداد تأمین",
  SUPPLY_FINAL_PAYMENT: "پرداخت نهایی قرارداد",
  TRUST_FEATURED_FEE: "هزینه اعتبار ویژه",
};

export type IssueInvoiceInput = {
  userId: number;
  amount: number;
  title: string;
  description?: string | null;
  sourceType: InvoiceSourceType;
  sourceId?: string | null;
  lineItems?: InvoiceLineItem[];
  metadata?: Record<string, unknown> | null;
  issuedByAdminId?: number | null;
};

export class InvoiceService {
  constructor(private readonly db: DBService) {}

  async issue(input: IssueInvoiceInput) {
    const amount = Math.round(Number(input.amount));
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new AppError("مبلغ صورتحساب نامعتبر است.", 400);
    }

    const sourceId = input.sourceId?.trim() || null;
    if (sourceId) {
      const [existing] = await this.db.instance
        .select()
        .from(invoices)
        .where(and(eq(invoices.sourceType, input.sourceType), eq(invoices.sourceId, sourceId)))
        .limit(1);
      if (existing) return existing;
    }

    const now = new Date();
    const publicId = randomUUID();
    const [inserted] = await this.db.instance
      .insert(invoices)
      .values({
        publicId,
        userId: input.userId,
        status: "ISSUED",
        sourceType: input.sourceType,
        sourceId,
        amount: amount.toFixed(2),
        currencyCode: "IRR",
        title: input.title.trim().slice(0, 255),
        description: input.description?.trim() || null,
        lineItems: input.lineItems ?? [{ label: input.title.trim(), amount }],
        metadata: input.metadata ?? null,
        issuedAt: now,
        issuedByAdminId: input.issuedByAdminId ?? null,
      })
      .$returningId();

    const [row] = await this.db.instance.select().from(invoices).where(eq(invoices.id, inserted.id)).limit(1);
    return row!;
  }

  async issueFromPayment(paymentId: number, issuedByAdminId?: number | null) {
    const [payment] = await this.db.instance.select().from(payments).where(eq(payments.id, paymentId)).limit(1);
    if (!payment) throw new AppError("پرداخت یافت نشد.", 404);
    if (payment.status !== "PAID") throw new AppError("فقط پرداخت‌های موفق صورتحساب می‌گیرند.", 409);

    const fulfillmentOk =
      payment.fulfillmentStatus === "COMPLETED" ||
      (payment.purpose === "WALLET_TOPUP" && payment.fulfillmentStatus === "SKIPPED");
    if (!fulfillmentOk && !issuedByAdminId) {
      throw new AppError("پرداخت هنوز تکمیل نشده است.", 409);
    }

    const title = PURPOSE_TITLES[payment.purpose] ?? "پرداخت درگاه";
    return this.issue({
      userId: payment.userId,
      amount: Number(payment.amount),
      title,
      description: `پرداخت درگاه ${payment.publicId}`,
      sourceType: "PAYMENT",
      sourceId: String(payment.id),
      lineItems: [{ label: title, amount: Math.round(Number(payment.amount)) }],
      metadata: {
        paymentPublicId: payment.publicId,
        purpose: payment.purpose,
        refNum: payment.refNum,
        rrn: payment.rrn,
      },
      issuedByAdminId: issuedByAdminId ?? null,
    });
  }

  async tryAutoIssueFromPayment(paymentId: number) {
    try {
      return await this.issueFromPayment(paymentId);
    } catch {
      return null;
    }
  }

  async voidInvoice(id: number, adminId: number) {
    const [row] = await this.db.instance
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, id), isNull(invoices.deletedAt)))
      .limit(1);
    if (!row) throw new AppError("صورتحساب یافت نشد.", 404);
    if (row.status === "VOID") return row;

    const now = new Date();
    await this.db.instance
      .update(invoices)
      .set({ status: "VOID", voidedAt: now, updatedAt: now, issuedByAdminId: row.issuedByAdminId ?? adminId })
      .where(eq(invoices.id, id));

    const [updated] = await this.db.instance.select().from(invoices).where(eq(invoices.id, id)).limit(1);
    return updated!;
  }
}

export const invoiceServiceInstance = new InvoiceService(dbServiceInstance);
export { PURPOSE_TITLES as PAYMENT_PURPOSE_TITLES };
