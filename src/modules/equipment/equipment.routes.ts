import { Router } from "express";
import { z } from "zod";

import { authMiddlewareInstance, validate } from "@/core";

import {
  equipmentControllerInstance,
  equipmentImagesUpload,
} from "@modules/equipment/equipment.controller";
import {
  CreateEquipmentOfferingSchema,
  CreateEquipmentQuoteSchema,
  CreateEquipmentRequestSchema,
  EquipmentFeedQuerySchema,
  EquipmentMarkersQuerySchema,
  EquipmentOfferingIdParamSchema,
  EquipmentOrderIdParamSchema,
  EquipmentQuoteIdParamSchema,
  EquipmentRequestIdParamSchema,
  UpdateEquipmentOfferingSchema,
  UpdateEquipmentOrderStatusSchema,
} from "@modules/equipment/equipment.dto";

const router = Router();

const BusinessIdParamSchema = z.object({
  businessId: z.coerce.number().int().positive(),
});

router.get("/", validate({ query: EquipmentFeedQuerySchema }), equipmentControllerInstance.listFeed);
router.get("/markers", validate({ query: EquipmentMarkersQuerySchema }), equipmentControllerInstance.listMarkers);
router.get(
  "/business/:businessId",
  validate({ params: BusinessIdParamSchema }),
  equipmentControllerInstance.listByBusiness,
);

router.get("/mine", authMiddlewareInstance.authenticate, equipmentControllerInstance.listMine);

router.post(
  "/",
  authMiddlewareInstance.authenticate,
  equipmentImagesUpload,
  validate({ body: CreateEquipmentOfferingSchema }),
  equipmentControllerInstance.create,
);

router.patch(
  "/:id",
  authMiddlewareInstance.authenticate,
  equipmentImagesUpload,
  validate({ params: EquipmentOfferingIdParamSchema, body: UpdateEquipmentOfferingSchema }),
  equipmentControllerInstance.update,
);

router.delete(
  "/:id",
  authMiddlewareInstance.authenticate,
  validate({ params: EquipmentOfferingIdParamSchema }),
  equipmentControllerInstance.remove,
);

router.get(
  "/requests/mine",
  authMiddlewareInstance.authenticate,
  equipmentControllerInstance.listMyRequests,
);
router.get(
  "/requests/incoming",
  authMiddlewareInstance.authenticate,
  equipmentControllerInstance.listIncomingRequests,
);
router.post(
  "/requests",
  authMiddlewareInstance.authenticate,
  validate({ body: CreateEquipmentRequestSchema }),
  equipmentControllerInstance.createRequest,
);
router.get(
  "/requests/:id",
  authMiddlewareInstance.authenticate,
  validate({ params: EquipmentRequestIdParamSchema }),
  equipmentControllerInstance.getRequest,
);
router.post(
  "/requests/:id/cancel",
  authMiddlewareInstance.authenticate,
  validate({ params: EquipmentRequestIdParamSchema }),
  equipmentControllerInstance.cancelRequest,
);
router.post(
  "/requests/:id/quotes",
  authMiddlewareInstance.authenticate,
  validate({ params: EquipmentRequestIdParamSchema, body: CreateEquipmentQuoteSchema }),
  equipmentControllerInstance.createQuote,
);
router.post(
  "/quotes/:id/accept",
  authMiddlewareInstance.authenticate,
  validate({ params: EquipmentQuoteIdParamSchema }),
  equipmentControllerInstance.acceptQuote,
);
router.post(
  "/quotes/:id/reject",
  authMiddlewareInstance.authenticate,
  validate({ params: EquipmentQuoteIdParamSchema }),
  equipmentControllerInstance.rejectQuote,
);
router.post(
  "/quotes/:id/withdraw",
  authMiddlewareInstance.authenticate,
  validate({ params: EquipmentQuoteIdParamSchema }),
  equipmentControllerInstance.withdrawQuote,
);

router.get("/orders/mine", authMiddlewareInstance.authenticate, equipmentControllerInstance.listMyOrders);
router.patch(
  "/orders/:id/status",
  authMiddlewareInstance.authenticate,
  validate({ params: EquipmentOrderIdParamSchema, body: UpdateEquipmentOrderStatusSchema }),
  equipmentControllerInstance.updateOrderStatus,
);

router.get("/:id", validate({ params: EquipmentOfferingIdParamSchema }), equipmentControllerInstance.getPublic);

export { router as equipmentRoutes };
