import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";
import type { GoodsBusinessKind } from "@/config/schema/enums";

import {
  equipmentListingControllerInstance,
  inputsListingControllerInstance,
  productListingControllerInstance,
  supplierListingMediaUpload,
  type SupplierListingController,
} from "@modules/supply/supplier-listing.controller";
import {
  equipmentSupplyControllerInstance,
  inputsSupplyControllerInstance,
  priceInquiryImageUpload,
  productSupplyControllerInstance,
  supplyBidMediaUpload,
  type SupplyRequestController,
} from "@modules/supply/supply-request.controller";
import {
  AdminCreateEquipmentListingSchema,
  AdminCreateInputsListingSchema,
  AdminCreateProductListingSchema,
  AdminSupplierListingListQuerySchema,
  AdminSupplierListingReviewSchema,
  CreateEquipmentListingSchema,
  CreateInputsListingSchema,
  CreateProductListingSchema,
  SupplierListingIdParamSchema,
  SupplierListingMineQuerySchema,
  UpdateEquipmentListingSchema,
  UpdateInputsListingSchema,
  UpdateProductListingSchema,
  PublicSupplierListingQuerySchema,
} from "@modules/supply/supplier-listing.dto";
import {
  CreateSupplierListingReviewSchema,
  SupplierListingReviewParamsSchema,
} from "@modules/supply/supplier-listing-review.dto";
import {
  AcceptSupplyBidSchema,
  AdminSupplyRequestListQuerySchema,
  AdminSupplyRequestReviewSchema,
  CreatePriceInquirySchema,
  CreateSupplyBidSchema,
  CreateSupplyRequestSchema,
  PatchSupplyOrderSchema,
  SupplyIdParamSchema,
  SupplyMineQuerySchema,
  SupplyOrdersMineQuerySchema,
  UpdateSupplyBidSchema,
} from "@modules/supply/supply-request.dto";
import { SupplyContractPayBodySchema, SupplyOrderIdParamSchema } from "@modules/supply/supply-contract.dto";
import {
  SupplyBidSlotPackSchema,
  SupplyPromotionTierPurchaseSchema,
  SupplyRfpPackPurchaseSchema,
} from "@modules/supply/supply-promotion.dto";
import { assertGoodsBusinessKind } from "@modules/supply/supply-kind.utils";

/** Goods supplier stacks only — SERVICE providers have offerings/jobs, not listings/inquiries. */
function listingController(kind: GoodsBusinessKind): SupplierListingController {
  const goods = assertGoodsBusinessKind(kind);
  if (goods === "PRODUCT") return productListingControllerInstance;
  if (goods === "INPUTS") return inputsListingControllerInstance;
  return equipmentListingControllerInstance;
}

function supplyController(kind: GoodsBusinessKind): SupplyRequestController {
  const goods = assertGoodsBusinessKind(kind);
  if (goods === "PRODUCT") return productSupplyControllerInstance;
  if (goods === "INPUTS") return inputsSupplyControllerInstance;
  return equipmentSupplyControllerInstance;
}

export function createOwnerListingRoutes(kind: GoodsBusinessKind) {
  assertGoodsBusinessKind(kind);
  const router = Router();
  const controller = listingController(kind);
  router.use(authMiddlewareInstance.authenticate);
  router.get("/", validate({ query: SupplierListingMineQuerySchema }), controller.listMine);
  // Concrete schemas per kind — a ternary union is not assignable to validate({ body }).
  if (kind === "INPUTS") {
    router.post("/", supplierListingMediaUpload, validate({ body: CreateInputsListingSchema }), controller.create);
    router.patch(
      "/:id",
      supplierListingMediaUpload,
      validate({ params: SupplierListingIdParamSchema, body: UpdateInputsListingSchema }),
      controller.update,
    );
  } else if (kind === "EQUIPMENT") {
    router.post("/", supplierListingMediaUpload, validate({ body: CreateEquipmentListingSchema }), controller.create);
    router.patch(
      "/:id",
      supplierListingMediaUpload,
      validate({ params: SupplierListingIdParamSchema, body: UpdateEquipmentListingSchema }),
      controller.update,
    );
  } else {
    router.post("/", supplierListingMediaUpload, validate({ body: CreateProductListingSchema }), controller.create);
    router.patch(
      "/:id",
      supplierListingMediaUpload,
      validate({ params: SupplierListingIdParamSchema, body: UpdateProductListingSchema }),
      controller.update,
    );
  }
  router.get("/:id", validate({ params: SupplierListingIdParamSchema }), controller.getMine);
  router.delete("/:id", validate({ params: SupplierListingIdParamSchema }), controller.remove);
  return router;
}

