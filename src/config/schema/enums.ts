export const ROLES = [
  "SUPER_ADMIN",
  "ADMIN",
  /** Panel access via admin_staff_permissions grants (multi-department). */
  "STAFF",
  "SELLER",
  "CUSTOMER",
  "VERIFIED_CUSTOMER",
  "SERVICE_PROVIDER",
] as const;

export const STATUSES = ["ACTIVE", "INACTIVE"] as const;
/** Supplier catalog storefront availability (not ACTIVE/INACTIVE visibility). */
export const SUPPLIER_LISTING_AVAILABILITY_STATUSES = [
  "READY",
  "INQUIRY",
  "LIMITED",
] as const;
export type SupplierListingAvailabilityStatus =
  (typeof SUPPLIER_LISTING_AVAILABILITY_STATUSES)[number];
export const USER_RESPONSE_STATUSES = ["AVAILABLE", "BUSY"] as const;
export const APPROVAL_STATUSES = ["APPROVED", "PENDING", "REJECTED"] as const;
export const CATEGORY_DOMAINS = ["CLASSIFIED", "OWNER_PRODUCT", "EVENT"] as const;

export const LISTING_TYPES = ["SALE", "SELL", "RENTAL", "WANTED", "SERVICE"] as const;
export const LISTING_ENTITY_TYPES = [
  "CLASSIFIED",
  "OWNER_PRODUCT",
  "PRODUCT_SUPPLIER_LISTING",
  "INPUTS_SUPPLIER_LISTING",
  "EQUIPMENT_SUPPLIER_LISTING",
  /** Public comments on a service_profiles row (Phase 1 open; later job-gated). */
  "SERVICE_PROFILE",
  /** Storefront comments on a business_profiles row (goods suppliers). */
  "BUSINESS",
] as const;
export const PROMOTABLE_ENTITY_TYPES = ["CLASSIFIED", "OWNER_PRODUCT"] as const;
export type PromotableEntityType = (typeof PROMOTABLE_ENTITY_TYPES)[number];
export const LISTING_PROMOTION_TIERS = [0, 1, 2, 3, 4] as const;
export const LISTING_PROMOTION_TYPES = ["UPGRADE", "QUICK_SALE", "SPECIAL_SALE"] as const;
export type ListingPromotionType = (typeof LISTING_PROMOTION_TYPES)[number];
/** How a listing promotion change was applied (audit / history). */
export const LISTING_PROMOTION_RECORD_SOURCES = ["PURCHASE", "ADMIN_GRANT", "ADMIN_CLEAR"] as const;
export type ListingPromotionRecordSource = (typeof LISTING_PROMOTION_RECORD_SOURCES)[number];
export const SPECIAL_SALE_DAY_OPTIONS = [3, 5, 7] as const;
/** Lucide icon keys allowed for special-sale overlay badges. */
export const PROMOTION_STYLE_BADGE_ICON_KEYS = [
  "Flame",
  "Globe2",
  "Star",
  "Zap",
  "Crown",
  "Sparkles",
  "Tag",
  "BadgePercent",
  "TrendingUp",
  "Award",
] as const;
export type PromotionStyleBadgeIconKey = (typeof PROMOTION_STYLE_BADGE_ICON_KEYS)[number];
/** @deprecated Stored in promotion_style_badges table; kept for seed defaults. */
export const PROMOTION_STYLE_BADGES = ["TODAY_SPECIAL", "EXPORT", "FEATURED"] as const;
export type PromotionStyleBadge = (typeof PROMOTION_STYLE_BADGES)[number];
export const LISTING_PRICE_OFFER_STATUSES = ["PENDING", "ACCEPTED", "REJECTED", "WITHDRAWN", "EXPIRED"] as const;

export const FEED_FORMATS = ["STORY", "GALLERY", "SHORT_VIDEO", "SINGLE_CARD"] as const;
export const ARTICLE_KINDS = ["NEWS", "ARTICLE"] as const;
export const CONTENT_ENTITY_TYPES = ["FEED_ITEM", "ARTICLE"] as const;
export const CONTENT_STATUSES = ["DRAFT", "PUBLISHED", "ARCHIVED"] as const;
export const TAG_SCOPES = ["CONTENT"] as const;
/** Mosaic tile style on /blog explore grid. */
export const TAG_DISPLAY_STYLES = ["AUTO", "BOLD", "NORMAL", "BANNER"] as const;
export const LINK_TARGET_TYPES = ["URL", "PROPERTY", "CLASSIFIED", "ARTICLE", "FEED_ITEM"] as const;
export const MEDIA_KINDS = ["IMAGE", "VIDEO", "AUDIO", "DOCUMENT"] as const;

