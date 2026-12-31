import * as XLSX from "xlsx";
import { z } from "zod";

export const IMPORT_COLUMNS = [
  "hubId",
  "hubName",
  "commodityId",
  "commodityName",
  "variantId",
  "minPrice",
  "maxPrice",
  "referencePrice",
  "changePercent",
  "isSupplyDemand",
  "effectiveDate",
] as const;

export type ImportColumnKey = (typeof IMPORT_COLUMNS)[number];

const HEADER_ALIASES: Record<string, ImportColumnKey> = {
  hubid: "hubId",
  "شناسه هاب": "hubId",
  "شناسه میدان": "hubId",
  marketid: "hubId",
  hubname: "hubName",
  "نام هاب": "hubName",
  "نام میدان": "hubName",
  marketname: "hubName",
  commodityid: "commodityId",
  "شناسه محصول": "commodityId",
  baseproductid: "commodityId",
  commodityname: "commodityName",
  "نام محصول": "commodityName",
  baseproductname: "commodityName",
  variantid: "variantId",
  "شناسه واریانت": "variantId",
  minprice: "minPrice",
  "حداقل قیمت": "minPrice",
  maxprice: "maxPrice",
  "حداکثر قیمت": "maxPrice",
  referenceprice: "referencePrice",
  "قیمت مرجع": "referencePrice",
  changepercent: "changePercent",
  "درصد تغییر": "changePercent",
  issupplydemand: "isSupplyDemand",
  supplydemand: "isSupplyDemand",
  "عرضه و تقاضا": "isSupplyDemand",
  عرضهوتقاضا: "isSupplyDemand",
  effectivedate: "effectiveDate",
  "تاریخ اعمال": "effectiveDate",
};

export type ImportTemplateRow = {
  hubId: number;
  hubName: string;
  commodityId: number;
  commodityName: string;
  variantId: number | "";
  minPrice: number | "";
  maxPrice: number | "";
  referencePrice: number | "";
  changePercent: number | "";
  isSupplyDemand: boolean | "";
  effectiveDate: string;
};

export type ParsedImportRow = {
  rowNumber: number;
  hubId: number;
  commodityId: number;
  variantId?: number | null;
  minPrice: number;
  maxPrice: number;
  referencePrice?: number | null;
  changePercent?: number | null;
  isSupplyDemand: boolean;
  effectiveDate: Date;
};

export type ImportRowError = {
  rowNumber: number;
  message: string;
};

export type ImportSkippedRow = {
  rowNumber: number;
  reason: "unchanged" | "hub-filter" | "empty-row";
  message: string;
};

/** Stable template row order: hub → commodity id → variant id. */
export const sortImportTemplateRows = (rows: ImportTemplateRow[]): ImportTemplateRow[] =>
  [...rows].sort((left, right) => {
    if (left.hubId !== right.hubId) return left.hubId - right.hubId;
    if (left.commodityId !== right.commodityId) return left.commodityId - right.commodityId;

    const leftVariant = left.variantId === "" ? 0 : Number(left.variantId);
    const rightVariant = right.variantId === "" ? 0 : Number(right.variantId);
    return leftVariant - rightVariant;
  });

const emptyCell = (value: unknown): boolean => {
  if (value == null) return true;
  if (typeof value === "string" && value.trim() === "") return true;
  return false;
};

const normalizeHeader = (value: unknown): string =>
  String(value ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();

const resolveHeaderKey = (raw: unknown): ImportColumnKey | null => {
  const normalized = normalizeHeader(raw);
  if (!normalized) return null;
  if (IMPORT_COLUMNS.includes(normalized as ImportColumnKey)) return normalized as ImportColumnKey;
  return HEADER_ALIASES[normalized] ?? null;
};

const parseOptionalNumber = (value: unknown): number | null | undefined => {
  if (emptyCell(value)) return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return undefined;
  return n;
};

/** Signed change %: empty → null, invalid → undefined. */
const parseOptionalSignedChangePercent = (value: unknown): number | null | undefined => {
  if (emptyCell(value)) return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < -1000 || n > 1000) return undefined;
  return n;
};

const SUPPLY_DEMAND_TRUE = new Set([
  "true",
  "1",
  "yes",
  "on",
  "بله",
  "آری",
  "عرضه و تقاضا",
  "عرضهوتقاضا",
]);
const SUPPLY_DEMAND_FALSE = new Set(["false", "0", "no", "off", "خیر", "نه"]);

const isSupplyDemandPhrase = (value: unknown): boolean => {
  if (emptyCell(value)) return false;
  const normalized = String(value).trim().replace(/\s+/g, " ");
  return SUPPLY_DEMAND_TRUE.has(normalized.toLowerCase()) || SUPPLY_DEMAND_TRUE.has(normalized);
};

