import { Router } from "express";

import { adminStaffPermissionController } from "@modules/admin/staff-permissions/admin-staff-permission.controller";

const router = Router();

router.get("/", adminStaffPermissionController.catalog);

export { router as adminStaffPermissionRoutes };
