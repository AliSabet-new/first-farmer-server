import crypto from "crypto";

import { AppError } from "@/core";
import {
  SearchSuggestionItemSchema,
  SearchSuggestionsSettingsSchema,
  parsePlatformSettingValue,
  type SearchSuggestionItem,
} from "@modules/platform-settings/platform-settings.registry";
import {
  PlatformSettingsService,
  platformSettingsServiceInstance,
} from "@modules/platform-settings/platform-settings.service";
import { searchAnalyticsServiceInstance } from "@modules/search/search-analytics.service";
import { normalizeSearchTerm, normalizeSearchTermKey } from "@modules/search/search-suggestions.utils";

import type {
  AdminSearchSuggestionBodyType,
  AdminSearchSuggestionUpdateBodyType,
} from "@modules/admin/platform-settings/admin-platform-settings.dto";

function newSuggestionId() {
  return crypto.randomBytes(8).toString("hex");
}

export class AdminSearchSuggestionService {
  constructor(private readonly settings: PlatformSettingsService) {}

  async list() {
    const record = await this.settings.getRecord("search_suggestions");
    const parsed = parsePlatformSettingValue("search_suggestions", record.value);
    const trending = await searchAnalyticsServiceInstance.listTrendingTerms(parsed.trendingDays, 6);

    return {
      ...record,
      value: {
        ...parsed,
        items: [...parsed.items].sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id)),
      },
      trending,
    };
  }

  async create(adminUserId: number, data: AdminSearchSuggestionBodyType) {
    const term = data.term ? normalizeSearchTerm(data.term) : "";
    if (!term) throw new AppError("عبارت جستجو الزامی است.", 400);

    const record = await this.settings.getRecord("search_suggestions");
    const current = parsePlatformSettingValue("search_suggestions", record.value);

    const duplicate = current.items.some((item) => normalizeSearchTermKey(item.term) === normalizeSearchTermKey(term));
    if (duplicate) throw new AppError("این عبارت قبلاً ثبت شده است.", 409);

    const item = SearchSuggestionItemSchema.parse({
      id: newSuggestionId(),
      term,
      sortOrder: data.sortOrder ?? current.items.length,
      isActive: data.isActive ?? true,
    });

    const next = SearchSuggestionsSettingsSchema.parse({ ...current, items: [...current.items, item] });
    return this.settings.replace("search_suggestions", next, adminUserId);
  }

  async update(adminUserId: number, itemId: string, data: AdminSearchSuggestionUpdateBodyType) {
    const record = await this.settings.getRecord("search_suggestions");
    const current = parsePlatformSettingValue("search_suggestions", record.value);
    const index = current.items.findIndex((item) => item.id === itemId);

    if (index < 0) throw new AppError("پیشنهاد جستجو یافت نشد.", 404);

    const existing = current.items[index]!;
    const term = data.term !== undefined ? normalizeSearchTerm(data.term) : existing.term;
    if (!term) throw new AppError("عبارت جستجو الزامی است.", 400);

    const duplicate = current.items.some(
      (item, itemIndex) =>
        itemIndex !== index && normalizeSearchTermKey(item.term) === normalizeSearchTermKey(term),
    );
    if (duplicate) throw new AppError("این عبارت قبلاً ثبت شده است.", 409);

    const updated: SearchSuggestionItem = SearchSuggestionItemSchema.parse({
      ...existing,
      term,
      sortOrder: data.sortOrder !== undefined ? data.sortOrder : existing.sortOrder,
      isActive: data.isActive !== undefined ? data.isActive : existing.isActive,
    });

    const items = [...current.items];
    items[index] = updated;

    const next = SearchSuggestionsSettingsSchema.parse({ ...current, items });
    return this.settings.replace("search_suggestions", next, adminUserId);
  }

  async remove(adminUserId: number, itemId: string) {
    const record = await this.settings.getRecord("search_suggestions");
    const current = parsePlatformSettingValue("search_suggestions", record.value);
    const items = current.items.filter((item) => item.id !== itemId);

    if (items.length === current.items.length) throw new AppError("پیشنهاد جستجو یافت نشد.", 404);

    const next = SearchSuggestionsSettingsSchema.parse({ ...current, items });
    await this.settings.replace("search_suggestions", next, adminUserId);
    return { itemId, deleted: true };
  }

  async blockTrendingTerm(adminUserId: number, term: string) {
    const normalized = normalizeSearchTerm(term);
    if (!normalized) throw new AppError("عبارت جستجو الزامی است.", 400);

    const record = await this.settings.getRecord("search_suggestions");
    const current = parsePlatformSettingValue("search_suggestions", record.value);
    const key = normalizeSearchTermKey(normalized);

    if (current.blockedTerms.some((blocked) => normalizeSearchTermKey(blocked) === key)) {
      return this.settings.replace("search_suggestions", current, adminUserId);
    }

    const next = SearchSuggestionsSettingsSchema.parse({
      ...current,
      blockedTerms: [...current.blockedTerms, normalized],
    });

    return this.settings.replace("search_suggestions", next, adminUserId);
  }

  async purgeTrendingTerm(term: string) {
    const result = await searchAnalyticsServiceInstance.purgeTerm(term);
    if (!result.term) throw new AppError("عبارت جستجو الزامی است.", 400);
    return result;
  }

  async updateSettings(adminUserId: number, data: Partial<ReturnType<typeof parsePlatformSettingValue<"search_suggestions">>>) {
    const record = await this.settings.getRecord("search_suggestions");
    const current = parsePlatformSettingValue("search_suggestions", record.value);
    const next = SearchSuggestionsSettingsSchema.parse({ ...current, ...data });
    return this.settings.replace("search_suggestions", next, adminUserId);
  }
}

export const adminSearchSuggestionService = new AdminSearchSuggestionService(platformSettingsServiceInstance);
