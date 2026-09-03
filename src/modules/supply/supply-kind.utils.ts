import {
  equipmentBusinessProfiles,
  equipmentSupplierListingMedia,
  equipmentSupplierListings,
  equipmentSupplyBidMedia,
  equipmentSupplyBids,
  equipmentSupplyOrders,
  equipmentSupplyRequests,
  inputsBusinessProfiles,
  inputsSupplierListingMedia,
  inputsSupplierListings,
  inputsSupplyBidMedia,
  inputsSupplyBids,
  inputsSupplyOrders,
  inputsSupplyRequests,
  productBusinessProfiles,
  productSupplierListingMedia,
  productSupplierListings,
  productSupplyBidMedia,
  productSupplyBids,
  productSupplyOrders,
  productSupplyRequests,
} from "@/config/schema/tables";
import {
  BUSINESS_KINDS,
  CONVERSATION_CONTEXT_TYPES,
  LISTING_ENTITY_TYPES,
  NOTIFICATION_TYPES,
  VIDEO_ENTITY_TYPES,
  type BusinessKind,
} from "@/config/schema/enums";
import { AppError } from "@/core";

export type ChildBusinessProfileTable =
  | typeof productBusinessProfiles
  | typeof inputsBusinessProfiles
  | typeof equipmentBusinessProfiles;

export type SupplierListingTable =
  | typeof productSupplierListings
  | typeof inputsSupplierListings
  | typeof equipmentSupplierListings;

export type SupplierListingMediaTable =
  | typeof productSupplierListingMedia
  | typeof inputsSupplierListingMedia
  | typeof equipmentSupplierListingMedia;

export type SupplyRequestTable =
  | typeof productSupplyRequests
  | typeof inputsSupplyRequests
  | typeof equipmentSupplyRequests;

export type SupplyBidTable = typeof productSupplyBids | typeof inputsSupplyBids | typeof equipmentSupplyBids;

export type SupplyBidMediaTable =
  | typeof productSupplyBidMedia
  | typeof inputsSupplyBidMedia
  | typeof equipmentSupplyBidMedia;

export type SupplyOrderTable =
  | typeof productSupplyOrders
  | typeof inputsSupplyOrders
  | typeof equipmentSupplyOrders;

export type SupplyNotifyRequestType =
  | "PRODUCT_SUPPLY_REQUEST"
  | "INPUTS_SUPPLY_REQUEST"
  | "EQUIPMENT_SUPPLY_REQUEST";

export type SupplyNotifyBidType = "PRODUCT_SUPPLY_BID" | "INPUTS_SUPPLY_BID" | "EQUIPMENT_SUPPLY_BID";

export type SupplyNotifyOrderType = "PRODUCT_SUPPLY_ORDER" | "INPUTS_SUPPLY_ORDER" | "EQUIPMENT_SUPPLY_ORDER";

export type SupplyConversationContext = Extract<
  (typeof CONVERSATION_CONTEXT_TYPES)[number],
  "PRODUCT_SUPPLY" | "INPUTS_SUPPLY" | "EQUIPMENT_SUPPLY"
>;

export type SupplierListingEntityType = Extract<
  (typeof LISTING_ENTITY_TYPES)[number],
  "PRODUCT_SUPPLIER_LISTING" | "INPUTS_SUPPLIER_LISTING" | "EQUIPMENT_SUPPLIER_LISTING"
>;

export type SupplierListingVideoEntityType = Extract<
  (typeof VIDEO_ENTITY_TYPES)[number],
  "PRODUCT_SUPPLIER_LISTING" | "INPUTS_SUPPLIER_LISTING" | "EQUIPMENT_SUPPLIER_LISTING"
>;

export type SupplyStackQueryParam = "INPUTS" | "EQUIPMENT";

export type SupplierListingStack = {
  listings: SupplierListingTable;
  media: SupplierListingMediaTable;
};

export type SupplyStack = {
  requests: SupplyRequestTable;
  bids: SupplyBidTable;
  bidMedia: SupplyBidMediaTable;
  orders: SupplyOrderTable;
  listings: SupplierListingTable;
  listingMedia: SupplierListingMediaTable;
  notifyRequest: SupplyNotifyRequestType;
  notifyBid: SupplyNotifyBidType;
  notifyOrder: SupplyNotifyOrderType;
  conversationContext: SupplyConversationContext;
  listingEntityType: SupplierListingEntityType;
  videoEntityType: SupplierListingVideoEntityType;
  reviewEntityType: SupplierListingEntityType;
  contractRefCode: string;
};

