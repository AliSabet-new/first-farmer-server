import { ApiResponse, catchAsync } from "@/core";

import { blockedPhoneService } from "@modules/blocked-phone/blocked-phone.service";
import type {
  AdminBlockedPhoneBodyType,
  AdminBlockedPhoneListQueryType,
} from "@modules/admin/blocked-phones/admin-blocked-phone.dto";

export class AdminBlockedPhoneController {
  list = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminBlockedPhoneListQueryType;
    res.json(ApiResponse.success(await blockedPhoneService.list(query.search)));
  });

  create = catchAsync(async (req, res) => {
    const body = req.body as AdminBlockedPhoneBodyType;
    const row = await blockedPhoneService.create(body.phone, body.note);
    res.status(201).json(ApiResponse.success(row, "شماره به فهرست ممنوع اضافه شد."));
  });

  update = catchAsync(async (req, res) => {
    const body = req.body as AdminBlockedPhoneBodyType;
    const row = await blockedPhoneService.update(Number(req.params.id), body.phone, body.note);
    res.json(ApiResponse.success(row, "شماره ممنوع به‌روز شد."));
  });

  remove = catchAsync(async (req, res) => {
    await blockedPhoneService.remove(Number(req.params.id));
    res.json(ApiResponse.success(null, "شماره از فهرست ممنوع حذف شد."));
  });
}

export const adminBlockedPhoneController = new AdminBlockedPhoneController();