/** Empty → false. Invalid → undefined. */
const parseOptionalSupplyDemand = (value: unknown): boolean | undefined => {
  if (emptyCell(value)) return false;
  if (typeof value === "boolean") return value;
  if (typeof value === "number") {
    if (value === 1) return true;
    if (value === 0) return false;
    return undefined;
  }
  const normalized = String(value).trim().replace(/\s+/g, " ");
  const lower = normalized.toLowerCase();
  if (SUPPLY_DEMAND_TRUE.has(lower) || SUPPLY_DEMAND_TRUE.has(normalized)) return true;
  if (SUPPLY_DEMAND_FALSE.has(lower) || SUPPLY_DEMAND_FALSE.has(normalized)) return false;
  return undefined;
};

const parseRequiredPositiveInt = (value: unknown): number | undefined => {
  if (emptyCell(value)) return undefined;
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) return undefined;
  return n;
};

const parseOptionalPositiveInt = (value: unknown): number | null | undefined => {
  if (emptyCell(value)) return null;
  return parseRequiredPositiveInt(value);
};

/** Accepts Date serial from Excel, YYYY-MM-DD, or JS date string. Defaults to today. */
const parseEffectiveDate = (value: unknown): Date | undefined => {
  if (emptyCell(value)) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return today;
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (!parsed) return undefined;
    return new Date(parsed.y, parsed.m - 1, parsed.d);
  }

  const raw = String(value).trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (iso) {
    const date = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    return Number.isNaN(date.getTime()) ? undefined : date;
  }

  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return undefined;
  date.setHours(0, 0, 0, 0);
  return date;
};

const ImportRowSchema = z
  .object({
    hubId: z.number().int().positive(),
    commodityId: z.number().int().positive(),
    variantId: z.number().int().positive().nullable().optional(),
    minPrice: z.number().nonnegative(),
    maxPrice: z.number().nonnegative(),
    referencePrice: z.number().nonnegative().nullable().optional(),
    changePercent: z.number().min(-1000).max(1000).nullable().optional(),
    isSupplyDemand: z.boolean(),
    effectiveDate: z.date(),
  })
  .superRefine((data, ctx) => {
    if (data.isSupplyDemand) return;
    if (data.minPrice > data.maxPrice) {
      ctx.addIssue({
        code: "custom",
        message: "حداقل قیمت نباید بیشتر از حداکثر قیمت باشد",
        path: ["minPrice"],
      });
    }
  });

export const mapSheetRows = (sheet: XLSX.WorkSheet): Record<ImportColumnKey, unknown>[] => {
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: "" });
  if (matrix.length === 0) return [];

  const headerRow = matrix[0] ?? [];
  const columnIndex = new Map<ImportColumnKey, number>();

  headerRow.forEach((cell, index) => {
    const key = resolveHeaderKey(cell);
    if (key) columnIndex.set(key, index);
  });

  const requiredKeys: ImportColumnKey[] = ["hubId", "commodityId"];
  for (const key of requiredKeys) {
    if (!columnIndex.has(key)) {
      throw new Error(`ستون «${key}» در فایل یافت نشد. از قالب اکسل استفاده کنید.`);
    }
  }

  return matrix.slice(1).map((row) => {
    const record = {} as Record<ImportColumnKey, unknown>;
    for (const key of IMPORT_COLUMNS) {
      const index = columnIndex.get(key);
      record[key] = index != null ? row[index] ?? "" : "";
    }
    return record;
  });
};

export const parseImportRow = (
  row: Record<ImportColumnKey, unknown>,
  rowNumber: number,
): { ok: true; data: ParsedImportRow } | { ok: false; error: ImportRowError } => {
  const parsedSupplyDemand = parseOptionalSupplyDemand(row.isSupplyDemand);
  const phraseSupplyDemand =
    isSupplyDemandPhrase(row.minPrice) ||
    isSupplyDemandPhrase(row.maxPrice) ||
    isSupplyDemandPhrase(row.referencePrice);
  const isSupplyDemand = parsedSupplyDemand === true || phraseSupplyDemand;

  if (!isSupplyDemand && emptyCell(row.minPrice) && emptyCell(row.maxPrice)) {
    return { ok: false, error: { rowNumber, message: "ردیف خالی — رد شد" } };
  }

  const hubId = parseRequiredPositiveInt(row.hubId);
  const commodityId = parseRequiredPositiveInt(row.commodityId);
  const variantId = parseOptionalPositiveInt(row.variantId);
  const minPrice = isSupplyDemand ? 0 : parseOptionalNumber(row.minPrice);
  const maxPrice = isSupplyDemand ? 0 : parseOptionalNumber(row.maxPrice);
  const referencePrice = isSupplyDemand ? null : parseOptionalNumber(row.referencePrice);
  const changePercent = isSupplyDemand ? null : parseOptionalSignedChangePercent(row.changePercent);
  const effectiveDate = parseEffectiveDate(row.effectiveDate);

  if (parsedSupplyDemand === undefined && !phraseSupplyDemand) {
    return { ok: false, error: { rowNumber, message: "مقدار عرضه و تقاضا نامعتبر است" } };
  }

  if (hubId == null) {
    return { ok: false, error: { rowNumber, message: "شناسه هاب نامعتبر است" } };
  }
  if (commodityId == null) {
    return { ok: false, error: { rowNumber, message: "شناسه محصول نامعتبر است" } };
  }
  if (variantId === undefined) {
    return { ok: false, error: { rowNumber, message: "شناسه واریانت نامعتبر است" } };
  }
  if (minPrice == null || minPrice === undefined) {
    return { ok: false, error: { rowNumber, message: "حداقل قیمت نامعتبر است" } };
  }
  if (maxPrice == null || maxPrice === undefined) {
    return { ok: false, error: { rowNumber, message: "حداکثر قیمت نامعتبر است" } };
  }
  if (referencePrice === undefined) {
    return { ok: false, error: { rowNumber, message: "قیمت مرجع نامعتبر است" } };
  }
  if (changePercent === undefined) {
    return { ok: false, error: { rowNumber, message: "درصد تغییر نامعتبر است" } };
  }
  if (effectiveDate == null) {
    return { ok: false, error: { rowNumber, message: "تاریخ اعمال نامعتبر است" } };
  }

  const parsed = ImportRowSchema.safeParse({
    hubId,
    commodityId,
    variantId,
    minPrice,
    maxPrice,
    referencePrice,
    changePercent,
    isSupplyDemand,
    effectiveDate,
  });

  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? "داده نامعتبر";
    return { ok: false, error: { rowNumber, message } };
  }

  return { ok: true, data: { rowNumber, ...parsed.data } };
};

