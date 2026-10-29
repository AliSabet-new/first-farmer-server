import type { MarketplaceIntent, MarketplacePrimaryGroup } from "@modules/compare/compare.insights";

/** Bump when score weights / thresholds change — recorded in eval fixtures. */
export const SCORER_VERSION = "v2";

export type CompareRoutingConfidence = "high" | "medium" | "low";

export type CompareRouteOption = {
  label: string;
  href: string;
  lane: MarketplacePrimaryGroup;
};

export type LaneProbeDetail = {
  hitCount: number;
  /** Products/ads with a usable price. */
  pricedCount: number;
  /** Suppliers with trustLevel >= 2. */
  verifiedCount: number;
  /**
   * Supplier hits that matched via catalog/tags rather than shop name
   * (heuristic: name does not contain the query needle).
   */
  catalogMatchCount: number;
  /** Title/name exact match to query. */
  exactMatchCount: number;
  /** Title/name contains query (or query contains title). */
  containsMatchCount: number;
  /** Rows with fresh observedAt when known. */
  freshCount: number;
  /** Probe threw / timed out — not the same as zero hits. */
  unavailable?: boolean;
};

export type MarketplaceLaneProbeMap = Record<MarketplacePrimaryGroup, LaneProbeDetail>;

export type ScoreMarketplaceLanesResult = {
  destination: "handoff" | "clarify" | "empty";
  confidence: CompareRoutingConfidence;
  href?: string;
  primaryLane?: MarketplacePrimaryGroup;
  alternates: CompareRouteOption[];
  clarifyOptions: CompareRouteOption[];
  scores: Array<{ lane: MarketplacePrimaryGroup; score: number }>;
  scorerVersion: string;
  /** True when one or more probed lanes failed. */
  hadUnavailableProbes?: boolean;
};

const LANE_PATH: Record<MarketplacePrimaryGroup, string> = {
  products: "/products",
  ads: "/ads",
  inputsSuppliers: "/inputs-suppliers",
  equipmentSuppliers: "/equipment-suppliers",
  productSuppliers: "/product-suppliers",
};

const LANE_LABEL: Record<MarketplacePrimaryGroup, string> = {
  products: "محصولات",
  ads: "آگهی‌ها",
  inputsSuppliers: "تأمین‌کننده‌های نهاده",
  equipmentSuppliers: "تأمین‌کننده‌های تجهیزات",
  productSuppliers: "تأمین‌کننده‌های محصول",
};

const ALL_LANES: MarketplacePrimaryGroup[] = [
  "products",
  "ads",
  "inputsSuppliers",
  "equipmentSuppliers",
  "productSuppliers",
];

export function emptyLaneProbe(unavailable = false): LaneProbeDetail {
  return {
    hitCount: 0,
    pricedCount: 0,
    verifiedCount: 0,
    catalogMatchCount: 0,
    exactMatchCount: 0,
    containsMatchCount: 0,
    freshCount: 0,
    ...(unavailable ? { unavailable: true } : {}),
  };
}

export function handoffFeedHref(path: string, q: string) {
  return `${path}?search=${encodeURIComponent(q)}&from=compare`;
}

export function routeOptionFor(lane: MarketplacePrimaryGroup, q: string): CompareRouteOption {
  return {
    lane,
    label: LANE_LABEL[lane],
    href: handoffFeedHref(LANE_PATH[lane], q),
  };
}

function intentBoost(lane: MarketplacePrimaryGroup, intent: MarketplaceIntent): number {
  if (intent === "inputs" && lane === "inputsSuppliers") return 28;
  if (intent === "equipment" && lane === "equipmentSuppliers") return 28;
  if (intent === "general" && lane === "products") return 6;
  if (intent === "general" && lane === "ads") return 2;
  return 0;
}

/**
 * Relevance-first scoring (v2):
 * exact/contains match → priced quality → catalog specificity → freshness → trust → volume.
 */
function scoreLane(
  lane: MarketplacePrimaryGroup,
  probe: LaneProbeDetail,
  intent: MarketplaceIntent,
): number {
  if (probe.unavailable) return 0;
  if (probe.hitCount <= 0) return 0;

  const isSupplier =
    lane === "inputsSuppliers" ||
    lane === "equipmentSuppliers" ||
    lane === "productSuppliers";

  let score = 0;

  // 1) Exact / contains match (relevance)
  score += Math.min(probe.exactMatchCount, 4) * 22;
  score += Math.min(probe.containsMatchCount, 6) * 12;

  // 2) Priced / active quality (products/ads)
  if (!isSupplier) {
    score += Math.min(probe.pricedCount, 6) * 10;
    if (probe.hitCount === 1 && probe.pricedCount === 0 && probe.exactMatchCount === 0) {
      score -= 12;
    }
  }

  // 3) Catalog specificity (suppliers)
  if (isSupplier) {
    score += Math.min(probe.catalogMatchCount, 6) * 11;
    if (probe.catalogMatchCount >= 2) score += 8;
  }

  // 4) Freshness
  score += Math.min(probe.freshCount, 6) * 4;

  // 5) Trust (supporting, not dominant)
  if (isSupplier) {
    score += Math.min(probe.verifiedCount, 6) * 5;
    if (probe.catalogMatchCount >= 1 && probe.verifiedCount >= 1) score += 6;
  }

  // 6) Volume as weak supporting evidence
  score += Math.min(probe.hitCount, 6) * 3;

  // Intent boost — full only when lane has relevance evidence (not trust/volume alone).
  const relevanceEvidence =
    probe.exactMatchCount + probe.containsMatchCount + probe.catalogMatchCount;
  const boost = intentBoost(lane, intent);
  if (boost > 0) {
    score += relevanceEvidence > 0 ? boost : Math.floor(boost * 0.2);
  }

  // Direct product exact match should beat trust-only supplier volume
  if (!isSupplier && probe.exactMatchCount >= 1 && probe.pricedCount >= 1) {
    score += 18;
  }

  // Trust-only suppliers (no catalog/name relevance) stay capped vs exact products
  if (isSupplier && relevanceEvidence === 0 && probe.verifiedCount > 0) {
    score = Math.min(score, 36);
  }

  return Math.max(0, score);
}

