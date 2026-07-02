import { AppError } from "@/core";
import { catchAsync } from "@/core/utils/catch-async";
import { ErrorDefinitions } from "@/common";
import {
  PLATFORM_SETTING_SCHEMAS,
  isPlatformSettingKey,
} from "@modules/platform-settings/platform-settings.registry";

export const validateAdminPlatformSettingUpdate = catchAsync(async (req, res, next) => {
  const key = req.params.key;

  if (!isPlatformSettingKey(key)) {
    throw new AppError(...ErrorDefinitions.Resource.NotFound);
  }

  const schema = PLATFORM_SETTING_SCHEMAS[key].partial();
  const result = schema.safeParse(req.body);

  if (!result.success) {
    throw new AppError(
      "داده‌های ارسال‌شده معتبر نیست.",
      ErrorDefinitions.Validation.Invalid[1],
      result.error.flatten().fieldErrors,
    );
  }

  req.body = result.data;
  next();
});
