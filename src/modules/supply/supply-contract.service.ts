import { and, eq, isNull, sql } from "drizzle-orm";

import {
  businessProfiles,
  inputsSupplyBids,
  inputsSupplyOrders,
  inputsSupplyRequests,
  productSupplyBids,
  productSupplyOrders,
  productSupplyRequests,
  walletHolds,
} from "@/config";
import { toDecimalString } from "@/common";
import type { BusinessKind, SupplyContractMode } from "@/config/schema/enums";
import type { DbOrTx } from "@/common/types/db.types";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { businessServiceInstance } from "@modules/business/business.service";
import { paymentServiceInstance } from "@modules/payment/payment.service";
import { requirePaymentGateway } from "@modules/payment/payment-gateway";
import type { SupplyFinalPaymentMetadata, SupplyInitialPaymentMetadata } from "@modules/supply/supply-contract.dto";
import { platformSettingsServiceInstance } from "@modules/platform-settings";
import type { SupplyMarketplaceSettings } from "@modules/platform-settings/platform-settings.registry";
import { walletServiceInstance, WalletService } from "@modules/wallet/wallet.service";
import { supplyOrderBuyerUrl } from "@modules/supply/supply.utils";

type OrderTable = typeof productSupplyOrders | typeof inputsSupplyOrders;
type RequestTable = typeof productSupplyRequests | typeof inputsSupplyRequests;
type BidTable = typeof productSupplyBids | typeof inputsSupplyBids;

function contractTables(kind: BusinessKind) {
  if (kind === "PRODUCT") {
    return {
      orders: productSupplyOrders,
      requests: productSupplyRequests,
      bids: productSupplyBids,
      referenceType: "PRODUCT_SUPPLY_ORDER" as const,
    };
  }
  return {
    orders: inputsSupplyOrders,
    requests: inputsSupplyRequests,
    bids: inputsSupplyBids,
    referenceType: "INPUTS_SUPPLY_ORDER" as const,
  };
}

const toMoney = (value: string | number | null | undefined) => {
  const numeric = Number(value ?? 0);
  return Number.isFinite(numeric) ? numeric : 0;
};

const roundToman = (value: number) => Math.round(value);

const contractReturnPath = (kind: BusinessKind, orderId: number) => supplyOrderBuyerUrl(orderId, kind);

/** Escrow ships on product-supply first; inputs-supply follows after product burn-in. */
export const SUPPLY_ESCROW_KINDS: readonly BusinessKind[] = ["PRODUCT"];

function assertEscrowKind(kind: BusinessKind) {
  if (!SUPPLY_ESCROW_KINDS.includes(kind)) {
    throw new AppError("پرداخت امن فعلاً فقط برای تأمین‌کنندگان محصول فعال است.", 501);
  }
}

export class SupplyContractService {
  constructor(
    private readonly db: DBService,
    private readonly wallet: WalletService,
  ) {}

  computeAcceptFee(contractTotal: number, settings: SupplyMarketplaceSettings) {
    const flat = settings.fees.acceptFeeToman;
    const percent = settings.fees.acceptFeePercent;
    const fromPercent = contractTotal > 0 && percent > 0 ? (contractTotal * percent) / 100 : 0;
    return roundToman(flat + fromPercent);
  }

  /** Escrow only when every gate passes; otherwise contact-only. */
  async resolveContractMode(
    kind: BusinessKind,
    input: {
      requestKind: string;
      bid: { depositAmount: string | null; businessId: number };
    },
    settings: SupplyMarketplaceSettings,
    tx: DbOrTx = this.db.instance,
  ): Promise<SupplyContractMode> {
    if (!SUPPLY_ESCROW_KINDS.includes(kind)) return "CONTACT_ONLY";
    if (!settings.escrowEnabled) return "CONTACT_ONLY";
    if (input.requestKind !== "RFP") return "CONTACT_ONLY";

    const deposit = toMoney(input.bid.depositAmount);
    if (deposit <= 0) return "CONTACT_ONLY";

    const [supplier] = await tx
      .select({
        trustLevel: businessProfiles.trustLevel,
        collateralHeldAmount: businessProfiles.collateralHeldAmount,
        escrowBannedAt: businessProfiles.escrowBannedAt,
      })
      .from(businessProfiles)
      .where(eq(businessProfiles.id, input.bid.businessId))
      .limit(1);

    if (!supplier || supplier.escrowBannedAt) return "CONTACT_ONLY";
    if ((supplier.trustLevel ?? 1) < 2) return "CONTACT_ONLY";

    const minCollateral =
      (supplier.trustLevel ?? 1) >= 3
        ? settings.collateral.minFeaturedToman
        : settings.collateral.minVerifiedToman;
    if (toMoney(supplier.collateralHeldAmount) < minCollateral) return "CONTACT_ONLY";

    return "ESCROW";
  }

