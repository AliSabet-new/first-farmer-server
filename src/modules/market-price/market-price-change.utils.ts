export type MarketPriceChangeType = "weekly" | "latest-official" | "missing-baseline";

export type MarketPriceChangeResult = {
  percent: number | null;
  type: MarketPriceChangeType | null;
  basisStatus: "valid" | "missing-baseline";
  basisDate: string | null;
  currentDate: string | null;
  weeksDistance: number | null;
};

export type MarketPriceHistoryRow = {
  effectiveDate: string | Date;
  minPrice: string | number;
  maxPrice: string | number;
  referencePrice?: string | number | null;
};

export function normalizeMarketPriceDate(value: string | Date): string {
  if (value instanceof Date) {
    const y = value.getUTCFullYear();
    const m = String(value.getUTCMonth() + 1).padStart(2, "0");
    const d = String(value.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  return String(value).slice(0, 10);
}

export function positiveMarketPrice(value: string | number | null | undefined): number | null {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
}

export function isSupplyDemandMarketPrice(row: MarketPriceHistoryRow): boolean {
  return (
    positiveMarketPrice(row.minPrice) == null &&
    positiveMarketPrice(row.maxPrice) == null &&
    positiveMarketPrice(row.referencePrice) == null
  );
}

function distinctRows(rows: MarketPriceHistoryRow[]): MarketPriceHistoryRow[] {
  const result: MarketPriceHistoryRow[] = [];
  const seen = new Set<string>();

  for (const row of rows) {
    const day = normalizeMarketPriceDate(row.effectiveDate);
    if (seen.has(day)) continue;
    seen.add(day);
    result.push(row);
  }

  return result;
}

export function calculateMarketPriceChange(
  rows: MarketPriceHistoryRow[],
  field: "minPrice" | "maxPrice" | "referencePrice",
): MarketPriceChangeResult {
  const ordered = distinctRows(rows);
  const current = ordered[0];

  if (!current) {
    return {
      percent: null,
      type: null,
      basisStatus: "missing-baseline",
      basisDate: null,
      currentDate: null,
      weeksDistance: null,
    };
  }

  const currentValue = positiveMarketPrice(current[field]);
  const currentDate = normalizeMarketPriceDate(current.effectiveDate);
  if (currentValue == null) {
    return {
      percent: null,
      type: null,
      basisStatus: "missing-baseline",
      basisDate: null,
      currentDate,
      weeksDistance: null,
    };
  }

  const previousRows = ordered.slice(1);
  const baseline = previousRows.find((row) => positiveMarketPrice(row[field]) != null);
  if (!baseline) {
    return {
      percent: null,
      type: "missing-baseline",
      basisStatus: "missing-baseline",
      basisDate: null,
      currentDate,
      weeksDistance: null,
    };
  }

  const baselineValue = positiveMarketPrice(baseline[field])!;
  const percent = Number((((currentValue - baselineValue) / baselineValue) * 100).toFixed(2));
  const basisDate = normalizeMarketPriceDate(baseline.effectiveDate);
  const currentTime = Date.parse(`${currentDate}T00:00:00Z`);
  const basisTime = Date.parse(`${basisDate}T00:00:00Z`);
  const weeksDistance =
    Number.isFinite(currentTime) && Number.isFinite(basisTime)
      ? Math.max(1, Math.round((currentTime - basisTime) / (7 * 24 * 60 * 60 * 1000)))
      : null;

  const directlyPrevious = previousRows[0] === baseline;
  const isWeekly = directlyPrevious && (weeksDistance == null || weeksDistance <= 1);
  return {
    percent,
    type: isWeekly ? "weekly" : "latest-official",
    basisStatus: "valid",
    basisDate,
    currentDate,
    weeksDistance,
  };
}