/** Classified-ad equipment kinds (sale/rental listings — not the removed drone/combine marketplace). */
export const EQUIPMENT_TYPE_KINDS = ["TRACTOR", "DRONE", "SPRAYER", "COMBINE", "HARVESTER", "LOADER", "OTHER"] as const;

export const CONVERSATION_KINDS = ["DIRECT", "GROUP", "LISTING", "SUPPORT", "BROADCAST"] as const;
export const CONVERSATION_CONTEXT_TYPES = [
  "NONE",
  "CLASSIFIED",
  "OWNER_PRODUCT",
  "PRODUCT_SUPPLY",
  "INPUTS_SUPPLY",
  "EQUIPMENT_SUPPLY",
  "SERVICE_REQUEST",
] as const;
export const CONVERSATION_MEMBER_ROLES = ["OWNER", "ADMIN", "MEMBER"] as const;
export const CONVERSATION_MESSAGE_KINDS = ["TEXT", "SYSTEM", "ATTACHMENT", "LISTING_CARD"] as const;
export const CONVERSATION_NOTIFICATION_LEVELS = ["ALL", "MENTIONS", "NONE"] as const;

export const FOLLOW_STATUSES = ["PENDING", "FOLLOWING", "UNFOLLOWED"] as const;
export const SAVE_ENTITY_TYPES = ["CLASSIFIED", "OWNER_PRODUCT", "FEED_ITEM", "ARTICLE"] as const;
export const REPORT_STATUSES = ["OPEN", "IN_PROGRESS", "RESOLVED", "DISMISSED"] as const;
/** Prefer CLASSIFIED / OWNER_PRODUCT — LISTING is legacy (ambiguous ads vs products). */
export const REPORT_ENTITY_TYPES = [
  "CLASSIFIED",
  "OWNER_PRODUCT",
  "LISTING",
  "FEED_ITEM",
  "ARTICLE",
  "MEDIA_ASSET",
  "REVIEW",
  "MESSAGE",
  "USER",
  "BUSINESS",
  "PRODUCT_SUPPLY_REQUEST",
  "INPUTS_SUPPLY_REQUEST",
  "EQUIPMENT_SUPPLY_REQUEST",
  "SERVICE_REQUEST",
  "SERVICE_OFFERING",
  "SERVICE_PROFILE",
] as const;

export const TICKET_STATUSES = ["OPEN", "IN_PROGRESS", "WAITING_USER", "RESOLVED", "CLOSED"] as const;
export const TICKET_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;
export const TICKET_CATEGORIES = ["GENERAL", "LISTING", "ORDER", "PAYMENT", "TECHNICAL", "ACCOUNT"] as const;

export const NOTIFICATION_TYPES = [
  "ORDER",
  "ORDER_STATUS",
  "PAYMENT",
  "VENDOR_APPROVAL",
  "PRODUCT_APPROVAL",
  "LISTING_APPROVAL",
  "COMMENT_APPROVAL",
  "RATING",
  "SYSTEM",
  "PROMOTION",
  "MESSAGE",
  "BUSINESS_APPLICATION",
  "PRODUCT_SUPPLY_REQUEST",
  "PRODUCT_SUPPLY_BID",
  "PRODUCT_SUPPLY_ORDER",
  "INPUTS_SUPPLY_REQUEST",
  "INPUTS_SUPPLY_BID",
  "INPUTS_SUPPLY_ORDER",
  "EQUIPMENT_SUPPLY_REQUEST",
  "EQUIPMENT_SUPPLY_BID",
  "EQUIPMENT_SUPPLY_ORDER",
  "SERVICE_APPLICATION",
  "SERVICE_REQUEST",
  "SERVICE_QUOTE",
  "SERVICE_JOB",
] as const;
export const NOTIFICATION_STATUSES = ["UNREAD", "READ"] as const;