  async getPaymentQuote(userId: number, kind: BusinessKind, orderId: number) {
    assertEscrowKind(kind);
    const order = await this.requireBuyerOrder(userId, kind, orderId);
    const settings = await platformSettingsServiceInstance.get("supply_marketplace");
    const contractTotal = toMoney(order.contractTotal);
    const acceptFee = this.computeAcceptFee(contractTotal, settings);
    const depositAmount = toMoney(order.depositAmount);
    const finalDue = toMoney(order.finalDueAmount);

    return {
      orderId: order.id,
      mode: order.mode,
      status: order.status,
      contractTotal,
      acceptFee,
      depositAmount,
      initialDue: acceptFee + depositAmount,
      finalDue,
      amountPaidByBuyer: toMoney(order.amountPaidByBuyer),
      amountHeld: toMoney(order.amountHeld),
      platformFeeAmount: toMoney(order.platformFeeAmount),
    };
  }

  async payInitial(
    userId: number,
    kind: BusinessKind,
    orderId: number,
    returnPath?: string,
    target?: string,
  ) {
    assertEscrowKind(kind);
    const order = await this.requireBuyerOrder(userId, kind, orderId);
    if (order.mode !== "ESCROW") throw new AppError("این سفارش حالت پرداخت امن ندارد.", 409);
    if (order.status !== "PENDING_PAYMENT") {
      throw new AppError("این سفارش در وضعیت پرداخت اولیه نیست.", 409);
    }

    const settings = await platformSettingsServiceInstance.get("supply_marketplace");
    const contractTotal = toMoney(order.contractTotal);
    const acceptFee = this.computeAcceptFee(contractTotal, settings);
    const depositAmount = toMoney(order.depositAmount);
    const totalRequired = acceptFee + depositAmount;
    if (totalRequired <= 0) {
      return this.activateContactStyle(userId, kind, orderId, { acceptFee, depositAmount: 0 });
    }

    requirePaymentGateway(target);
    const wallet = await this.wallet.getWallet(userId);
    const cashBalance = Math.round(wallet.balance);
    const availableToSpend = Math.round(wallet.availableToSpend);

    const feeCover = Math.min(acceptFee, availableToSpend);
    const depositCover = Math.min(depositAmount, cashBalance);
    const payAmount = acceptFee - feeCover + (depositAmount - depositCover);

    if (payAmount <= 0) {
      return this.completeInitialWalletPayment(userId, kind, orderId, acceptFee, depositAmount);
    }

    const payment = await paymentServiceInstance.initiate({
      userId,
      purpose: "SUPPLY_CONTRACT_DEPOSIT",
      amount: payAmount,
      target,
      metadata: {
        kind,
        orderId,
        acceptFee,
        depositAmount,
        totalAmount: totalRequired,
        returnPath: returnPath ?? contractReturnPath(kind, orderId),
      },
    });

    return {
      ...payment,
      walletBalance: cashBalance,
      availableToSpend,
      requiredAmount: totalRequired,
      acceptFee,
      depositAmount,
      shortfall: payAmount,
    };
  }

  async fulfillInitialAfterTopUp(userId: number, metadata: SupplyInitialPaymentMetadata, tx: DbOrTx) {
    assertEscrowKind(metadata.kind);
    const parsed = metadata;
    return this.completeInitialWalletPayment(
      userId,
      parsed.kind,
      parsed.orderId,
      roundToman(parsed.acceptFee),
      roundToman(parsed.depositAmount),
      tx,
    );
  }

