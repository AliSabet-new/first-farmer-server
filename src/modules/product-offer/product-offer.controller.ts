import { ApiResponse, catchAsync } from "@/core";

import { productOfferServiceInstance, ProductOfferService } from "@modules/product-offer/product-offer.service";
import type {
  CreateProductOfferSchemaType,
  UpdateProductOfferSchemaType,
} from "@modules/product-offer/product-offer.dto";

export class ProductOfferController {
  constructor(private readonly service: ProductOfferService) {}

  listMine = catchAsync(async (req, res) => {
    const data = await this.service.listMine(req.userId!);
    res.json(ApiResponse.success(data));
  });

  create = catchAsync<CreateProductOfferSchemaType>(async (req, res) => {
    const data = await this.service.create(req.userId!, req.body);
    res.status(201).json(ApiResponse.success(data, "پیشنهاد محصول ثبت شد"));
  });

  update = catchAsync<UpdateProductOfferSchemaType>(async (req, res) => {
    const data = await this.service.update(req.userId!, Number(req.params.id), req.body);
    res.json(ApiResponse.success(data, "پیشنهاد محصول به‌روزرسانی شد"));
  });

  remove = catchAsync(async (req, res) => {
    const data = await this.service.remove(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data, "پیشنهاد محصول حذف شد"));
  });
}

export const productOfferControllerInstance = new ProductOfferController(productOfferServiceInstance);