const SUPPLY_STACKS: Record<BusinessKind, SupplyStack> = {
  PRODUCT: {
    requests: productSupplyRequests,
    bids: productSupplyBids,
    bidMedia: productSupplyBidMedia,
    orders: productSupplyOrders,
    listings: productSupplierListings,
    listingMedia: productSupplierListingMedia,
    notifyRequest: "PRODUCT_SUPPLY_REQUEST",
    notifyBid: "PRODUCT_SUPPLY_BID",
    notifyOrder: "PRODUCT_SUPPLY_ORDER",
    conversationContext: "PRODUCT_SUPPLY",
    listingEntityType: "PRODUCT_SUPPLIER_LISTING",
    videoEntityType: "PRODUCT_SUPPLIER_LISTING",
    reviewEntityType: "PRODUCT_SUPPLIER_LISTING",
    contractRefCode: "PD",
  },
  INPUTS: {
    requests: inputsSupplyRequests,
    bids: inputsSupplyBids,
    bidMedia: inputsSupplyBidMedia,
    orders: inputsSupplyOrders,
    listings: inputsSupplierListings,
    listingMedia: inputsSupplierListingMedia,
    notifyRequest: "INPUTS_SUPPLY_REQUEST",
    notifyBid: "INPUTS_SUPPLY_BID",
    notifyOrder: "INPUTS_SUPPLY_ORDER",
    conversationContext: "INPUTS_SUPPLY",
    listingEntityType: "INPUTS_SUPPLIER_LISTING",
    videoEntityType: "INPUTS_SUPPLIER_LISTING",
    reviewEntityType: "INPUTS_SUPPLIER_LISTING",
    contractRefCode: "IN",
  },
  EQUIPMENT: {
    requests: equipmentSupplyRequests,
    bids: equipmentSupplyBids,
    bidMedia: equipmentSupplyBidMedia,
    orders: equipmentSupplyOrders,
    listings: equipmentSupplierListings,
    listingMedia: equipmentSupplierListingMedia,
    notifyRequest: "EQUIPMENT_SUPPLY_REQUEST",
    notifyBid: "EQUIPMENT_SUPPLY_BID",
    notifyOrder: "EQUIPMENT_SUPPLY_ORDER",
    conversationContext: "EQUIPMENT_SUPPLY",
    listingEntityType: "EQUIPMENT_SUPPLIER_LISTING",
    videoEntityType: "EQUIPMENT_SUPPLIER_LISTING",
    reviewEntityType: "EQUIPMENT_SUPPLIER_LISTING",
    contractRefCode: "EQ",
  },
};

const SUPPLIER_LISTING_TABLE_NAMES: Record<BusinessKind, string> = {
  PRODUCT: "product_supplier_listings",
  INPUTS: "inputs_supplier_listings",
  EQUIPMENT: "equipment_supplier_listings",
};

export function assertBusinessKind(value: unknown): BusinessKind {
  if (typeof value !== "string" || !(BUSINESS_KINDS as readonly string[]).includes(value)) {
    throw new AppError("نوع کسب‌وکار نامعتبر است.", 400);
  }
  return value as BusinessKind;
}

export function childBusinessProfileTable(kind: BusinessKind): ChildBusinessProfileTable {
  if (kind === "PRODUCT") return productBusinessProfiles;
  if (kind === "INPUTS") return inputsBusinessProfiles;
  return equipmentBusinessProfiles;
}

export function supplierListingsTableName(kind: BusinessKind): string {
  return SUPPLIER_LISTING_TABLE_NAMES[kind];
}

export function supplierListingStack(kind: BusinessKind): SupplierListingStack {
  const stack = supplyStack(kind);
  return { listings: stack.listings, media: stack.listingMedia };
}

export function supplyStack(kind: BusinessKind): SupplyStack {
  return SUPPLY_STACKS[kind];
}

export function supplyStackQueryParam(kind: BusinessKind): SupplyStackQueryParam | undefined {
  if (kind === "INPUTS") return "INPUTS";
  if (kind === "EQUIPMENT") return "EQUIPMENT";
  return undefined;
}

export function buildSupplyContractRef(kind: BusinessKind, bidId: number): string {
  const { contractRefCode } = supplyStack(kind);
  return `CT-${contractRefCode}-${bidId.toString(36).toUpperCase().padStart(6, "0")}`;
}

export function isSupplyNotifyType(value: string): value is SupplyNotifyRequestType | SupplyNotifyBidType | SupplyNotifyOrderType {
  return (
    value === "PRODUCT_SUPPLY_REQUEST" ||
    value === "INPUTS_SUPPLY_REQUEST" ||
    value === "EQUIPMENT_SUPPLY_REQUEST" ||
    value === "PRODUCT_SUPPLY_BID" ||
    value === "INPUTS_SUPPLY_BID" ||
    value === "EQUIPMENT_SUPPLY_BID" ||
    value === "PRODUCT_SUPPLY_ORDER" ||
    value === "INPUTS_SUPPLY_ORDER" ||
    value === "EQUIPMENT_SUPPLY_ORDER"
  );
}

export type SupplyNotifyType = Extract<
  (typeof NOTIFICATION_TYPES)[number],
  SupplyNotifyRequestType | SupplyNotifyBidType | SupplyNotifyOrderType
>;