export const ORDER_STATUSES = ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"] as const;
export const PAYMENT_STATUSES = ["UNPAID", "PAID", "FAILED", "REFUNDED"] as const;
export const PRODUCT_TYPES = ["SIMPLE", "VARIANT", "BUNDLE"] as const;
export const TRANSACTION_TYPES = [
  "DEPOSIT",
  "WITHDRAW",
  "PURCHASE",
  "REFUND",
  "ADJUSTMENT",
  "HOLD",
  "RELEASE",
  "FORFEIT",
  "PAYOUT",
  "BONUS_CREDIT",
] as const;
export const REFERRAL_STATUSES = ["COMPLETED"] as const;
export type ReferralStatus = (typeof REFERRAL_STATUSES)[number];
export const TRANSACTION_STATUSES = ["PENDING", "COMPLETED", "FAILED", "CANCELLED"] as const;
export const WALLET_LOCK_REASONS = ["ADMIN", "CREDIT_LIMIT", "FRAUD"] as const;
export type WalletLockReason = (typeof WALLET_LOCK_REASONS)[number];
export const WALLET_HOLD_REASONS = [
  "SUPPLIER_COLLATERAL",
  "CONTRACT_DEPOSIT",
  "CONTRACT_FINAL",
  "PLATFORM_RESERVE",
  "OTHER",
] as const;
export type WalletHoldReason = (typeof WALLET_HOLD_REASONS)[number];
export const WALLET_HOLD_STATUSES = ["ACTIVE", "RELEASED", "FORFEITED"] as const;
export type WalletHoldStatus = (typeof WALLET_HOLD_STATUSES)[number];
export const GATEWAY_PROVIDERS = ["SEP"] as const;
export const GATEWAY_PAYMENT_PURPOSES = [
  "WALLET_TOPUP",
  "LISTING_PROMOTION",
  "SUPPLY_REQUEST_PROMOTION",
  "SUPPLIER_RFP_PACK",
  "SUPPLY_ACCEPT_FEE",
  "SUPPLY_CONTRACT_DEPOSIT",
  "SUPPLY_FINAL_PAYMENT",
  "TRUST_FEATURED_FEE",
] as const;
export const GATEWAY_PAYMENT_STATUSES = ["PENDING", "PAID", "FAILED", "CANCELLED", "EXPIRED"] as const;
export const GATEWAY_FULFILLMENT_STATUSES = ["PENDING", "COMPLETED", "FAILED", "SKIPPED"] as const;
export type GatewayPaymentPurpose = (typeof GATEWAY_PAYMENT_PURPOSES)[number];
export type GatewayPaymentStatus = (typeof GATEWAY_PAYMENT_STATUSES)[number];
export type GatewayFulfillmentStatus = (typeof GATEWAY_FULFILLMENT_STATUSES)[number];

export const INVOICE_STATUSES = ["ISSUED", "VOID"] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];
export const INVOICE_SOURCE_TYPES = ["PAYMENT", "WALLET_PURCHASE", "ADMIN_ADJUST", "MANUAL"] as const;
export type InvoiceSourceType = (typeof INVOICE_SOURCE_TYPES)[number];
export const DEVICE_PLATFORMS = ["android", "ios", "web"] as const;
export const AUDIT_LOG_CATEGORIES = ["AUTH", "LISTING", "MESSAGE", "ADMIN", "SYSTEM"] as const;

export const PRICE_UNITS = ["KG", "TON", "LITER", "UNIT", "BOX", "BUNCH", "BASKET", "CARTON", "METER"] as const;
export const MARKET_PRICE_SOURCES = ["MANUAL", "IMPORT", "SYSTEM"] as const;

export const SEARCH_EVENT_RESOURCES = [
  "listings",
  "classified",
  "owner_product",
  "feed",
  "articles",
  "market_prices",
  "suppliers",
  "inputs",
  "product_suppliers",
  "inputs_suppliers",
  "equipment_suppliers",
  "service_providers",
  "services",
] as const;

export type SearchEventResource = (typeof SEARCH_EVENT_RESOURCES)[number];

/** Legacy + current marketplace search analytics buckets. */
export const MARKETPLACE_SEARCH_EVENT_RESOURCES = [
  "listings",
  "classified",
  "owner_product",
] as const satisfies readonly SearchEventResource[];

/** Entities that can be tracked in analytics (views, clicks, etc.). */
export const TRACKABLE_ENTITY_TYPES = [
  "CLASSIFIED",
  "OWNER_PRODUCT",
  "PRODUCT",
  "VENDOR",
  "FEED_ITEM",
  "ARTICLE",
  "EVENT",
  "MARKET_HUB",
  "SERVICE_OFFERING",
  "SERVICE_BUSINESS",
] as const;

