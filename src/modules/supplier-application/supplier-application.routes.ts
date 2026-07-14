import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import {
  supplierApplicationControllerInstance,
  supplierDocsUpload,
} from "@modules/supplier-application/supplier-application.controller";
import {
  CreateSupplierApplicationSchema,
  UpdateSupplierApplicationSchema,
} from "@modules/supplier-application/supplier-application.dto";

const router = Router();

router.use(authMiddlewareInstance.authenticate);

router.get("/mine", supplierApplicationControllerInstance.getMine);
router.get("/mine/list", supplierApplicationControllerInstance.listMine);
router.post("/", supplierDocsUpload, validate({ body: CreateSupplierApplicationSchema }), supplierApplicationControllerInstance.create);
router.patch("/mine", supplierDocsUpload, validate({ body: UpdateSupplierApplicationSchema }), supplierApplicationControllerInstance.updateMine);

export { router as supplierApplicationRoutes };
