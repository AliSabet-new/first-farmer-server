import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import {
  businessCoworkerAvatarUpload,
  businessCoworkerControllerInstance,
  hydrateBusinessCoworkerBody,
} from "@modules/business/business-coworker.controller";
import {
  BusinessCoworkerBusinessParamSchema,
  BusinessCoworkerIdParamSchema,
  CreateBusinessCoworkerSchema,
  UpdateBusinessCoworkerSchema,
} from "@modules/business/business-coworker.dto";

const ownerRouter = Router();
ownerRouter.use(authMiddlewareInstance.authenticate);
ownerRouter.get(
  "/:businessId/coworkers",
  validate({ params: BusinessCoworkerBusinessParamSchema }),
  businessCoworkerControllerInstance.listMine,
);
ownerRouter.post(
  "/:businessId/coworkers",
  validate({ params: BusinessCoworkerBusinessParamSchema }),
  businessCoworkerAvatarUpload,
  hydrateBusinessCoworkerBody,
  validate({ body: CreateBusinessCoworkerSchema }),
  businessCoworkerControllerInstance.create,
);
ownerRouter.patch(
  "/:businessId/coworkers/:coworkerId",
  validate({ params: BusinessCoworkerIdParamSchema }),
  businessCoworkerAvatarUpload,
  hydrateBusinessCoworkerBody,
  validate({ body: UpdateBusinessCoworkerSchema }),
  businessCoworkerControllerInstance.update,
);
ownerRouter.delete(
  "/:businessId/coworkers/:coworkerId",
  validate({ params: BusinessCoworkerIdParamSchema }),
  businessCoworkerControllerInstance.remove,
);

const publicRouter = Router();
publicRouter.get(
  "/:businessId/coworkers",
  validate({ params: BusinessCoworkerBusinessParamSchema }),
  businessCoworkerControllerInstance.listPublic,
);

const businessCoworkerRoutes = Router();
businessCoworkerRoutes.use("/me", ownerRouter);
businessCoworkerRoutes.use("/", publicRouter);

export { businessCoworkerRoutes };
