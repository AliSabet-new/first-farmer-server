import fs from "fs/promises";
import path from "path";

import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import * as XLSX from "xlsx";

import { createErrorWithMessage, Errors, normalizeIranPhone, toLatinDigits } from "@/common";
import { smsBroadcastLogs, users } from "@/config";
import { DBService, dbServiceInstance } from "@/core";
import { smsServiceInstance } from "@modules/sms/sms.listener";

export type SmsBroadcastKind = "classified" | "owner-product" | "inputs-equipment" | "product-supplier";

export type SmsBroadcastKindCounts = Record<SmsBroadcastKind, number>;

export type SmsBroadcastPreviewRow = {
  row: number;
  phone: string;
  title: string;
  existingUser: boolean;
  userId: number | null;
  userName: string | null;
  sentCount: number;
  totalSentCount: number;
  failedCount: number;
  byKind: SmsBroadcastKindCounts;
  keptByKind: SmsBroadcastKindCounts;
  lastTitle: string;
  lastKind: SmsBroadcastKind | null;
  lastSentAt: string;
};

export type SmsBroadcastPreview = {
  kind: SmsBroadcastKind;
  total: number;
  existingUsers: number;
  newUsers: number;
  alreadyMessaged: number;
  rows: SmsBroadcastPreviewRow[];
};

export type SmsBroadcastSendInput = {
  row?: number;
  phone: string;
  title: string;
};

export type SmsBroadcastRowResult = {
  row: number;
  phone: string;
  title: string;
  sentTitle: string;
  ok: boolean;
  error?: string;
  existingUser: boolean;
  userId: number | null;
  userName: string | null;
};

export type SmsBroadcastResult = {
  kind: SmsBroadcastKind;
  total: number;
  sent: number;
  failed: number;
  existingUsers: number;
  newUsers: number;
  rows: SmsBroadcastRowResult[];
};

export type SmsBroadcastContact = {
  phone: string;
  existingUser: boolean;
  userId: number | null;
  userName: string | null;
  sentCount: number;
  failedCount: number;
  byKind: SmsBroadcastKindCounts;
  failedByKind: SmsBroadcastKindCounts;
  keptByKind: SmsBroadcastKindCounts;
  lastTitle: string;
  lastKind: SmsBroadcastKind;
  lastSentAt: string;
};

export type SmsBroadcastContacts = {
  summary: {
    uniquePhones: number;
    existingUsers: number;
    newUsers: number;
    sentCount: number;
    byKind: SmsBroadcastKindCounts;
  };
  contacts: SmsBroadcastContact[];
};

const MAX_ROWS = 1000;
const KINDS: SmsBroadcastKind[] = ["classified", "owner-product", "inputs-equipment", "product-supplier"];