/** Owner-product crop / harvest lifecycle (Aval process_status). */
export const OWNER_PRODUCT_PROCESS_STATUSES = [
  "BEFORE_HARVEST",
  "READY_TO_HARVEST",
  "PRE_SALE",
  "HARVESTING",
  "HARVESTED",
] as const;

/** Quantity unit selected when registering an owner product. */
export const OWNER_PRODUCT_WEIGHT_UNITS = ["KG", "TON", "GRAM", "PACK", "COUNT"] as const;

/** @deprecated Use TRACKABLE_ENTITY_TYPES */
export const ENTITY_VIEW_TYPES = TRACKABLE_ENTITY_TYPES;

export const TRACK_EVENT_TYPES = ["VIEW", "IMPRESSION", "CLICK", "CONTACT", "SHARE", "SAVE"] as const;
export const ANALYTICS_PLATFORMS = ["web", "android", "ios", "unknown"] as const;
/** App shell (`/mobile`) vs browser web. Distinct from device UA platform. */
export const ENTRY_CHANNELS = ["app", "web", "unknown"] as const;

export const USER_LEGACY_SOURCES = ["MAIN"] as const;

// ─── Videos (Arvan Cloud VOD) ────────────────────────────────────────────────
export const VIDEO_STATUSES = ["pending_upload", "uploading", "converting", "ready", "failed"] as const;
export const VIDEO_ENTITY_TYPES = [
  "NONE",
  "CLASSIFIED",
  "OWNER_PRODUCT",
  "BUSINESS",
  "PRODUCT_SUPPLIER_LISTING",
  "INPUTS_SUPPLIER_LISTING",
  "EQUIPMENT_SUPPLIER_LISTING",
  "SERVICE_OFFERING",
  "SERVICE_BUSINESS",
] as const;

export const BUSINESS_KINDS = ["PRODUCT", "INPUTS", "EQUIPMENT"] as const;
export type BusinessKind = (typeof BUSINESS_KINDS)[number];
/** Inquiry is the supplier default. BUY_LINK publishes a store link instead of an inquiry. */
export const LISTING_MODES = ["INQUIRY", "BUY_LINK"] as const;
export type ListingMode = (typeof LISTING_MODES)[number];
/**
 * Goods suppliers (catalog / listings / price inquiries / RFP).
 * Service providers use standalone service_profiles / service_applications.
 */
export const GOODS_BUSINESS_KINDS = ["PRODUCT", "INPUTS", "EQUIPMENT"] as const;
export type GoodsBusinessKind = (typeof GOODS_BUSINESS_KINDS)[number];
/** @deprecated Prefer service_applications — SERVICE is no longer a business kind. */
export const SERVICE_PROVIDER_KIND = "SERVICE" as const;
export type ServiceProviderKind = typeof SERVICE_PROVIDER_KIND;
export const SERVICE_APPLICATION_STATUSES = [
  "DRAFT",
  "PENDING",
  "APPROVED",
  "REJECTED",
  "CHANGES_REQUESTED",
] as const;
export type ServiceApplicationStatus = (typeof SERVICE_APPLICATION_STATUSES)[number];
export const SERVICE_PROFILE_STATUSES = ["ACTIVE", "INACTIVE"] as const;
export type ServiceProfileStatus = (typeof SERVICE_PROFILE_STATUSES)[number];
/** Ledger / legacy rows may still mention SERVICE as a stack label. */
export const SUPPLY_STACK_KINDS = ["PRODUCT", "INPUTS", "EQUIPMENT", "SERVICE"] as const;
export type SupplyStackKind = (typeof SUPPLY_STACK_KINDS)[number];
export const BUSINESS_APPLICATION_STATUSES = ["DRAFT", "PENDING", "APPROVED", "REJECTED", "CHANGES_REQUESTED"] as const;
export const BUSINESS_PROFILE_STATUSES = ["ACTIVE", "INACTIVE", "SUSPENDED"] as const;
export const BUSINESS_CHILD_STATUSES = ["ACTIVE", "INACTIVE"] as const;

