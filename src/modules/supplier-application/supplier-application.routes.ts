import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import {
  supplierApplicationControllerInstance,
  supplierDocsUpload,
} from "@modules/supplier-application/supplier-application.controller";
import {
  CreateSupplierApplicationSchema,
  SupplierApplicationIdParamSchema,
  SupplierApplicationMineQuerySchema,
  UpdateSupplierApplicationSchema,
} from "@modules/supplier-application/supplier-application.dto";

const router = Router();

router.use(authMiddlewareInstance.authenticate);

router.get(
  "/mine",
  validate({ query: SupplierApplicationMineQuerySchema }),
  supplierApplicationControllerInstance.getMine,
);
router.get("/mine/list", supplierApplicationControllerInstance.listMine);
router.post(
  "/",
  supplierDocsUpload,
  validate({ body: CreateSupplierApplicationSchema }),
  supplierApplicationControllerInstance.create,
);
router.patch(
  "/mine/:id",
  supplierDocsUpload,
  validate({ params: SupplierApplicationIdParamSchema, body: UpdateSupplierApplicationSchema }),
  supplierApplicationControllerInstance.updateMine,
);

export { router as supplierApplicationRoutes };