function softenConfidence(
  confidence: CompareRoutingConfidence,
  hadUnavailable: boolean,
): CompareRoutingConfidence {
  if (!hadUnavailable) return confidence;
  if (confidence === "high") return "medium";
  if (confidence === "medium") return "low";
  return "low";
}

/**
 * Pure lane scorer v2.
 *
 * Thresholds (not calibrated probabilities):
 * - high: clear winner → auto handoff
 * - medium: winner with runner-up → handoff + alternates
 * - low / tie: clarify (max 2 options)
 */
export function scoreMarketplaceLanes(
  q: string,
  probes: MarketplaceLaneProbeMap,
  intent: MarketplaceIntent,
): ScoreMarketplaceLanesResult {
  const hadUnavailable = ALL_LANES.some((lane) => probes[lane]?.unavailable === true);

  const scores = ALL_LANES.map((lane) => ({
    lane,
    score: scoreLane(lane, probes[lane] ?? emptyLaneProbe(), intent),
  })).sort((a, b) => b.score - a.score || a.lane.localeCompare(b.lane));

  const top = scores[0];
  const second = scores[1];
  const positive = scores.filter((s) => s.score > 0);

  if (!top || top.score <= 0) {
    return {
      destination: "empty",
      confidence: "low",
      alternates: [],
      clarifyOptions: [],
      scores,
      scorerVersion: SCORER_VERSION,
      hadUnavailableProbes: hadUnavailable,
    };
  }

  const gap = top.score - (second?.score ?? 0);
  const tied =
    Boolean(second && second.score > 0) &&
    gap < 18 &&
    second!.score >= Math.min(24, top.score * 0.72);

  // Strong clear winner
  if (top.score >= 52 && gap >= 22 && !tied) {
    return {
      destination: "handoff",
      confidence: softenConfidence("high", hadUnavailable),
      href: routeOptionFor(top.lane, q).href,
      primaryLane: top.lane,
      alternates: [],
      clarifyOptions: [],
      scores,
      scorerVersion: SCORER_VERSION,
      hadUnavailableProbes: hadUnavailable,
    };
  }

  // Ambiguous: ask once
  if (tied || (top.score < 30 && positive.length >= 2)) {
    const options = positive.slice(0, 2).map((s) => routeOptionFor(s.lane, q));
    return {
      destination: "clarify",
      confidence: "low",
      primaryLane: top.lane,
      alternates: [],
      clarifyOptions: options,
      scores,
      scorerVersion: SCORER_VERSION,
      hadUnavailableProbes: hadUnavailable,
    };
  }

  const alternates =
    second && second.score >= 20 && gap < 38
      ? [routeOptionFor(second.lane, q)]
      : positive.length > 1 && gap < 28
        ? [routeOptionFor(positive[1]!.lane, q)]
        : [];

  const rawConfidence: CompareRoutingConfidence = top.score >= 40 ? "medium" : "low";

  return {
    destination: "handoff",
    confidence: softenConfidence(rawConfidence, hadUnavailable),
    href: routeOptionFor(top.lane, q).href,
    primaryLane: top.lane,
    alternates: alternates.slice(0, 2),
    clarifyOptions: [],
    scores,
    scorerVersion: SCORER_VERSION,
    hadUnavailableProbes: hadUnavailable,
  };
}

export function judgmentLineForLane(input: {
  lane: MarketplacePrimaryGroup;
  recommendationCount: number;
  avgReliable: boolean;
  verifiedSupplierCount: number;
  sparseHint: string | null;
}): string {
  const { lane, recommendationCount, avgReliable, verifiedSupplierCount, sparseHint } = input;
  const isSupplier =
    lane === "inputsSuppliers" ||
    lane === "equipmentSuppliers" ||
    lane === "productSuppliers";

  if (recommendationCount === 0) {
    return sparseHint?.trim()
      ? sparseHint
      : "پیشنهاد قوی نیست — همه نتایج مرتبط را در لیست پایین ببین.";
  }

  if (isSupplier) {
    if (verifiedSupplierCount > 0) {
      return `${verifiedSupplierCount.toLocaleString("fa-IR")} تأمین‌کننده تأییدشده مرتبط با این جستجو در کاتالوگ.`;
    }
    return "تأمین‌کننده‌های مرتبط پیدا شد؛ وضعیت تأیید را در پیشنهادها بررسی کن.";
  }

  if (lane === "products") {
    // Never claim avg-based judgment without a reliable fair sample.
    if (avgReliable) {
      return "پیشنهاد بر اساس ارزان‌ترین واحد قابل‌مقایسه و نزدیکی به میانگین.";
    }
    return recommendationCount >= 2
      ? "چند عرضه مرتبط — بدون میانگین قابل‌اعتماد؛ پیشنهاد سیستم را با لیست کامل مقایسه کن."
      : "پیشنهاد محدود است؛ هنوز دادهٔ کافی برای میانگین قابل‌مقایسه نیست.";
  }

  return recommendationCount > 0
    ? "آگهی‌های مرتبط با قیمت اعلام‌شده — بقیه را در لیست ببین."
    : "پیشنهاد قوی برای آگهی نیست.";
}
