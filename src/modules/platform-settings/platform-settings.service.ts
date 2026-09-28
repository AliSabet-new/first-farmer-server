import { eq } from "drizzle-orm";

import { platformSettings } from "@/config";
import { Errors, createError } from "@/common";
import { DBService, dbServiceInstance } from "@/core";

import {
  PLATFORM_SETTING_DEFAULTS,
  PLATFORM_SETTING_LABELS,
  PLATFORM_SETTING_KEYS,
  type PlatformSettingKey,
  filterActiveLandingBanners,
  filterActiveLandingPopups,
  isPlatformSettingKey,
  parsePlatformSettingValue,
  PromotionFeesSettingsSchema,
  type PromotionFeesSettingsPartial,
} from "@modules/platform-settings/platform-settings.registry";
import { enrichPromotionFeesSettings, mergePromotionFeesSettings } from "@modules/platform-settings/promotion-fees.utils";

type SettingRow = {
  key: string;
  value: unknown;
  description: string | null;
  updatedAt: Date;
  updatedBy: number | null;
};

export class PlatformSettingsService {
  private cache = new Map<string, { value: unknown; expiresAt: number }>();
  private readonly cacheTtlMs = 30_000;

  constructor(private readonly db: DBService) {}

  async list() {
    const rows = await this.db.instance.select().from(platformSettings);
    const byKey = new Map(rows.map((row) => [row.key, row]));

    return PLATFORM_SETTING_KEYS.map((key) => {
      const row = byKey.get(key);
      return this.toListItem(key, row);
    });
  }

  async get<K extends PlatformSettingKey>(key: K) {
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return parsePlatformSettingValue(key, cached.value);
    }

    const row = await this.findRow(key);
    const parsed = parsePlatformSettingValue(key, row.value);
    this.cache.set(key, { value: parsed, expiresAt: Date.now() + this.cacheTtlMs });
    return parsed;
  }

  async getRecord(key: PlatformSettingKey) {
    const row = await this.findRow(key);
    return {
      key,
      label: PLATFORM_SETTING_LABELS[key],
      description: row.description,
      value: parsePlatformSettingValue(key, row.value),
      updatedAt: row.updatedAt,
      updatedBy: row.updatedBy,
    };
  }

  async getPublicRecord(key: PlatformSettingKey) {
    const record = await this.getRecord(key);

    if (key === "landing_banners") {
      const parsed = parsePlatformSettingValue("landing_banners", record.value);
      return {
        key: record.key,
        value: { items: filterActiveLandingBanners(parsed.items) },
      };
    }

    if (key === "landing_popups") {
      const parsed = parsePlatformSettingValue("landing_popups", record.value);
      return {
        key: record.key,
        value: { items: filterActiveLandingPopups(parsed.items) },
      };
    }

    if (key === "promotion_fees") {
      const parsed = parsePlatformSettingValue("promotion_fees", record.value);
      return {
        key: record.key,
        value: enrichPromotionFeesSettings(parsed),
      };
    }

    return { key: record.key, value: record.value };
  }

  async update<K extends PlatformSettingKey>(key: K, partial: Record<string, unknown>, updatedBy?: number) {
    if (!isPlatformSettingKey(key)) throw createError(Errors.NotFound);

    const row = await this.findRow(key);
    const current = parsePlatformSettingValue(key, row.value);
    const merged =
      key === "promotion_fees"
        ? PromotionFeesSettingsSchema.parse(
            mergePromotionFeesSettings(current, partial as PromotionFeesSettingsPartial),
          )
        : parsePlatformSettingValue(key, { ...current, ...partial });

    await this.db.instance
      .update(platformSettings)
      .set({
        value: merged,
        updatedBy: updatedBy ?? null,
      })
      .where(eq(platformSettings.key, key));

    this.cache.delete(key);

    return this.getRecord(key);
  }

  async replace<K extends PlatformSettingKey>(key: K, value: unknown, updatedBy?: number) {
    const parsed = parsePlatformSettingValue(key, value);

    await this.db.instance
      .update(platformSettings)
      .set({
        value: parsed,
        updatedBy: updatedBy ?? null,
      })
      .where(eq(platformSettings.key, key));

    this.cache.delete(key);
    return this.getRecord(key);
  }

  invalidateCache(key?: PlatformSettingKey) {
    if (key) this.cache.delete(key);
    else this.cache.clear();
  }

  private async findRow(key: PlatformSettingKey): Promise<SettingRow> {
    const [row] = await this.db.instance
      .select({
        key: platformSettings.key,
        value: platformSettings.value,
        description: platformSettings.description,
        updatedAt: platformSettings.updatedAt,
        updatedBy: platformSettings.updatedBy,
      })
      .from(platformSettings)
      .where(eq(platformSettings.key, key))
      .limit(1);

    if (row) return row;

    const defaults = PLATFORM_SETTING_DEFAULTS[key];
    const [inserted] = await this.db.instance
      .insert(platformSettings)
      .values({
        key,
        value: defaults,
        description: PLATFORM_SETTING_LABELS[key],
      })
      .$returningId();

    if (!inserted) throw createError(Errors.Internal);

    return {
      key,
      value: defaults,
      description: PLATFORM_SETTING_LABELS[key],
      updatedAt: new Date(),
      updatedBy: null,
    };
  }

  private toListItem(key: PlatformSettingKey, row?: (typeof platformSettings.$inferSelect)) {
    const value = row?.value ?? PLATFORM_SETTING_DEFAULTS[key];
    return {
      key,
      label: PLATFORM_SETTING_LABELS[key],
      description: row?.description ?? PLATFORM_SETTING_LABELS[key],
      value: parsePlatformSettingValue(key, value),
      updatedAt: row?.updatedAt ?? null,
      updatedBy: row?.updatedBy ?? null,
    };
  }
}

export const platformSettingsServiceInstance = new PlatformSettingsService(dbServiceInstance);