/** Farming service categories under one SERVICE stack (not goods EQUIPMENT). */
export const SERVICE_CATEGORIES = [
  "DRONE",
  "COMBINE",
  "TRACTOR_SERVICE",
  "FIELD_LABOR",
  "LAB",
  "VET_CLINIC",
  "CONSULTING",
  "TRANSPORT",
  "PACKING_MOBILE",
  "OTHER",
  "GREENHOUSE",
] as const;
export type ServiceCategory = (typeof SERVICE_CATEGORIES)[number];

/** Drives map vs list browse per category (registry metadata also mirrors this). */
export const SERVICE_LOCATION_POLICIES = ["LIVE", "STATIC", "NONE"] as const;
export type ServiceLocationPolicy = (typeof SERVICE_LOCATION_POLICIES)[number];

export const SERVICE_MODES = ["SERVICE", "RENTAL"] as const;
export type ServiceMode = (typeof SERVICE_MODES)[number];

export const SERVICE_PRICING_BASES = [
  "PER_HECTARE",
  "PER_HOUR",
  "PER_DAY",
  "FIXED",
  "PER_JOB",
] as const;
export type ServicePricingBasis = (typeof SERVICE_PRICING_BASES)[number];

/**
 * Stored discriminator for service_requests.kind (DB enum).
 * Derived only from whether `targetServiceProfileId` is set — clients send one
 * “request” shape; targeting is optional.
 * OPEN_REQUEST = no target (broadcast) · DIRECT_INQUIRY = has target profile
 */
export const SERVICE_REQUEST_KINDS = ["OPEN_REQUEST", "DIRECT_INQUIRY"] as const;
export type ServiceRequestKind = (typeof SERVICE_REQUEST_KINDS)[number];

/**
 * @deprecated Compat alias of targeting. OPEN ≈ no target · DIRECT ≈ targeted.
 */
export const SERVICE_VISIBILITIES = ["OPEN", "DIRECT"] as const;
export type ServiceVisibility = (typeof SERVICE_VISIBILITIES)[number];

/** Who cancelled a service request (denormalized for UI / trust). */
export const SERVICE_CANCEL_PARTIES = ["REQUESTER", "PROVIDER"] as const;
export type ServiceCancelParty = (typeof SERVICE_CANCEL_PARTIES)[number];

/** Farmer job / request lifecycle. */
export const SERVICE_REQUEST_STATUSES = [
  "DRAFT",
  "PENDING_ADMIN",
  "OPEN",
  "QUOTED",
  "ACCEPTED",
  "DELAYED",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
  "EXPIRED",
] as const;
export type ServiceRequestStatus = (typeof SERVICE_REQUEST_STATUSES)[number];

export const SERVICE_QUOTE_STATUSES = ["PENDING", "ACCEPTED", "REJECTED", "WITHDRAWN"] as const;
export type ServiceQuoteStatus = (typeof SERVICE_QUOTE_STATUSES)[number];

/**
 * Provider calendar slot (MVP: one calendar per service profile).
/**
 * FREE = optional capacity paint · HELD = legacy only (Phase 1 bids create no holds)
 * BOOKED = soft-scheduled accepted job (برنامه‌ریزی‌شده) · BLOCKED = outage / manual block
 * Phase 3 may reintroduce unpaid HOLD for paid reserve / بیعانه.
 */
export const SERVICE_AVAILABILITY_SLOT_STATUSES = ["FREE", "HELD", "BOOKED", "BLOCKED"] as const;
export type ServiceAvailabilitySlotStatus = (typeof SERVICE_AVAILABILITY_SLOT_STATUSES)[number];

/** Simple unavailable window (MVP — before-start → DELAYED jobs). */
export const SERVICE_OUTAGE_STATUSES = ["ACTIVE", "RESOLVED", "CANCELLED"] as const;
export type ServiceOutageStatus = (typeof SERVICE_OUTAGE_STATUSES)[number];

/**
 * Live-map marker status (one pin per service_profile).
 * AVAILABLE = free to take work · BUSY = on active job · OFFLINE = hidden
 */
export const SERVICE_PRESENCE_STATUSES = ["AVAILABLE", "BUSY", "OFFLINE"] as const;
export type ServicePresenceStatus = (typeof SERVICE_PRESENCE_STATUSES)[number];

/** APP = client GPS ping · MANUAL = provider override · JOB = accept/start/complete snap */
export const SERVICE_PRESENCE_SOURCES = ["APP", "MANUAL", "JOB"] as const;
export type ServicePresenceSource = (typeof SERVICE_PRESENCE_SOURCES)[number];

