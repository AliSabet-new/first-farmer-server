import { ApiResponse, catchAsync } from "@/core";

import { catalogProductServiceInstance, CatalogProductService } from "@modules/catalog-product/catalog-product.service";
import type { CatalogProductListQuerySchemaType } from "@modules/catalog-product/catalog-product.dto";

export class CatalogProductController {
  constructor(private readonly service: CatalogProductService) {}

  list = catchAsync(async (req, res) => {
    const query = req.validatedQuery as CatalogProductListQuerySchemaType;
    const result = await this.service.listActive(query);
    res.json(ApiResponse.success(result));
  });
}

export const catalogProductControllerInstance = new CatalogProductController(catalogProductServiceInstance);
