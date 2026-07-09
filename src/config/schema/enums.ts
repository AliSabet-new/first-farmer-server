export const ROLES = ["SUPER_ADMIN", "ADMIN", "SELLER", "CUSTOMER", "VERIFIED_CUSTOMER"] as const;
export const STATUSES = ["ACTIVE", "INACTIVE"] as const;
export const USER_RESPONSE_STATUSES = ["AVAILABLE", "BUSY"] as const;
export const APPROVAL_STATUSES = ["APPROVED", "PENDING", "REJECTED"] as const;
export const CATEGORY_DOMAINS = ["CLASSIFIED", "OWNER_PRODUCT", "ARTICLE", "EVENT"] as const;

export const LISTING_TYPES = ["SALE", "RENTAL", "WANTED", "SERVICE"] as const;
export const LISTING_ENTITY_TYPES = ["CLASSIFIED", "OWNER_PRODUCT"] as const;
export const LISTING_PROMOTION_TIERS = [0, 1, 2, 3, 4] as const;
export const LISTING_PROMOTION_TYPES = ["UPGRADE", "DISCOUNT", "QUICK_SALE", "SPECIAL_SALE"] as const;
export type ListingPromotionType = (typeof LISTING_PROMOTION_TYPES)[number];
export const SPECIAL_SALE_DAY_OPTIONS = [3, 5, 7] as const;
export const LISTING_PRICE_OFFER_STATUSES = ["PENDING", "ACCEPTED", "REJECTED", "WITHDRAWN", "EXPIRED"] as const;

export const FEED_FORMATS = ["STORY", "GALLERY", "SHORT_VIDEO", "SINGLE_CARD"] as const;
export const ARTICLE_KINDS = ["NEWS", "ARTICLE"] as const;
export const CONTENT_ENTITY_TYPES = ["FEED_ITEM", "ARTICLE"] as const;
export const CONTENT_STATUSES = ["DRAFT", "PUBLISHED", "ARCHIVED"] as const;
export const TAG_SCOPES = ["CONTENT"] as const;
export const LINK_TARGET_TYPES = ["URL", "PROPERTY", "CLASSIFIED", "ARTICLE", "FEED_ITEM"] as const;
export const MEDIA_KINDS = ["IMAGE", "VIDEO", "AUDIO", "DOCUMENT"] as const;

export const EQUIPMENT_TYPE_KINDS = ["TRACTOR", "DRONE", "SPRAYER", "COMBINE", "HARVESTER", "LOADER", "OTHER"] as const;
export const EQUIPMENT_SERVICE_REQUEST_STATUSES = ["OPEN", "QUOTED", "ACCEPTED", "COMPLETED", "CANCELLED"] as const;
export const EQUIPMENT_SERVICE_QUOTE_STATUSES = ["PENDING", "ACCEPTED", "REJECTED", "WITHDRAWN"] as const;

export const CONVERSATION_KINDS = ["DIRECT", "GROUP", "LISTING", "SUPPORT", "BROADCAST"] as const;
export const CONVERSATION_CONTEXT_TYPES = ["NONE", "CLASSIFIED", "OWNER_PRODUCT"] as const;
export const CONVERSATION_MEMBER_ROLES = ["OWNER", "ADMIN", "MEMBER"] as const;
export const CONVERSATION_MESSAGE_KINDS = ["TEXT", "SYSTEM", "ATTACHMENT", "LISTING_CARD"] as const;
export const CONVERSATION_NOTIFICATION_LEVELS = ["ALL", "MENTIONS", "NONE"] as const;

export const FOLLOW_STATUSES = ["PENDING", "FOLLOWING", "UNFOLLOWED"] as const;
export const SAVE_ENTITY_TYPES = ["CLASSIFIED", "OWNER_PRODUCT", "SERVICE_REQUEST", "FEED_ITEM", "ARTICLE"] as const;
export const REPORT_STATUSES = ["OPEN", "IN_PROGRESS", "RESOLVED", "DISMISSED"] as const;
export const REPORT_ENTITY_TYPES = ["LISTING", "FEED_ITEM", "ARTICLE", "MEDIA_ASSET", "REVIEW", "MESSAGE", "USER"] as const;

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
] as const;
export const NOTIFICATION_STATUSES = ["UNREAD", "READ"] as const;

export const ORDER_STATUSES = ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"] as const;
export const PAYMENT_STATUSES = ["UNPAID", "PAID", "FAILED", "REFUNDED"] as const;
export const PRODUCT_TYPES = ["SIMPLE", "VARIANT", "BUNDLE"] as const;
export const TRANSACTION_TYPES = ["DEPOSIT", "WITHDRAW", "PURCHASE", "REFUND", "ADJUSTMENT"] as const;
export const TRANSACTION_STATUSES = ["PENDING", "COMPLETED", "FAILED", "CANCELLED"] as const;
export const DEVICE_PLATFORMS = ["android", "ios", "web"] as const;
export const AUDIT_LOG_CATEGORIES = ["AUTH", "LISTING", "MESSAGE", "ADMIN", "SYSTEM"] as const;

export const PRICE_UNITS = ["KG", "TON", "UNIT", "BOX", "BUNCH"] as const;
export const MARKET_PRICE_SOURCES = ["MANUAL", "IMPORT", "SYSTEM"] as const;

export const SEARCH_EVENT_RESOURCES = ["listings", "classified", "equipment", "feed", "articles", "market_prices"] as const;

/** Entities that can be tracked in analytics (views, clicks, etc.). */
export const TRACKABLE_ENTITY_TYPES = [
  "CLASSIFIED",
  "OWNER_PRODUCT",
  "PRODUCT",
  "VENDOR",
  "FEED_ITEM",
  "ARTICLE",
  "EVENT",
  "SERVICE_REQUEST",
  "MARKET_HUB",
] as const;

/** @deprecated Use TRACKABLE_ENTITY_TYPES */
export const ENTITY_VIEW_TYPES = TRACKABLE_ENTITY_TYPES;

export const TRACK_EVENT_TYPES = ["VIEW", "IMPRESSION", "CLICK", "CONTACT", "SHARE", "SAVE"] as const;
export const ANALYTICS_PLATFORMS = ["web", "android", "ios", "unknown"] as const;

export const USER_LEGACY_SOURCES = ["MAIN"] as const;

// ─── Videos (Arvan Cloud VOD) ────────────────────────────────────────────────
export const VIDEO_STATUSES = ["pending_upload", "uploading", "converting", "ready", "failed"] as const;
export const VIDEO_ENTITY_TYPES = ["NONE", "CLASSIFIED", "OWNER_PRODUCT"] as const;