/** Greenhouse nursery stock and space — not harvested produce. */
export const GREENHOUSE_FACILITY_TYPES = [
  "GLASS",
  "PLASTIC",
  "POLYCARBONATE",
  "SHADE_HOUSE",
  "TUNNEL",
  "MULTI_SPAN",
] as const;
export type GreenhouseFacilityType = (typeof GREENHOUSE_FACILITY_TYPES)[number];

export const GREENHOUSE_GROWING_SYSTEMS = ["SOIL", "HYDROPONIC", "SOILLESS", "NFT", "POT"] as const;
export type GreenhouseGrowingSystem = (typeof GREENHOUSE_GROWING_SYSTEMS)[number];

export const GREENHOUSE_CLIMATE_CONTROLS = ["NONE", "HEATING", "PAD_FAN", "FULL"] as const;
export type GreenhouseClimateControl = (typeof GREENHOUSE_CLIMATE_CONTROLS)[number];

export const GREENHOUSE_PLANT_KINDS = ["SEEDLING", "SAPLING", "POTTED_PLANT"] as const;
export type GreenhousePlantKind = (typeof GREENHOUSE_PLANT_KINDS)[number];

export const GREENHOUSE_STAGES = ["SEEDLING", "READY_FOR_TRANSPLANT"] as const;
export type GreenhouseStage = (typeof GREENHOUSE_STAGES)[number];

export const GREENHOUSE_SUPPLY_MODES = ["STOCK", "SEED_TO_SEEDLING"] as const;
export type GreenhouseSupplyMode = (typeof GREENHOUSE_SUPPLY_MODES)[number];

export const GREENHOUSE_NURSERY_UNITS = ["TRAY", "PLANT", "POT"] as const;
export type GreenhouseNurseryUnit = (typeof GREENHOUSE_NURSERY_UNITS)[number];

export const GREENHOUSE_CAPACITY_INTENTS = ["RESERVE_CAPACITY", "RENT_SPACE"] as const;
export type GreenhouseCapacityIntent = (typeof GREENHOUSE_CAPACITY_INTENTS)[number];

export const GREENHOUSE_REQUEST_INTENTS = [
  "BUY_INVENTORY",
  "RESERVE_CAPACITY",
  "RENT_SPACE",
  "CUSTOM",
] as const;
export type GreenhouseRequestIntent = (typeof GREENHOUSE_REQUEST_INTENTS)[number];

export const GREENHOUSE_VISIBILITIES = ["PUBLIC", "HIDDEN"] as const;
export type GreenhouseVisibility = (typeof GREENHOUSE_VISIBILITIES)[number];

export const GREENHOUSE_LISTING_STATUSES = ["ACTIVE", "DEPLETED", "WITHDRAWN"] as const;

/** Growing media / substrate for nursery lots and greenhouse specialty default. */
export const GREENHOUSE_SUBSTRATES = [
  "COCO_PEAT",
  "PERLITE",
  "COCO_PERLITE",
  "SOIL",
  "OTHER",
] as const;
export type GreenhouseSubstrate = (typeof GREENHOUSE_SUBSTRATES)[number];
export type GreenhouseListingStatus = (typeof GREENHOUSE_LISTING_STATUSES)[number];

export const GREENHOUSE_POOL_STATUSES = ["OPEN", "CLOSED"] as const;
export type GreenhousePoolStatus = (typeof GREENHOUSE_POOL_STATUSES)[number];

/** Lite trust on service profiles (no escrow). 1 = basic published · 2 = docs verified. */
export const SERVICE_TRUST_LEVELS = [1, 2] as const;
export type ServiceTrustLevel = (typeof SERVICE_TRUST_LEVELS)[number];

