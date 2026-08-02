import { FileHelpers, fileHelpers } from "@/common";
import { ApiResponse, catchAsync } from "@/core";

import type { ListingVisibilitySchemaType } from "@modules/listing/listing-feed.dto";
import type {
  CreateSupplierProductSchemaType,
  ListMineSupplierProductsQuerySchemaType,
  ListSupplierProductsQuerySchemaType,
  MatchOwnerProductsQuerySchemaType,
  UpdateSupplierProductSchemaType,
} from "@modules/supplier-product/supplier-product.dto";
import {
  supplierProductServiceInstance,
  SupplierProductService,
} from "@modules/supplier-product/supplier-product.service";

export class SupplierProductController {
  constructor(
    private readonly service: SupplierProductService,
    private readonly files: FileHelpers,
  ) {}

  listMine = catchAsync<unknown, unknown, ListMineSupplierProductsQuerySchemaType>(async (req, res) => {
    const data = await this.service.listMine(req.userId!, req.query);
    res.json(ApiResponse.success(data));
  });

  listPublic = catchAsync<unknown, unknown, ListSupplierProductsQuerySchemaType>(async (req, res) => {
    const data = await this.service.listPublic(req.query);
    res.json(ApiResponse.success(data));
  });

  getOne = catchAsync(async (req, res) => {
    const data = await this.service.getById(Number(req.params.id), { publicOnly: true });
    res.json(ApiResponse.success(data));
  });

  getMineOne = catchAsync(async (req, res) => {
    const businessId = req.query.businessId ? Number(req.query.businessId) : undefined;
    const data = await this.service.getMineOne(req.userId!, Number(req.params.id), businessId);
    res.json(ApiResponse.success(data));
  });

  create = catchAsync<CreateSupplierProductSchemaType>(async (req, res) => {
    const mediaPaths = this.files.getFilesByField(req, "media").map((file) => file.path);
    const data = await this.service.create(req.userId!, req.body, mediaPaths);
    res.status(201).json(ApiResponse.success(data, "محصول ویترین تامین‌کننده ثبت شد"));
  });

  update = catchAsync<UpdateSupplierProductSchemaType>(async (req, res) => {
    const mediaPaths = this.files.getFilesByField(req, "media").map((file) => file.path);
    const data = await this.service.update(req.userId!, Number(req.params.id), req.body, mediaPaths);
    res.json(ApiResponse.success(data, "محصول ویترین به‌روزرسانی شد"));
  });

  setVisibility = catchAsync<ListingVisibilitySchemaType>(async (req, res) => {
    const businessId = req.query.businessId ? Number(req.query.businessId) : undefined;
    const data = await this.service.setVisibility(
      req.userId!,
      Number(req.params.id),
      req.body.status,
      businessId,
    );
    res.json(
      ApiResponse.success(
        data,
        req.body.status === "ACTIVE" ? "محصول ویترین فعال شد" : "محصول ویترین غیرفعال شد",
      ),
    );
  });

  remove = catchAsync(async (req, res) => {
    const businessId = req.query.businessId ? Number(req.query.businessId) : undefined;
    const data = await this.service.remove(req.userId!, Number(req.params.id), businessId);
    res.json(ApiResponse.success(data, "محصول ویترین حذف شد"));
  });

  addMedia = catchAsync(async (req, res) => {
    const mediaPaths = this.files.getFilesByField(req, "media").map((file) => file.path);
    const businessId = req.body?.businessId ? Number(req.body.businessId) : undefined;
    const data = await this.service.addMedia(req.userId!, Number(req.params.id), mediaPaths, businessId);
    res.json(ApiResponse.success(data, "تصاویر اضافه شد"));
  });

  removeMedia = catchAsync(async (req, res) => {
    const businessId = req.query.businessId ? Number(req.query.businessId) : undefined;
    const data = await this.service.removeMedia(
      req.userId!,
      Number(req.params.id),
      Number(req.params.mediaId),
      businessId,
    );
    res.json(ApiResponse.success(data, "تصویر حذف شد"));
  });

  listMatchingOwnerProducts = catchAsync<
    unknown,
    unknown,
    MatchOwnerProductsQuerySchemaType
  >(async (req, res) => {
    const data = await this.service.listMatchingOwnerProducts(req.userId!, req.query);
    res.json(ApiResponse.success(data));
  });
}

export const supplierProductControllerInstance = new SupplierProductController(
  supplierProductServiceInstance,
  fileHelpers,
);
