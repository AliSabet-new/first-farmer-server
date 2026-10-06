import fs from "fs/promises";
import path from "path";

import * as XLSX from "xlsx";

import { createErrorWithMessage, Errors, normalizeIranPhone, toLatinDigits } from "@/common";
import { smsServiceInstance } from "@modules/sms/sms.listener";

export type SmsBroadcastKind = "classified" | "owner-product";

export type SmsBroadcastRowResult = {
  row: number;
  phone: string;
  title: string;
  ok: boolean;
  error?: string;
};

export type SmsBroadcastResult = {
  kind: SmsBroadcastKind;
  total: number;
  sent: number;
  failed: number;
  rows: SmsBroadcastRowResult[];
};

const MAX_ROWS = 1000;

const resolveStoredPath = (stored: string) => {
  const normalized = stored.replace(/\\/g, "/");
  if (path.isAbsolute(normalized)) return normalized;
  return path.join(process.cwd(), normalized.replace(/^\//, ""));
};

const PHONE_HEADERS = new Set(["شماره", "شماره موبایل", "موبایل", "تلفن", "phone", "mobile", "number"]);
const TITLE_HEADERS = new Set(["عنوان", "title"]);

const cellText = (value: unknown) => toLatinDigits(String(value ?? "")).trim();

const headerKey = (value: unknown) => cellText(value).toLowerCase();

export class AdminSmsBroadcastService {
  async sendFromFile(kind: SmsBroadcastKind, filePath: string): Promise<SmsBroadcastResult> {
    try {
      const buffer = await fs.readFile(resolveStoredPath(filePath));
      const rows = this.parseRows(buffer);
      if (rows.length === 0) {
        throw createErrorWithMessage(Errors.BadRequest, "فایل ردیف قابل ارسال ندارد. ستون‌ها باید شماره و عنوان باشند.");
      }

      const results: SmsBroadcastRowResult[] = [];
      for (const row of rows) {
        const sent = await smsServiceInstance.sendBulkTitle(kind, row.phone, row.title);
        results.push({
          row: row.row,
          phone: row.phone,
          title: row.title,
          ok: sent.ok,
          error: sent.error,
        });
        if (!sent.ok && sent.error?.includes("FARAZ_SMS_BULK_")) {
          throw createErrorWithMessage(Errors.BadRequest, sent.error);
        }
      }

      const sent = results.filter((row) => row.ok).length;
      return {
        kind,
        total: results.length,
        sent,
        failed: results.length - sent,
        rows: results,
      };
    } finally {
      await fs.unlink(filePath).catch(() => undefined);
    }
  }

  private parseRows(buffer: Buffer): Array<{ row: number; phone: string; title: string }> {
    const workbook = XLSX.read(buffer, { type: "buffer" });
    const sheetName = workbook.SheetNames[0];
    if (!sheetName) return [];
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) return [];
    const matrix = XLSX.utils.sheet_to_json<(string | number | null)[]>(sheet, {
      header: 1,
      defval: "",
      raw: false,
    });

    let phoneIndex = 0;
    let titleIndex = 1;
    let start = 0;
    const first = matrix[0] ?? [];
    const phoneHeader = first.findIndex((cell) => PHONE_HEADERS.has(headerKey(cell)));
    const titleHeader = first.findIndex((cell) => TITLE_HEADERS.has(headerKey(cell)));
    if (phoneHeader >= 0 && titleHeader >= 0) {
      phoneIndex = phoneHeader;
      titleIndex = titleHeader;
      start = 1;
    }

    const parsed: Array<{ row: number; phone: string; title: string }> = [];
    for (let index = start; index < matrix.length; index += 1) {
      const cells = matrix[index] ?? [];
      const phone = normalizeIranPhone(cellText(cells[phoneIndex]));
      const title = String(cells[titleIndex] ?? "").trim();
      if (!phone && !title) continue;
      if (!/^09\d{9}$/.test(phone)) {
        throw createErrorWithMessage(
          Errors.BadRequest,
          `ردیف ${(index + 1).toLocaleString("fa-IR")} شماره معتبر ندارد.`,
        );
      }
      if (!title) {
        throw createErrorWithMessage(
          Errors.BadRequest,
          `ردیف ${(index + 1).toLocaleString("fa-IR")} عنوان ندارد.`,
        );
      }
      parsed.push({ row: index + 1, phone, title });
      if (parsed.length > MAX_ROWS) {
        throw createErrorWithMessage(
          Errors.BadRequest,
          `بیش از ${MAX_ROWS.toLocaleString("fa-IR")} ردیف مجاز نیست.`,
        );
      }
    }
    return parsed;
  }
}

export const adminSmsBroadcastService = new AdminSmsBroadcastService();
