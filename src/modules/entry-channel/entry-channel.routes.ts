import { Router, type NextFunction, type Request, type Response } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import { entryChannelControllerInstance } from "@modules/entry-channel/entry-channel.controller";
import { EntryChannelBody } from "@modules/entry-channel/entry-channel.dto";

const router = Router();

const attachUserIfPresent = (req: Request, res: Response, next: NextFunction) => {
  authMiddlewareInstance.optionalAuth(req, res, (error?: unknown) => {
    if (error) {
      req.userId = undefined;
      req.role = undefined;
    }
    next();
  });
};

router.post(
  "/entry",
  attachUserIfPresent,
  validate({ body: EntryChannelBody }),
  entryChannelControllerInstance.record,
);

export { router as entryChannelRoutes };