export type ParseSpreadsheetResult = {
  rows: ParsedImportRow[];
  errors: ImportRowError[];
  skipped: number;
  skippedRows: ImportSkippedRow[];
};

export const parseSpreadsheetBuffer = (buffer: Buffer): ParseSpreadsheetResult => {
  const workbook = XLSX.read(buffer, { type: "buffer" });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) throw new Error("فایل اکسل خالی است.");

  const sheet = workbook.Sheets[sheetName];
  if (!sheet) throw new Error("برگه اکسل یافت نشد.");

  const rows = mapSheetRows(sheet);
  const parsed: ParsedImportRow[] = [];
  const errors: ImportRowError[] = [];
  const skippedRows: ImportSkippedRow[] = [];

  rows.forEach((row, index) => {
    const rowNumber = index + 2;
    const allIdentityEmpty =
      emptyCell(row.hubId) &&
      emptyCell(row.commodityId) &&
      emptyCell(row.minPrice) &&
      emptyCell(row.maxPrice) &&
      emptyCell(row.isSupplyDemand);
    if (allIdentityEmpty) return;

    const result = parseImportRow(row, rowNumber);
    if (result.ok) {
      parsed.push(result.data);
    } else if (result.error.message === "ردیف خالی — رد شد") {
      skippedRows.push({
        rowNumber,
        reason: "empty-row",
        message: result.error.message,
      });
    } else {
      errors.push(result.error);
    }
  });

  if (parsed.length === 0 && errors.length === 0 && skippedRows.length === 0) {
    throw new Error("هیچ ردیف معتبری برای وارد کردن یافت نشد. حداقل و حداکثر قیمت یا عرضه و تقاضا را پر کنید.");
  }

  return { rows: parsed, errors, skipped: skippedRows.length, skippedRows };
};

export const buildImportWorkbookBuffer = (rows: ImportTemplateRow[]): Buffer => {
  const sortedRows = sortImportTemplateRows(rows);
  const header = [
    "hubId",
    "hubName",
    "commodityId",
    "commodityName",
    "variantId",
    "minPrice",
    "maxPrice",
    "referencePrice",
    "changePercent",
    "isSupplyDemand",
    "effectiveDate",
  ];

  const data = [
    header,
    ...sortedRows.map((row) => [
      row.hubId,
      row.hubName,
      row.commodityId,
      row.commodityName,
      row.variantId,
      row.minPrice,
      row.maxPrice,
      row.referencePrice,
      row.changePercent,
      row.isSupplyDemand === true ? "1" : "",
      // Keep as text so Excel doesn't convert to serial and shift the day.
      String(row.effectiveDate),
    ]),
  ];

  const sheet = XLSX.utils.aoa_to_sheet(data);

  // Force effectiveDate column (K) as text.
  for (let index = 1; index <= sortedRows.length; index += 1) {
    const cell = sheet[`K${index + 1}`];
    if (cell) {
      cell.t = "s";
      cell.z = "@";
      cell.v = String(sortedRows[index - 1]?.effectiveDate ?? "");
    }
  }

  sheet["!cols"] = [
    { wch: 10 },
    { wch: 24 },
    { wch: 14 },
    { wch: 28 },
    { wch: 12 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 16 },
    { wch: 14 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, "hub-prices");
  return Buffer.from(XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }));
};

export const toDateOnlyString = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

/** Normalize MySQL DATE / Date / ISO string to YYYY-MM-DD without UTC shift. */
export const normalizeSnapshotDay = (value: string | Date): string => {
  if (value instanceof Date) {
    const y = value.getUTCFullYear();
    const m = String(value.getUTCMonth() + 1).padStart(2, "0");
    const d = String(value.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  const matched = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value).trim());
  if (matched) return `${matched[1]}-${matched[2]}-${matched[3]}`;

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value).slice(0, 10);
  return normalizeSnapshotDay(parsed);
};
