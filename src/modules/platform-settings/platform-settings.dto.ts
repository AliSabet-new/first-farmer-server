import { z } from "zod";

import { PLATFORM_SETTING_KEYS } from "@modules/platform-settings/platform-settings.registry";

export const PlatformSettingKeyParamSchema = z.object({
  key: z.enum(PLATFORM_SETTING_KEYS),
});
