import type {
  ListingEntityPromotionFees,
  ListingEntityPromotionFeesPartial,
  PromotionFeeQuote,
  PromotionFeesSettings,
  PromotionFeesSettingsPartial,
  SpecialSaleFeePackage,
} from "@modules/platform-settings/platform-settings.registry";

export type EnrichedPromotionFeeQuote = PromotionFeeQuote & {
  hasDiscount: boolean;
  discountPercent: number | null;
  savings: number;
};

export function normalizeSpecialSalePerDay(value: unknown): PromotionFeeQuote {
  if (typeof value === "number" && Number.isFinite(value)) {
    return { amount: value, listAmount: value };
  }

  if (value && typeof value === "object" && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    return {
      amount: Number(record.amount ?? 0),
      listAmount: record.listAmount == null ? null : Number(record.listAmount),
    };
  }

  return { amount: 50_000, listAmount: 50_000 };
}

export function normalizeListingEntityPromotionFees(entity: unknown): ListingEntityPromotionFees {
  if (!entity || typeof entity !== "object" || Array.isArray(entity)) {
    return entity as ListingEntityPromotionFees;
  }

  const record = entity as Record<string, unknown>;
  return {
    ...(record as ListingEntityPromotionFees),
    specialSalePerDay: normalizeSpecialSalePerDay(record.specialSalePerDay),
  };
}

export function mergePromotionFeeQuote(
  current: PromotionFeeQuote,
  partial?: Partial<PromotionFeeQuote> | null,
): PromotionFeeQuote {
  if (!partial) return current;

  return {
    amount: partial.amount ?? current.amount,
    listAmount: partial.listAmount !== undefined ? partial.listAmount : current.listAmount,
  };
}

export function mergeSpecialSalePackages(
  current: SpecialSaleFeePackage[],
  partial?: Array<Partial<SpecialSaleFeePackage> & { days: number }> | null,
): SpecialSaleFeePackage[] {
  if (!partial?.length) return current;

  const byDays = new Map(current.map((item) => [item.days, item]));

  for (const item of partial) {
    const existing = byDays.get(item.days);
    if (existing) {
      byDays.set(item.days, {
        days: item.days,
        amount: item.amount ?? existing.amount,
        listAmount: item.listAmount !== undefined ? item.listAmount : existing.listAmount,
      });
      continue;
    }

    if (item.amount != null) {
      byDays.set(item.days, {
        days: item.days,
        amount: item.amount,
        listAmount: item.listAmount ?? null,
      });
    }
  }

  return [...byDays.values()].sort((a, b) => a.days - b.days);
}

export function mergeListingEntityPromotionFees(
  current: ListingEntityPromotionFees,
  partial?: ListingEntityPromotionFeesPartial | null,
): ListingEntityPromotionFees {
  if (!partial) return current;

  return {
    upgrade: mergePromotionFeeQuote(current.upgrade, partial.upgrade),
    discount: mergePromotionFeeQuote(current.discount, partial.discount),
    quickSale: mergePromotionFeeQuote(current.quickSale, partial.quickSale),
    specialSalePerDay: mergePromotionFeeQuote(current.specialSalePerDay, partial.specialSalePerDay),
    specialSalePackages: mergeSpecialSalePackages(current.specialSalePackages, partial.specialSalePackages),
  };
}

export function mergePromotionFeesSettings(
  current: PromotionFeesSettings,
  partial?: PromotionFeesSettingsPartial | null,
): PromotionFeesSettings {
  if (!partial) return current;

  return {
    currency: partial.currency ?? current.currency,
    landingBannerPlacementFee: partial.landingBannerPlacementFee ?? current.landingBannerPlacementFee,
    classified: mergeListingEntityPromotionFees(current.classified, partial.classified),
    ownerProduct: mergeListingEntityPromotionFees(current.ownerProduct, partial.ownerProduct),
    business: mergeListingEntityPromotionFees(current.business, partial.business),
    equipmentOffering: mergeListingEntityPromotionFees(current.equipmentOffering, partial.equipmentOffering),
  };
}

export function enrichPromotionFeeQuote(quote: PromotionFeeQuote): EnrichedPromotionFeeQuote {
  const amount = quote.amount;
  const listAmount = quote.listAmount ?? null;
  const hasDiscount = listAmount != null && listAmount > amount;
  const discountPercent = hasDiscount ? Math.round((1 - amount / listAmount) * 100) : null;

  return {
    amount,
    listAmount,
    hasDiscount,
    discountPercent,
    savings: hasDiscount ? listAmount - amount : 0,
  };
}

export function enrichListingEntityPromotionFees(fees: ListingEntityPromotionFees) {
  return {
    upgrade: enrichPromotionFeeQuote(fees.upgrade),
    discount: enrichPromotionFeeQuote(fees.discount),
    quickSale: enrichPromotionFeeQuote(fees.quickSale),
    specialSalePerDay: enrichPromotionFeeQuote(fees.specialSalePerDay),
    specialSalePackages: fees.specialSalePackages.map((item) => ({
      ...item,
      ...enrichPromotionFeeQuote(item),
    })),
  };
}

export function enrichPromotionFeesSettings(settings: PromotionFeesSettings) {
  return {
    currency: settings.currency,
    landingBannerPlacementFee: settings.landingBannerPlacementFee,
    classified: enrichListingEntityPromotionFees(settings.classified),
    ownerProduct: enrichListingEntityPromotionFees(settings.ownerProduct),
    business: enrichListingEntityPromotionFees(settings.business),
    equipmentOffering: enrichListingEntityPromotionFees(settings.equipmentOffering),
  };
}