export function createOwnerInboxRoutes(kind: GoodsBusinessKind) {
  assertGoodsBusinessKind(kind);
  const router = Router();
  const controller = supplyController(kind);
  router.use(authMiddlewareInstance.authenticate);
  router.get("/", validate({ query: SupplyMineQuerySchema }), controller.listInbox);
  return router;
}

export function createSupplyKindRoutes(kind: GoodsBusinessKind) {
  assertGoodsBusinessKind(kind);
  const router = Router();
  const controller = supplyController(kind);
  const listings = listingController(kind);

  router.get("/listings/:id/buy", validate({ params: SupplierListingIdParamSchema }), listings.redirectBuy);
  router.get("/listings/:id", validate({ params: SupplierListingIdParamSchema, query: PublicSupplierListingQuerySchema }), listings.getPublic);
  router.get(
    "/listings/:id/reviews",
    validate({ params: SupplierListingReviewParamsSchema }),
    listings.listReviews,
  );

  router.use(authMiddlewareInstance.authenticate);
  router.get("/price-inquiries/unread-count", controller.priceInquiryUnreadCount);
  router.post(
    "/price-inquiries",
    priceInquiryImageUpload,
    validate({ body: CreatePriceInquirySchema }),
    controller.createPriceInquiry,
  );
  router.post(
    "/listings/:id/reviews",
    validate({ params: SupplierListingReviewParamsSchema, body: CreateSupplierListingReviewSchema }),
    listings.createReview,
  );
  router.delete(
    "/price-inquiries/:id",
    validate({ params: SupplyIdParamSchema }),
    controller.deletePriceInquiry,
  );
  router.post(
    "/requests",
    priceInquiryImageUpload,
    validate({ body: CreateSupplyRequestSchema }),
    controller.createRequest,
  );
  router.get("/requests/mine", validate({ query: SupplyMineQuerySchema }), controller.listMine);
  router.get("/requests/:id", validate({ params: SupplyIdParamSchema }), controller.getRequest);
  router.post("/requests/:id/cancel", validate({ params: SupplyIdParamSchema }), controller.cancelRequest);
  router.post(
    "/requests/:id/bids",
    supplyBidMediaUpload,
    validate({ params: SupplyIdParamSchema, body: CreateSupplyBidSchema }),
    controller.createBid,
  );
  router.post(
    "/requests/:id/accept-bid",
    validate({ params: SupplyIdParamSchema, body: AcceptSupplyBidSchema }),
    controller.acceptBid,
  );
  router.patch("/bids/:id", validate({ params: SupplyIdParamSchema, body: UpdateSupplyBidSchema }), controller.updateBid);
  router.post("/bids/:id/withdraw", validate({ params: SupplyIdParamSchema }), controller.withdrawBid);
  router.get("/orders/mine", validate({ query: SupplyOrdersMineQuerySchema }), controller.listMyOrders);
  router.get("/orders/:id", validate({ params: SupplyIdParamSchema }), controller.getMyOrder);
  router.post(
    "/orders/:id/start-conversation",
    validate({ params: SupplyIdParamSchema }),
    controller.startOrderConversation,
  );
  router.patch("/orders/:id", validate({ params: SupplyIdParamSchema, body: PatchSupplyOrderSchema }), controller.patchOrder);
  if (kind === "PRODUCT") {
    router.get("/promotion/fees", controller.getPromotionFees);
    router.post(
      "/requests/:id/promote",
      validate({ params: SupplyIdParamSchema, body: SupplyPromotionTierPurchaseSchema }),
      controller.promoteRequest,
    );
    router.post(
      "/requests/:id/bid-slots",
      validate({ params: SupplyIdParamSchema, body: SupplyBidSlotPackSchema }),
      controller.purchaseBidSlots,
    );
    router.get("/rfp-credits", controller.getRfpCredits);
    router.post(
      "/rfp-credits/packs",
      validate({ body: SupplyRfpPackPurchaseSchema }),
      controller.purchaseRfpPack,
    );
    router.get(
      "/orders/:id/payment-quote",
      validate({ params: SupplyOrderIdParamSchema }),
      controller.getOrderPaymentQuote,
    );
    router.post(
      "/orders/:id/pay-initial",
      validate({ params: SupplyOrderIdParamSchema, body: SupplyContractPayBodySchema }),
      controller.payOrderInitial,
    );
    router.post(
      "/orders/:id/pay-final",
      validate({ params: SupplyOrderIdParamSchema, body: SupplyContractPayBodySchema }),
      controller.payOrderFinal,
    );
    router.post(
      "/orders/:id/mark-delivered",
      validate({ params: SupplyOrderIdParamSchema }),
      controller.markOrderDelivered,
    );
  }
  return router;
}

