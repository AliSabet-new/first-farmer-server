import { ApiResponse, catchAsync } from "@/core";

import { businessServiceInstance, BusinessService } from "@modules/business/business.service";
import type {
  BusinessPublicListQuerySchemaType,
  UpdateMyBusinessSchemaType,
} from "@modules/business/business.dto";

export class BusinessController {
  constructor(private readonly service: BusinessService) {}

  getMine = catchAsync(async (req, res) => {
    const data = await this.service.getMine(req.userId!);
    res.json(ApiResponse.success(data));
  });

  getMineById = catchAsync(async (req, res) => {
    const data = await this.service.getMineById(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  updateMineById = catchAsync<UpdateMyBusinessSchemaType>(async (req, res) => {
    const data = await this.service.updateMineById(req.userId!, Number(req.params.id), req.body);
    res.json(ApiResponse.success(data, "کسب‌وکار به‌روزرسانی شد"));
  });

  listPublic = catchAsync(async (req, res) => {
    const query = req.validatedQuery as BusinessPublicListQuerySchemaType;
    const result = await this.service.listPublicSuppliers(query);
    res.json(ApiResponse.success(result));
  });

  getPublicBySlug = catchAsync(async (req, res) => {
    const data = await this.service.getPublicBySlug(req.params.slug);
    res.json(ApiResponse.success(data));
  });
}

export const businessControllerInstance = new BusinessController(businessServiceInstance);