/** PRODUCT apply «نوع فعالیت» — do not change unless product owner asks. */
export const PRODUCT_SUPPLIER_ROLES = [
  "FARMER",
  "TRADER",
  "WHOLESALE",
  "TRADING_COMPANY",
  "DISTRIBUTOR",
  "BROKER",
  "EXPORTER",
  "IMPORTER",
  "COLD_STORAGE",
  "SORTING",
  /** @deprecated Legacy DB alias — normalized to SORTING; never shown in UI. */
  "PACKHOUSE",
  "MARKET_STALL",
  "PROCESSING_PLANT",
  "AGRICULTURAL_COOPERATIVE",
  "LABORATORY", // legacy
  "OTHER",
] as const;
/** Legacy نوع معامله (خرید / فروش / هردو) — optional; prefer cooperationTypes. */
export const PRODUCT_SUPPLIER_TRANSACTION_TYPES = ["BUY", "SELL", "BOTH"] as const;
export const PRODUCT_SUPPLIER_PAYMENT_TERMS = [
  "FULL_AT_TRADE",
  "ADVANCE_AND_SETTLEMENT",
  "ON_DELIVERY",
  "DEFERRED",
  "NEGOTIABLE",
  // legacy
  "CASH",
  "CREDIT",
] as const;
/** نوع همکاری با خریداران */
export const PRODUCT_SUPPLIER_COOPERATION_TYPES = [
  "SPOT_SALE",
  "CONTINUOUS_SUPPLY",
  "LONG_TERM_COOPERATION",
  "CUSTOM_SUPPLY",
  "SUPPLY_CONTRACT",
  // legacy
  "SPOT_TRANSACTION",
  "LONG_TERM_CONTRACT",
] as const;
/** PRODUCT supplier «حوزه فعالیت» — specialty codes used for RFP matching. */
export const PRODUCT_ACTIVITY_CATEGORIES = [
  "FRUIT",
  "VEGETABLES",
  "MELONS",
  "PULSES",
  "GRAINS",
  "DRIED_NUTS",
] as const;
export type ProductActivityCategory = (typeof PRODUCT_ACTIVITY_CATEGORIES)[number];
export const INPUTS_SUPPLIER_ROLES = [
  "MANUFACTURER",
  "IMPORTER",
  "DISTRIBUTOR",
  "WHOLESALER",
  "RETAILER",
  "AGENT",
  "COOPERATIVE",
  "OTHER",
] as const;
export const INPUTS_ACTIVITY_CATEGORIES = [
  "CROP_PROTECTION",
  "FERTILIZER",
  "SEED",
  "SEEDLING",
  "SUBSTRATE",
  "GROWTH_REGULATOR",
  "SPECIALTY",
  /** @deprecated Kept for existing rows — not offered in apply UI */
  "IRRIGATION",
  "GREENHOUSE",
  "MACHINERY",
  "TOOLS",
  "SPARE_PARTS",
] as const;
export const INPUTS_ORIGIN_TYPES = ["DOMESTIC", "IMPORT"] as const;
export const INPUTS_ITEM_CONDITIONS = ["NEW", "USED"] as const;
export type InputsActivityCategory = (typeof INPUTS_ACTIVITY_CATEGORIES)[number];
/** Agricultural hardware suppliers (تجهیزات کشاورزی) — parallel to INPUTS catalog stack. */
export const EQUIPMENT_SUPPLIER_ROLES = [
  "MANUFACTURER",
  "IMPORTER",
  "DISTRIBUTOR",
  "WHOLESALER",
  "RETAILER",
  "AGENT",
  "COOPERATIVE",
  "INSTALLER",
  "RENTAL_PROVIDER",
  "MAINTENANCE",
  "OTHER",
] as const;
export type EquipmentSupplierRole = (typeof EQUIPMENT_SUPPLIER_ROLES)[number];
export const EQUIPMENT_ACTIVITY_CATEGORIES = [
  "PLASTIC_PIPES",
  "IRRIGATION_PUMPS",
  "VALVES_FITTINGS",
  "DRIP_SPRINKLER",
  "IRRIGATION_CONTROL",
  "TRACTOR",
  "TRACTOR_IMPLEMENTS",
  "SPRAYER",
  "HARVESTER",
  "PROCESSING_LINE",
  "GREENHOUSE_STRUCTURE",
  "GREENHOUSE_EQUIPMENT",
  "NET_SHADE",
  "GREENHOUSE_NYLON",
  "COVERING_FILM",
  "MULCH_FILM",
  "HAND_TOOLS",
  "SPARE_PARTS",
  "TIRES_TRACKS",
  "STORAGE_SILO",
  "SPECIALTY",
] as const;
export type EquipmentActivityCategory = (typeof EQUIPMENT_ACTIVITY_CATEGORIES)[number];
/** New equipment only — no used / second-hand listings in v1. */
export const EQUIPMENT_ITEM_CONDITIONS = ["NEW"] as const;
export type EquipmentItemCondition = (typeof EQUIPMENT_ITEM_CONDITIONS)[number];
export const CAPACITY_PERIODS = ["DAY", "WEEK", "MONTH", "YEAR"] as const;
export const SUPPLY_VISIBILITIES = ["OPEN", "DIRECT"] as const;
export const SUPPLY_REQUEST_KINDS = ["RFP", "PRICE_INQUIRY"] as const;
export const SUPPLY_REQUEST_STATUSES = ["PENDING_ADMIN", "OPEN", "ORDERED", "CLOSED", "CANCELLED", "EXPIRED"] as const;
export const SUPPLY_BID_STATUSES = ["PENDING", "ACCEPTED", "REJECTED", "WITHDRAWN"] as const;
/** Contract lifecycle — ACCEPTED remains Phase 0 synonym of contact-only active. */
export const SUPPLY_ORDER_STATUSES = [
  "ACCEPTED",
  "PENDING_PAYMENT",
  "ACTIVE",
  "AWAITING_DELIVERY",
  "INSPECTION_PENDING",
  "INSPECTION_FAILED",
  "AWAITING_FINAL_PAYMENT",
  "PAYOUT_PENDING",
  "COMPLETED",
  "DISPUTED",
  "CANCELLED",
  "PENALIZED",
] as const;
export const SUPPLY_CONTRACT_MODES = ["CONTACT_ONLY", "ESCROW"] as const;
export type SupplyContractMode = (typeof SUPPLY_CONTRACT_MODES)[number];
export const SUPPLY_PROMOTION_TIERS = ["NORMAL", "QUICK", "PINNED"] as const;
export type SupplyPromotionTier = (typeof SUPPLY_PROMOTION_TIERS)[number];
export const SUPPLY_PENALTY_BENEFICIARIES = ["BUYER", "PLATFORM", "SPLIT"] as const;
export type SupplyPenaltyBeneficiary = (typeof SUPPLY_PENALTY_BENEFICIARIES)[number];
export const SUPPLY_RFP_CREDIT_REASONS = ["PACK_PURCHASE", "FREE_QUOTA", "VIEW_CONSUME", "ADMIN", "REFUND"] as const;
export type SupplyRfpCreditReason = (typeof SUPPLY_RFP_CREDIT_REASONS)[number];
export const SUPPLY_DELIVERY_MODES = ["FLEXIBLE", "URGENT", "WITHIN_WEEK", "WITHIN_MONTH", "EXACT_DATE"] as const;
/** How the supplier will fulfill the goods (bid-side). Distinct from SUPPLY_DELIVERY_MODES (buyer timing). */
export const SUPPLY_DELIVERY_KINDS = [
  "SELLER_DELIVERS",
  "BUYER_PICKUP",
  "FREIGHT",
  "TERMINAL",
  "WAREHOUSE",
  "COURIER",
  "NEGOTIABLE",
] as const;
export type SupplyDeliveryKind = (typeof SUPPLY_DELIVERY_KINDS)[number];
export const SUPPLY_DELIVERY_KIND_LABELS: Record<SupplyDeliveryKind, string> = {
  SELLER_DELIVERS: "تحویل در محل خریدار",
  BUYER_PICKUP: "بارگیری از محل تأمین‌کننده",
  FREIGHT: "ارسال با باربری",
  TERMINAL: "تحویل در پایانه / میدان",
  WAREHOUSE: "تحویل در انبار / کارخانه / سردخانه",
  COURIER: "پست / تیپاکس / پیک",
  NEGOTIABLE: "توافقی",
};
export const SUPPLY_PRICE_PREFERENCES = ["HAS_PRICE", "NEGOTIABLE", "AWAITING_SUPPLIER"] as const;

/**
 * Supplier trust ladder (PRODUCT / INPUTS):
 * 1 = unverified (no badge)
 * 2 = documents submitted + admin approved (green)
 * 3 = score + admin curated featured (gold)
 */
export const SUPPLIER_TRUST_LEVELS = [1, 2, 3] as const;
export const SUPPLIER_TRUST_VERIFICATION_KINDS = ["SPECIALTY", "FEATURED"] as const;
export const SUPPLIER_TRUST_VERIFICATION_STATUSES = ["PENDING", "APPROVED", "REJECTED", "CHANGES_REQUESTED"] as const;