export function createAdminSupplyRoutes(kind: GoodsBusinessKind) {
  assertGoodsBusinessKind(kind);
  const router = Router();
  const controller = supplyController(kind);
  const listings = listingController(kind);
  router.get(
    "/listings",
    validate({ query: AdminSupplierListingListQuerySchema }),
    listings.adminList,
  );
  router.get("/listings/:id", validate({ params: SupplierListingIdParamSchema }), listings.adminGet);
  // Concrete schemas per kind — avoid ZodObject union on validate({ body }).
  if (kind === "INPUTS") {
    router.post(
      "/listings",
      supplierListingMediaUpload,
      validate({ body: AdminCreateInputsListingSchema }),
      listings.adminCreate,
    );
    router.patch(
      "/listings/:id",
      supplierListingMediaUpload,
      validate({ params: SupplierListingIdParamSchema, body: UpdateInputsListingSchema }),
      listings.adminUpdate,
    );
  } else if (kind === "EQUIPMENT") {
    router.post(
      "/listings",
      supplierListingMediaUpload,
      validate({ body: AdminCreateEquipmentListingSchema }),
      listings.adminCreate,
    );
    router.patch(
      "/listings/:id",
      supplierListingMediaUpload,
      validate({ params: SupplierListingIdParamSchema, body: UpdateEquipmentListingSchema }),
      listings.adminUpdate,
    );
  } else {
    router.post(
      "/listings",
      supplierListingMediaUpload,
      validate({ body: AdminCreateProductListingSchema }),
      listings.adminCreate,
    );
    router.patch(
      "/listings/:id",
      supplierListingMediaUpload,
      validate({ params: SupplierListingIdParamSchema, body: UpdateProductListingSchema }),
      listings.adminUpdate,
    );
  }
  router.patch(
    "/listings/:id/review",
    validate({ params: SupplierListingIdParamSchema, body: AdminSupplierListingReviewSchema }),
    listings.adminReview,
  );
  router.get("/requests", validate({ query: AdminSupplyRequestListQuerySchema }), controller.adminList);
  router.get("/requests/:id", validate({ params: SupplyIdParamSchema }), controller.adminGet);
  router.post(
    "/requests/:id/review",
    validate({ params: SupplyIdParamSchema, body: AdminSupplyRequestReviewSchema }),
    controller.adminReview,
  );
  return router;
}
