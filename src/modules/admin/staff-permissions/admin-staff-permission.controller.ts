import { createError, Errors } from "@/common";
import { ApiResponse, catchAsync } from "@/core";

import { adminStaffPermissionService } from "@modules/admin/staff-permissions/admin-staff-permission.service";

export class AdminStaffPermissionController {
  catalog = catchAsync(async (req, res) => {
    if (req.role !== "SUPER_ADMIN") {
      throw createError(Errors.Forbidden);
    }
    const data = await adminStaffPermissionService.getCatalog();
    res.json(ApiResponse.success(data));
  });
}

export const adminStaffPermissionController = new AdminStaffPermissionController();