  async payFinal(
    userId: number,
    kind: BusinessKind,
    orderId: number,
    returnPath?: string,
    target?: string,
  ) {
    assertEscrowKind(kind);
    const order = await this.requireBuyerOrder(userId, kind, orderId);
    if (order.mode !== "ESCROW") throw new AppError("این سفارش حالت پرداخت امن ندارد.", 409);
    if (order.status !== "AWAITING_FINAL_PAYMENT") {
      throw new AppError("این سفارش در وضعیت پرداخت نهایی نیست.", 409);
    }

    const finalAmount = roundToman(toMoney(order.finalDueAmount));
    if (finalAmount <= 0) {
      return this.advanceAfterFinalHold(userId, kind, orderId, 0);
    }

    requirePaymentGateway(target);
    const wallet = await this.wallet.getWallet(userId);
    const cashBalance = Math.round(wallet.balance);
    if (cashBalance >= finalAmount) {
      return this.completeFinalWalletPayment(userId, kind, orderId, finalAmount);
    }

    const shortfall = finalAmount - cashBalance;
    const payment = await paymentServiceInstance.initiate({
      userId,
      purpose: "SUPPLY_FINAL_PAYMENT",
      amount: shortfall,
      target,
      metadata: {
        kind,
        orderId,
        finalAmount,
        returnPath: returnPath ?? contractReturnPath(kind, orderId),
      },
    });

    return {
      ...payment,
      walletBalance: cashBalance,
      requiredAmount: finalAmount,
      shortfall,
    };
  }

  async fulfillFinalAfterTopUp(userId: number, metadata: SupplyFinalPaymentMetadata, tx: DbOrTx) {
    assertEscrowKind(metadata.kind);
    return this.completeFinalWalletPayment(userId, metadata.kind, metadata.orderId, roundToman(metadata.finalAmount), tx);
  }

  async markDelivered(userId: number, kind: BusinessKind, orderId: number) {
    assertEscrowKind(kind);
    const t = contractTables(kind);
    const order = await this.requireSupplierOrder(userId, kind, orderId);
    if (order.mode !== "ESCROW") throw new AppError("این سفارش حالت پرداخت امن ندارد.", 409);
    if (order.status !== "ACTIVE" && order.status !== "AWAITING_DELIVERY") {
      throw new AppError("این سفارش قابل ثبت تحویل نیست.", 409);
    }

    const now = new Date();
    await this.db.instance
      .update(t.orders)
      .set({ status: "INSPECTION_PENDING", deliveredAt: now })
      .where(eq(t.orders.id, orderId));

    const [updated] = await this.db.instance.select().from(t.orders).where(eq(t.orders.id, orderId)).limit(1);
    return updated;
  }

