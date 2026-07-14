import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import { productOfferControllerInstance } from "@modules/product-offer/product-offer.controller";
import {
  CreateProductOfferSchema,
  ProductOfferIdParamSchema,
  UpdateProductOfferSchema,
} from "@modules/product-offer/product-offer.dto";

const router = Router();

router.use(authMiddlewareInstance.authenticate);

router.get("/mine", productOfferControllerInstance.listMine);
router.post("/", validate({ body: CreateProductOfferSchema }), productOfferControllerInstance.create);
router.patch(
  "/:id",
  validate({ params: ProductOfferIdParamSchema, body: UpdateProductOfferSchema }),
  productOfferControllerInstance.update,
);
router.delete("/:id", validate({ params: ProductOfferIdParamSchema }), productOfferControllerInstance.remove);

export { router as productOfferRoutes };
