import { Router } from "express";

import { validate } from "@/core";

import { platformSettingsControllerInstance } from "@modules/platform-settings/platform-settings.controller";
import { PlatformSettingKeyParamSchema } from "@modules/platform-settings/platform-settings.dto";

const router = Router();

router.get("/", platformSettingsControllerInstance.listPublicKeys);
router.get(
  "/:key",
  validate({ params: PlatformSettingKeyParamSchema }),
  platformSettingsControllerInstance.getPublic,
);

export { router as platformSettingsRoutes };
