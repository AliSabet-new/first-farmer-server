import {
  PlatformSettingsService,
  platformSettingsServiceInstance,
} from "@modules/platform-settings/platform-settings.service";
import {
  PromotionFeesSettingsSchema,
  parsePlatformSettingValue,
  type PromotionFeesSettingsPartial,
} from "@modules/platform-settings/platform-settings.registry";
import {
  enrichPromotionFeesSettings,
  mergePromotionFeesSettings,
} from "@modules/platform-settings/promotion-fees.utils";

export class AdminPromotionFeesService {
  constructor(private readonly settings: PlatformSettingsService) {}

  async get() {
    const record = await this.settings.getRecord("promotion_fees");
    const value = parsePlatformSettingValue("promotion_fees", record.value);

    return {
      ...record,
      value: enrichPromotionFeesSettings(value),
    };
  }

  async update(adminUserId: number, partial: PromotionFeesSettingsPartial) {
    const record = await this.settings.getRecord("promotion_fees");
    const current = parsePlatformSettingValue("promotion_fees", record.value);
    const next = PromotionFeesSettingsSchema.parse(mergePromotionFeesSettings(current, partial));

    const saved = await this.settings.replace("promotion_fees", next, adminUserId);

    return {
      ...saved,
      value: enrichPromotionFeesSettings(parsePlatformSettingValue("promotion_fees", saved.value)),
    };
  }
}

export const adminPromotionFeesService = new AdminPromotionFeesService(platformSettingsServiceInstance);
