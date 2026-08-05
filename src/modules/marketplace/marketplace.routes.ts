import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import {
  marketplaceControllerInstance,
  marketplaceRequestImageUpload,
} from "@modules/marketplace/marketplace.controller";
import {
  CreateMarketplaceProposalSchema,
  CreateMarketplaceRequestSchema,
  CreatePriceInquirySchema,
  ListMarketplaceRequestsQuerySchema,
  ListMyOrdersQuerySchema,
  MarketplaceOrderIdParamSchema,
  MarketplaceProposalIdParamSchema,
  MarketplaceRequestIdParamSchema,
  UpdateMarketplaceOrderStatusSchema,
} from "@modules/marketplace/marketplace.dto";

const router = Router();

router.use(authMiddlewareInstance.authenticate);

router.post(
  "/requests",
  marketplaceRequestImageUpload,
  validate({ body: CreateMarketplaceRequestSchema }),
  marketplaceControllerInstance.createRequest,
);
router.post(
  "/price-inquiries",
  marketplaceRequestImageUpload,
  validate({ body: CreatePriceInquirySchema }),
  marketplaceControllerInstance.createPriceInquiry,
);
router.get(
  "/price-inquiries/unread-count",
  marketplaceControllerInstance.getPriceInquiryUnreadCounts,
);
router.get(
  "/requests/mine",
  validate({ query: ListMarketplaceRequestsQuerySchema }),
  marketplaceControllerInstance.listMyRequests,
);
router.get(
  "/requests/incoming",
  validate({ query: ListMarketplaceRequestsQuerySchema }),
  marketplaceControllerInstance.listIncomingRequests,
);router.get(
  "/requests/:id",
  validate({ params: MarketplaceRequestIdParamSchema }),
  marketplaceControllerInstance.getRequest,
);
router.post(
  "/requests/:id/cancel",
  validate({ params: MarketplaceRequestIdParamSchema }),
  marketplaceControllerInstance.cancelRequest,
);
router.delete(
  "/requests/:id",
  validate({ params: MarketplaceRequestIdParamSchema }),
  marketplaceControllerInstance.deletePriceInquiry,
);
router.post(
  "/requests/:id/proposals",
  validate({ params: MarketplaceRequestIdParamSchema, body: CreateMarketplaceProposalSchema }),
  marketplaceControllerInstance.createProposal,
);
router.get(
  "/requests/:id/proposals",
  validate({ params: MarketplaceRequestIdParamSchema }),
  marketplaceControllerInstance.listProposals,
);
router.post(
  "/proposals/:id/accept",
  validate({ params: MarketplaceProposalIdParamSchema }),
  marketplaceControllerInstance.acceptProposal,
);

router.get(
  "/orders/mine",
  validate({ query: ListMyOrdersQuerySchema }),
  marketplaceControllerInstance.listMyOrders,
);
router.get(
  "/orders/:id",
  validate({ params: MarketplaceOrderIdParamSchema }),
  marketplaceControllerInstance.getOrder,
);
router.patch(
  "/orders/:id/status",
  validate({ params: MarketplaceOrderIdParamSchema, body: UpdateMarketplaceOrderStatusSchema }),
  marketplaceControllerInstance.updateOrderStatus,
);

export { router as marketplaceRoutes };
