import { ApiResponse, catchAsync } from "@/core";

import { AdminUtils } from "@modules/admin/admin.utils";
import { adminBusinessService, AdminBusinessService } from "@modules/admin/businesses/admin-business.service";
import type {
  AdminBusinessEquipmentBodyType,
  AdminBusinessListQueryType,
  AdminBusinessStatusBodyType,
} from "@modules/admin/businesses/admin-business.dto";

export class AdminBusinessController {
  constructor(private readonly service: AdminBusinessService) {}

  find = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminBusinessListQueryType;
    const result = await this.service.find(query);
    res.json(ApiResponse.success(result));
  });

  findOne = catchAsync(async (req, res) => {
    const data = await this.service.findOne(AdminUtils.parseId(req));
    res.json(ApiResponse.success(data));
  });

  updateStatus = catchAsync<AdminBusinessStatusBodyType>(async (req, res) => {
    const data = await this.service.updateStatus(AdminUtils.parseId(req), req.body);
    res.json(ApiResponse.success(data, "وضعیت کسب‌وکار به‌روزرسانی شد"));
  });

  updateEquipment = catchAsync<AdminBusinessEquipmentBodyType>(async (req, res) => {
    const data = await this.service.updateEquipment(
      Number(req.params.id),
      Number(req.params.equipmentId),
      req.body,
    );
    res.json(ApiResponse.success(data, "وضعیت ماشین به‌روزرسانی شد"));
  });

  deleteEquipment = catchAsync(async (req, res) => {
    const data = await this.service.deleteEquipment(
      Number(req.params.id),
      Number(req.params.equipmentId),
    );
    res.json(ApiResponse.success(data, "ماشین حذف شد"));
  });

  listEquipment = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminBusinessListQueryType;
    const result = await this.service.listEquipment(query);
    res.json(ApiResponse.success(result));
  });

  updateEquipmentById = catchAsync<AdminBusinessEquipmentBodyType>(async (req, res) => {
    const data = await this.service.updateEquipmentById(AdminUtils.parseId(req), req.body);
    res.json(ApiResponse.success(data, "وضعیت ماشین به‌روزرسانی شد"));
  });

  deleteEquipmentById = catchAsync(async (req, res) => {
    const data = await this.service.deleteEquipmentById(AdminUtils.parseId(req));
    res.json(ApiResponse.success(data, "ماشین حذف شد"));
  });
}

export const adminBusinessController = new AdminBusinessController(adminBusinessService);