const resolveStoredPath = (stored: string) => {
  const normalized = stored.replace(/\\/g, "/");
  if (path.isAbsolute(normalized)) return normalized;
  return path.join(process.cwd(), normalized.replace(/^\//, ""));
};

const PHONE_HEADERS = new Set(["شماره", "شماره موبایل", "موبایل", "تلفن", "phone", "mobile", "number"]);
const TITLE_HEADERS = new Set(["عنوان", "title"]);

const cellText = (value: unknown) => toLatinDigits(String(value ?? "")).trim();

const headerKey = (value: unknown) => cellText(value).toLowerCase();

const emptyCounts = (): SmsBroadcastKindCounts => ({
  classified: 0,
  "owner-product": 0,
  "inputs-equipment": 0,
  "product-supplier": 0,
});

const clip = (value: string, max: number) => (value.length <= max ? value : value.slice(0, max));

const displayName = (firstName: string | null, lastName: string | null) => {
  const name = [firstName, lastName].filter(Boolean).join(" ").trim();
  return name || null;
};

const chunk = <T>(items: T[], size: number) => {
  const parts: T[][] = [];
  for (let index = 0; index < items.length; index += size) parts.push(items.slice(index, index + size));
  return parts;
};

type KnownUser = { id: number; phone: string; firstName: string | null; lastName: string | null };

export class AdminSmsBroadcastService {
  constructor(private readonly db: DBService) {}

  async previewFromFile(kind: SmsBroadcastKind, filePath: string): Promise<SmsBroadcastPreview> {
    const storedPath = resolveStoredPath(filePath);
    try {
      const buffer = await fs.readFile(storedPath);
      const rows = this.parseRows(buffer);
      if (rows.length === 0) {
        throw createErrorWithMessage(Errors.BadRequest, "فایل ردیف قابل ارسال ندارد. ستون‌ها باید شماره و عنوان باشند.");
      }

      const known = await this.lookupUsers(rows.map((row) => row.phone));
      const history = await this.historyForPhones(rows.map((row) => row.phone));
      const previewRows = rows.map((row) => {
        const user = known.get(row.phone);
        const past = history.get(row.phone);
        return {
          row: row.row,
          phone: row.phone,
          title: row.title,
          existingUser: Boolean(user),
          userId: user?.id ?? null,
          userName: user ? displayName(user.firstName, user.lastName) : null,
          sentCount: past?.byKind[kind] ?? 0,
          totalSentCount: past?.sentCount ?? 0,
          failedCount: past?.failedByKind[kind] ?? 0,
          byKind: past?.byKind ?? emptyCounts(),
          keptByKind: past?.keptByKind ?? emptyCounts(),
          lastTitle: past?.lastTitle ?? "",
          lastKind: past?.lastKind ?? null,
          lastSentAt: past?.lastSentAt ?? "",
        };
      });

      const uniquePhones = [...new Set(previewRows.map((row) => row.phone))];
      const existingUsers = uniquePhones.filter((phone) => known.has(phone)).length;
      return {
        kind,
        total: previewRows.length,
        existingUsers,
        newUsers: uniquePhones.length - existingUsers,
        alreadyMessaged: uniquePhones.filter((phone) => (history.get(phone)?.byKind[kind] ?? 0) > 0).length,
        rows: previewRows,
      };
    } finally {
      await fs.unlink(storedPath).catch(() => undefined);
    }
  }

  async sendSelected(kind: SmsBroadcastKind, input: SmsBroadcastSendInput[]): Promise<SmsBroadcastResult> {
    if (input.length === 0) {
      throw createErrorWithMessage(Errors.BadRequest, "ردیفی برای ارسال انتخاب نشده.");
    }
    if (input.length > MAX_ROWS) {
      throw createErrorWithMessage(Errors.BadRequest, `بیش از ${MAX_ROWS.toLocaleString("fa-IR")} ردیف مجاز نیست.`);
    }

    const rows = input.map((item, index) => {
      const phone = normalizeIranPhone(String(item.phone ?? ""));
      const title = String(item.title ?? "").trim();
      if (!/^09\d{9}$/.test(phone)) {
        throw createErrorWithMessage(Errors.BadRequest, `ردیف ${(index + 1).toLocaleString("fa-IR")} شماره معتبر ندارد.`);
      }
      if (!title) {
        throw createErrorWithMessage(Errors.BadRequest, `ردیف ${(index + 1).toLocaleString("fa-IR")} عنوان ندارد.`);
      }
      return { row: Number(item.row) || index + 1, phone, title };
    });

    const known = await this.lookupUsers(rows.map((row) => row.phone));
    const results: SmsBroadcastRowResult[] = [];
    for (let index = 0; index < rows.length; index += 1) {
      const row = rows[index]!;
      const sent = await smsServiceInstance.sendBulkTitle(kind, row.phone, row.title);
      if (!sent.ok && sent.error?.includes("FARAZ_SMS_BULK_")) {
        throw createErrorWithMessage(Errors.BadRequest, sent.error);
      }
      const user = known.get(row.phone);
      results.push({
        row: row.row,
        phone: row.phone,
        title: row.title,
        sentTitle: sent.sentTitle,
        ok: sent.ok,
        error: sent.error,
        existingUser: Boolean(user),
        userId: user?.id ?? null,
        userName: user ? displayName(user.firstName, user.lastName) : null,
      });
      // Small gap so Faraz/ippanel does not throttle mid-batch (looks like random network failures).
      if (index < rows.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 120));
      }
    }

    await this.record(kind, results, false);

    const sentCount = results.filter((row) => row.ok).length;
    const uniquePhones = [...new Set(results.map((row) => row.phone))];
    const existingUsers = uniquePhones.filter((phone) => known.has(phone)).length;
    return {
      kind,
      total: results.length,
      sent: sentCount,
      failed: results.length - sentCount,
      existingUsers,
      newUsers: uniquePhones.length - existingUsers,
      rows: results,
    };
  }

  async keepNonUsers(kind: SmsBroadcastKind, input: SmsBroadcastSendInput[]) {
    if (input.length === 0) {
      throw createErrorWithMessage(Errors.BadRequest, "شماره‌ای برای ذخیره در بانک نیست.");
    }
    if (input.length > MAX_ROWS) {
      throw createErrorWithMessage(Errors.BadRequest, `بیش از ${MAX_ROWS.toLocaleString("fa-IR")} ردیف مجاز نیست.`);
    }

    const rows = input.map((item, index) => {
      const phone = normalizeIranPhone(String(item.phone ?? ""));
      const title = String(item.title ?? "").trim();
      if (!/^09\d{9}$/.test(phone)) {
        throw createErrorWithMessage(Errors.BadRequest, `ردیف ${(index + 1).toLocaleString("fa-IR")} شماره معتبر ندارد.`);
      }
      if (!title) {
        throw createErrorWithMessage(Errors.BadRequest, `ردیف ${(index + 1).toLocaleString("fa-IR")} عنوان ندارد.`);
      }
      return { phone, title };
    });

    const known = await this.lookupUsers(rows.map((row) => row.phone));
    const outsiders = new Map<string, string>();
    let skippedUsers = 0;
    for (const row of rows) {
      if (known.has(row.phone)) {
        skippedUsers += 1;
        continue;
      }
      if (!outsiders.has(row.phone)) outsiders.set(row.phone, row.title);
    }
    if (outsiders.size === 0) {
      return { kept: 0, alreadyKept: 0, skippedUsers };
    }

    const phones = [...outsiders.keys()];
    const already = new Set<string>();
    for (const part of chunk(phones, 500)) {
      const found = await this.db.instance
        .select({ phone: smsBroadcastLogs.phone })
        .from(smsBroadcastLogs)
        .where(and(eq(smsBroadcastLogs.kind, kind), eq(smsBroadcastLogs.kept, true), inArray(smsBroadcastLogs.phone, part)));
      for (const row of found) already.add(row.phone);
    }

    const values = phones
      .filter((phone) => !already.has(phone))
      .map((phone) => ({
        phone,
        kind,
        title: clip(outsiders.get(phone) ?? "", 255),
        sentTitle: "",
        ok: false,
        kept: true,
        error: null,
        userId: null,
      }));
    for (const part of chunk(values, 200)) {
      if (part.length === 0) continue;
      await this.db.instance.insert(smsBroadcastLogs).values(part);
    }

    return { kept: values.length, alreadyKept: already.size, skippedUsers };
  }

  async listContacts(): Promise<SmsBroadcastContacts> {
    const grouped = await this.db.instance
      .select({
        phone: smsBroadcastLogs.phone,
        kind: smsBroadcastLogs.kind,
        ok: smsBroadcastLogs.ok,
        kept: smsBroadcastLogs.kept,
        sends: sql<number>`count(*)`,
      })
      .from(smsBroadcastLogs)
      .groupBy(smsBroadcastLogs.phone, smsBroadcastLogs.kind, smsBroadcastLogs.ok, smsBroadcastLogs.kept);

    if (grouped.length === 0) {
      return { summary: this.summarize([]), contacts: [] };
    }

    const latestIds = await this.db.instance
      .select({
        id: sql<number>`max(${smsBroadcastLogs.id})`,
      })
      .from(smsBroadcastLogs)
      .groupBy(smsBroadcastLogs.phone);

    const ids = latestIds.map((row) => Number(row.id)).filter((id) => Number.isFinite(id) && id > 0);
    const latestRows = await this.selectByIds(ids);
    const latestByPhone = new Map(latestRows.map((row) => [row.phone, row]));
    const known = await this.lookupUsers(grouped.map((row) => row.phone));

    const byPhone = new Map<
      string,
      {
        sentCount: number;
        failedCount: number;
        byKind: SmsBroadcastKindCounts;
        failedByKind: SmsBroadcastKindCounts;
        keptByKind: SmsBroadcastKindCounts;
      }
    >();

    for (const row of grouped) {
      const kind = row.kind as SmsBroadcastKind;
      if (!KINDS.includes(kind)) continue;
      const sends = Number(row.sends) || 0;
      const current = byPhone.get(row.phone) ?? {
        sentCount: 0,
        failedCount: 0,
        byKind: emptyCounts(),
        failedByKind: emptyCounts(),
        keptByKind: emptyCounts(),
      };
      if (row.kept) {
        current.keptByKind[kind] += sends;
      } else if (row.ok) {
        current.sentCount += sends;
        current.byKind[kind] += sends;
      } else {
        current.failedCount += sends;
        current.failedByKind[kind] += sends;
      }
      byPhone.set(row.phone, current);
    }

    const contacts: SmsBroadcastContact[] = [...byPhone.entries()].map(([phone, counts]) => {
      const user = known.get(phone);
      const latest = latestByPhone.get(phone);
      return {
        phone,
        existingUser: Boolean(user),
        userId: user?.id ?? null,
        userName: user ? displayName(user.firstName, user.lastName) : null,
        sentCount: counts.sentCount,
        failedCount: counts.failedCount,
        byKind: counts.byKind,
        failedByKind: counts.failedByKind,
        keptByKind: counts.keptByKind,
        lastTitle: latest?.title ?? "",
        lastKind: (latest?.kind ?? "classified") as SmsBroadcastKind,
        lastSentAt: latest?.createdAt ? new Date(latest.createdAt).toISOString() : "",
      };
    });

    contacts.sort((a, b) => (a.lastSentAt < b.lastSentAt ? 1 : -1));
    return { summary: this.summarize(contacts), contacts };
  }

  private summarize(contacts: SmsBroadcastContact[]): SmsBroadcastContacts["summary"] {
    const byKind = emptyCounts();
    let sentCount = 0;
    let existingUsers = 0;
    for (const contact of contacts) {
      sentCount += contact.sentCount;
      if (contact.existingUser) existingUsers += 1;
      for (const kind of KINDS) byKind[kind] += contact.byKind[kind];
    }
    return {
      uniquePhones: contacts.length,
      existingUsers,
      newUsers: contacts.length - existingUsers,
      sentCount,
      byKind,
    };
  }

  private async record(kind: SmsBroadcastKind, rows: SmsBroadcastRowResult[], kept: boolean) {
    const values = rows.map((row) => ({
      phone: row.phone,
      kind,
      title: clip(row.title, 255),
      sentTitle: clip(row.sentTitle, 32),
      ok: row.ok,
      kept,
      error: row.error ? clip(row.error, 500) : null,
      userId: row.userId,
    }));
    for (const part of chunk(values, 200)) {
      await this.db.instance.insert(smsBroadcastLogs).values(part);
    }
  }

  private async historyForPhones(phones: string[]) {
    const unique = [...new Set(phones)];
    const grouped: Array<{ phone: string; kind: SmsBroadcastKind; ok: boolean; kept: boolean; sends: number }> = [];
    const latestIds: number[] = [];

    for (const part of chunk(unique, 500)) {
      if (part.length === 0) continue;
      const counts = await this.db.instance
        .select({
          phone: smsBroadcastLogs.phone,
          kind: smsBroadcastLogs.kind,
          ok: smsBroadcastLogs.ok,
          kept: smsBroadcastLogs.kept,
          sends: sql<number>`count(*)`,
        })
        .from(smsBroadcastLogs)
        .where(inArray(smsBroadcastLogs.phone, part))
        .groupBy(smsBroadcastLogs.phone, smsBroadcastLogs.kind, smsBroadcastLogs.ok, smsBroadcastLogs.kept);
      grouped.push(
        ...counts.map((row) => ({
          phone: row.phone,
          kind: row.kind,
          ok: Boolean(row.ok),
          kept: Boolean(row.kept),
          sends: Number(row.sends) || 0,
        })),
      );

      const latest = await this.db.instance
        .select({ id: sql<number>`max(${smsBroadcastLogs.id})` })
        .from(smsBroadcastLogs)
        .where(inArray(smsBroadcastLogs.phone, part))
        .groupBy(smsBroadcastLogs.phone);
      latestIds.push(...latest.map((row) => Number(row.id)).filter((id) => Number.isFinite(id) && id > 0));
    }

    const latestByPhone = new Map((await this.selectByIds(latestIds)).map((row) => [row.phone, row]));
    const byPhone = new Map<
      string,
      {
        sentCount: number;
        failedCount: number;
        byKind: SmsBroadcastKindCounts;
        failedByKind: SmsBroadcastKindCounts;
        keptByKind: SmsBroadcastKindCounts;
        lastTitle: string;
        lastKind: SmsBroadcastKind | null;
        lastSentAt: string;
      }
    >();

    for (const row of grouped) {
      if (!KINDS.includes(row.kind)) continue;
      const current = byPhone.get(row.phone) ?? {
        sentCount: 0,
        failedCount: 0,
        byKind: emptyCounts(),
        failedByKind: emptyCounts(),
        keptByKind: emptyCounts(),
        lastTitle: "",
        lastKind: null,
        lastSentAt: "",
      };
      if (row.kept) {
        current.keptByKind[row.kind] += row.sends;
      } else if (row.ok) {
        current.sentCount += row.sends;
        current.byKind[row.kind] += row.sends;
      } else {
        current.failedCount += row.sends;
        current.failedByKind[row.kind] += row.sends;
      }
      byPhone.set(row.phone, current);
    }

    for (const [phone, latest] of latestByPhone) {
      const current = byPhone.get(phone) ?? {
        sentCount: 0,
        failedCount: 0,
        byKind: emptyCounts(),
        failedByKind: emptyCounts(),
        keptByKind: emptyCounts(),
        lastTitle: "",
        lastKind: null,
        lastSentAt: "",
      };
      current.lastTitle = latest.title;
      current.lastKind = latest.kind;
      current.lastSentAt = latest.createdAt ? new Date(latest.createdAt).toISOString() : "";
      byPhone.set(phone, current);
    }

    return byPhone;
  }

  private async lookupUsers(phones: string[]) {
    const unique = [...new Set(phones)];
    const found = new Map<string, KnownUser>();
    for (const part of chunk(unique, 500)) {
      if (part.length === 0) continue;
      const rows = await this.db.instance
        .select({
          id: users.id,
          phone: users.phone,
          firstName: users.firstName,
          lastName: users.lastName,
        })
        .from(users)
        .where(and(inArray(users.phone, part), isNull(users.deletedAt)));
      for (const row of rows) found.set(row.phone, row);
    }
    return found;
  }

  private async selectByIds(ids: number[]) {
    const rows: Array<{
      id: number;
      phone: string;
      title: string;
      kind: SmsBroadcastKind;
      createdAt: Date;
    }> = [];
    for (const part of chunk(ids, 500)) {
      if (part.length === 0) continue;
      const found = await this.db.instance
        .select({
          id: smsBroadcastLogs.id,
          phone: smsBroadcastLogs.phone,
          title: smsBroadcastLogs.title,
          kind: smsBroadcastLogs.kind,
          createdAt: smsBroadcastLogs.createdAt,
        })
        .from(smsBroadcastLogs)
        .where(inArray(smsBroadcastLogs.id, part));
      rows.push(...found);
    }
    return rows;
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

export const adminSmsBroadcastService = new AdminSmsBroadcastService(dbServiceInstance);
