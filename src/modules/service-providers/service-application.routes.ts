import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import { serviceApplicationControllerInstance } from "@modules/service-providers/service-application.controller";
import {
  AdminProvisionServiceSchema,
  AdminReviewServiceApplicationSchema,
  AdminServiceApplicationListQuerySchema,
  AdminServiceByPhoneQuerySchema,
  CreateServiceApplicationSchema,
  ServiceApplicationIdParamSchema,
  ServiceApplicationMineQuerySchema,
  SubmitServiceApplicationSchema,
  UpdateServiceApplicationSchema,
} from "@modules/service-providers/service-application.dto";
import {
  businessApplicationMediaUpload,
  hydrateBusinessApplicationBody,
} from "@modules/business/business-application-upload";

const c = serviceApplicationControllerInstance;

const userRouter = Router();
userRouter.use(authMiddlewareInstance.authenticate);
userRouter.get("/mine", validate({ query: ServiceApplicationMineQuerySchema }), c.listMine);
userRouter.post(
  "/",
  businessApplicationMediaUpload,
  hydrateBusinessApplicationBody,
  validate({ body: CreateServiceApplicationSchema }),
  c.create,
);
userRouter.get("/:id", validate({ params: ServiceApplicationIdParamSchema }), c.getMine);
userRouter.delete(
  "/:id",
  validate({ params: ServiceApplicationIdParamSchema }),
  c.deleteRejectedApplication,
);
userRouter.patch(
  "/:id",
  businessApplicationMediaUpload,
  hydrateBusinessApplicationBody,
  validate({ params: ServiceApplicationIdParamSchema, body: UpdateServiceApplicationSchema }),
  c.update,
);
userRouter.post(
  "/:id/submit",
  validate({ params: ServiceApplicationIdParamSchema, body: SubmitServiceApplicationSchema }),
  c.submit,
);

const adminRouter = Router();
adminRouter.get("/", validate({ query: AdminServiceApplicationListQuerySchema }), c.adminList);
adminRouter.get("/by-phone", validate({ query: AdminServiceByPhoneQuerySchema }), c.adminLookupByPhone);
adminRouter.post(
  "/provision",
  businessApplicationMediaUpload,
  hydrateBusinessApplicationBody,
  validate({ body: AdminProvisionServiceSchema }),
  c.adminProvision,
);
adminRouter.get("/:id", validate({ params: ServiceApplicationIdParamSchema }), c.adminGet);
adminRouter.post(
  "/:id/shahkar-check",
  validate({ params: ServiceApplicationIdParamSchema }),
  c.adminCheckShahkar,
);
adminRouter.patch(
  "/:id",
  businessApplicationMediaUpload,
  hydrateBusinessApplicationBody,
  validate({ params: ServiceApplicationIdParamSchema, body: UpdateServiceApplicationSchema }),
  c.adminUpdate,
);
adminRouter.post(
  "/:id/review",
  validate({ params: ServiceApplicationIdParamSchema, body: AdminReviewServiceApplicationSchema }),
  c.adminReview,
);

export {
  userRouter as serviceApplicationRoutes,
  adminRouter as adminServiceApplicationRoutes,
};