  async lockCollateral(userId: number, kind: BusinessKind, amountInput?: number) {
    assertEscrowKind(kind);
    const parent = await businessServiceInstance.findParentByOwner(userId);
    if (!parent) throw new AppError("کسب‌وکاری ثبت نشده است.", 404);
    await businessServiceInstance.requireActiveChild(kind, parent.id);

    const settings = await platformSettingsServiceInstance.get("supply_marketplace");
    const [business] = await this.db.instance
      .select({
        trustLevel: businessProfiles.trustLevel,
        collateralHeldAmount: businessProfiles.collateralHeldAmount,
        escrowBannedAt: businessProfiles.escrowBannedAt,
      })
      .from(businessProfiles)
      .where(eq(businessProfiles.id, parent.id))
      .limit(1);

    if (!business || business.escrowBannedAt) {
      throw new AppError("امکان قفل وثیقه برای این کسب‌وکار وجود ندارد.", 403);
    }
    if ((business.trustLevel ?? 1) < 2) {
      throw new AppError("برای وثیقه باید تأیید تخصصی (سطح سبز) داشته باشید.", 403);
    }

    const minRequired =
      (business.trustLevel ?? 1) >= 3
        ? settings.collateral.minFeaturedToman
        : settings.collateral.minVerifiedToman;
    const currentHeld = toMoney(business.collateralHeldAmount);
    const targetAmount = roundToman(amountInput ?? Math.max(minRequired - currentHeld, minRequired));
    if (targetAmount <= 0) {
      return { businessId: parent.id, collateralHeldAmount: currentHeld, escrowEligible: currentHeld >= minRequired };
    }

    const hold = await this.wallet.hold(userId, {
      amount: targetAmount,
      reason: "SUPPLIER_COLLATERAL",
      referenceType: "BUSINESS_PROFILE",
      referenceId: parent.id,
      description: "وثیقه تأمین‌کننده برای سفارش‌های پرداخت امن",
    });

    const nextHeld = currentHeld + targetAmount;
    const escrowEligible = nextHeld >= minRequired;
    await this.db.instance
      .update(businessProfiles)
      .set({
        collateralHeldAmount: toDecimalString(nextHeld)!,
        collateralRequired: toDecimalString(minRequired)!,
        escrowEligible,
      })
      .where(eq(businessProfiles.id, parent.id));

    return {
      businessId: parent.id,
      holdId: hold.hold.id,
      collateralHeldAmount: nextHeld,
      collateralRequired: minRequired,
      escrowEligible,
    };
  }

  private async completeInitialWalletPayment(
    userId: number,
    kind: BusinessKind,
    orderId: number,
    acceptFee: number,
    depositAmount: number,
    tx?: DbOrTx,
  ) {
    const t = contractTables(kind);
    const run = async (db: DbOrTx) => {
      const order = await this.requireBuyerOrder(userId, kind, orderId, db);
      if (order.status !== "PENDING_PAYMENT") {
        throw new AppError("این سفارش در وضعیت پرداخت اولیه نیست.", 409);
      }

      if (acceptFee > 0) {
        await this.wallet.purchase(userId, acceptFee, "کارمزد پذیرش سفارش تأمین", db, {
          allowCredit: true,
          referenceType: t.referenceType,
          referenceId: orderId,
          referenceCode: `SUPPLY-FEE-${kind}-${orderId}`,
        });
      }

      let holdId: number | null = null;
      if (depositAmount > 0) {
        const holdResult = await this.wallet.hold(userId, {
          amount: depositAmount,
          reason: "CONTRACT_DEPOSIT",
          referenceType: t.referenceType,
          referenceId: orderId,
          description: "بیعانه سفارش تأمین",
          tx: db,
        });
        holdId = holdResult.hold.id;
      }

      const paidTotal = acceptFee + depositAmount;
      await db
        .update(t.orders)
        .set({
          status: "ACTIVE",
          platformFeeAmount: toDecimalString(acceptFee) ?? "0",
          amountPaidByBuyer: toDecimalString(paidTotal)!,
          amountHeld: toDecimalString(depositAmount) ?? "0",
        })
        .where(eq(t.orders.id, orderId));

      const [updated] = await db.select().from(t.orders).where(eq(t.orders.id, orderId)).limit(1);
      return {
        outcome: "WALLET_PAID" as const,
        order: updated,
        acceptFee,
        depositAmount,
        holdId,
      };
    };

    if (tx) return run(tx);
    return this.db.instance.transaction(run);
  }

  private async completeFinalWalletPayment(
    userId: number,
    kind: BusinessKind,
    orderId: number,
    finalAmount: number,
    tx?: DbOrTx,
  ) {
    const t = contractTables(kind);
    const run = async (db: DbOrTx) => {
      const order = await this.requireBuyerOrder(userId, kind, orderId, db);
      if (order.status !== "AWAITING_FINAL_PAYMENT") {
        throw new AppError("این سفارش در وضعیت پرداخت نهایی نیست.", 409);
      }

      if (finalAmount > 0) {
        await this.wallet.hold(userId, {
          amount: finalAmount,
          reason: "CONTRACT_FINAL",
          referenceType: t.referenceType,
          referenceId: orderId,
          description: "پرداخت نهایی سفارش تأمین",
          tx: db,
        });
      }

      return this.advanceAfterFinalHold(userId, kind, orderId, finalAmount, db);
    };

    if (tx) return run(tx);
    return this.db.instance.transaction(run);
  }

  private async advanceAfterFinalHold(
    userId: number,
    kind: BusinessKind,
    orderId: number,
    finalAmount: number,
    db: DbOrTx = this.db.instance,
  ) {
    const t = contractTables(kind);
    const order = await this.requireBuyerOrder(userId, kind, orderId, db);
    const prevPaid = toMoney(order.amountPaidByBuyer);
    const prevHeld = toMoney(order.amountHeld);
    const nextPaid = prevPaid + finalAmount;
    const nextHeld = prevHeld + finalAmount;

    await db
      .update(t.orders)
      .set({
        status: "PAYOUT_PENDING",
        amountPaidByBuyer: toDecimalString(nextPaid)!,
        amountHeld: toDecimalString(nextHeld)!,
      })
      .where(eq(t.orders.id, orderId));

    const [updated] = await db.select().from(t.orders).where(eq(t.orders.id, orderId)).limit(1);
    return { outcome: "WALLET_PAID" as const, order: updated, finalAmount };
  }

  private async activateContactStyle(
    userId: number,
    kind: BusinessKind,
    orderId: number,
    amounts: { acceptFee: number; depositAmount: number },
  ) {
    const t = contractTables(kind);
    await this.db.instance
      .update(t.orders)
      .set({
        status: "ACTIVE",
        platformFeeAmount: toDecimalString(amounts.acceptFee) ?? "0",
        amountPaidByBuyer: "0",
        amountHeld: "0",
      })
      .where(eq(t.orders.id, orderId));
    const [updated] = await this.db.instance.select().from(t.orders).where(eq(t.orders.id, orderId)).limit(1);
    return { outcome: "WALLET_PAID" as const, order: updated, acceptFee: amounts.acceptFee, depositAmount: 0, holdId: null };
  }

  private async requireBuyerOrder(userId: number, kind: BusinessKind, orderId: number, db: DbOrTx = this.db.instance) {
    const t = contractTables(kind);
    const [order] = await db
      .select()
      .from(t.orders)
      .where(and(eq(t.orders.id, orderId), eq(t.orders.requesterUserId, userId), isNull(t.orders.deletedAt)))
      .limit(1);
    if (!order) throw new AppError("سفارش یافت نشد.", 404);
    return order;
  }

  private async requireSupplierOrder(userId: number, kind: BusinessKind, orderId: number) {
    const t = contractTables(kind);
    const parent = await businessServiceInstance.findParentByOwner(userId);
    if (!parent) throw new AppError("کسب‌وکاری ثبت نشده است.", 404);

    const [order] = await this.db.instance
      .select()
      .from(t.orders)
      .where(
        and(eq(t.orders.id, orderId), eq(t.orders.businessId, parent.id), isNull(t.orders.deletedAt)),
      )
      .limit(1);
    if (!order) throw new AppError("سفارش یافت نشد.", 404);
    return order;
  }

  /** Sum ACTIVE collateral holds for a business (reconcile denormalized field). */
  async sumActiveCollateral(businessId: number) {
    const parent = await this.db.instance
      .select({ ownerUserId: businessProfiles.ownerUserId })
      .from(businessProfiles)
      .where(eq(businessProfiles.id, businessId))
      .limit(1);
    if (!parent[0]?.ownerUserId) return 0;

    const [row] = await this.db.instance
      .select({ total: sql<string>`COALESCE(SUM(${walletHolds.amount}), 0)` })
      .from(walletHolds)
      .where(
        and(
          eq(walletHolds.userId, parent[0].ownerUserId),
          eq(walletHolds.reason, "SUPPLIER_COLLATERAL"),
          eq(walletHolds.status, "ACTIVE"),
          eq(walletHolds.referenceId, String(businessId)),
        ),
      );
    return toMoney(row?.total);
  }
}

export const supplyContractServiceInstance = new SupplyContractService(dbServiceInstance, walletServiceInstance);
