import {
  bigint,
  boolean,
  char,
  date,
  decimal,
  foreignKey,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  tinyint,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

import {
  APPROVAL_STATUSES,
  AUDIT_LOG_CATEGORIES,
  ARTICLE_KINDS,
  CATEGORY_DOMAINS,
  TAG_SCOPES,
  TAG_DISPLAY_STYLES,
  CONTENT_ENTITY_TYPES,
  CONTENT_STATUSES,
  CONVERSATION_CONTEXT_TYPES,
  CONVERSATION_KINDS,
  CONVERSATION_MEMBER_ROLES,
  CONVERSATION_MESSAGE_KINDS,
  CONVERSATION_NOTIFICATION_LEVELS,
  DEVICE_PLATFORMS,
  ANALYTICS_PLATFORMS,
  TRACKABLE_ENTITY_TYPES,
  TRACK_EVENT_TYPES,
  EQUIPMENT_SERVICE_QUOTE_STATUSES,
  EQUIPMENT_SERVICE_REQUEST_STATUSES,
  EQUIPMENT_SERVICE_ORDER_STATUSES,
  EQUIPMENT_TYPE_KINDS,
  EQUIPMENT_OFFERING_KINDS,
  EQUIPMENT_OFFERING_MODES,
  EQUIPMENT_OFFERING_STATUSES,
  EQUIPMENT_PRICING_BASES,
  EQUIPMENT_REQUEST_VISIBILITIES,
  EQUIPMENT_REQUEST_MODES,
  DRONE_OPERATION_TYPES,
  FEED_FORMATS,
  FOLLOW_STATUSES,
  LINK_TARGET_TYPES,
  LISTING_ENTITY_TYPES,
  LISTING_TYPES,
  MARKET_PRICE_SOURCES,
  MEDIA_KINDS,
  NOTIFICATION_STATUSES,
  NOTIFICATION_TYPES,
  PRICE_UNITS,
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  PRODUCT_TYPES,
  REPORT_ENTITY_TYPES,
  REPORT_STATUSES,
  ROLES,
  SAVE_ENTITY_TYPES,
  SEARCH_EVENT_RESOURCES,
  STATUSES,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  TRANSACTION_STATUSES,
  TRANSACTION_TYPES,
  GATEWAY_PROVIDERS,
  GATEWAY_PAYMENT_PURPOSES,
  GATEWAY_PAYMENT_STATUSES,
  GATEWAY_FULFILLMENT_STATUSES,
  USER_LEGACY_SOURCES,
  USER_RESPONSE_STATUSES,
  VIDEO_ENTITY_TYPES,
  VIDEO_STATUSES,
  BUSINESS_PROFILE_STATUSES,
  BUSINESS_KINDS,
  SUPPLIER_APPLICATION_STATUSES,
  SUPPLIER_APPLICATION_CATEGORIES,
  SUPPLIER_ROLES,
  SUPPLIER_ACTIVITY_SCOPES,
  INPUTS_SUPPLIER_CATEGORIES,
  INPUTS_SUPPLIER_ROLES,
  SUPPLIER_CAPACITY_PERIODS,
  SUPPLIER_PRODUCT_STATUSES,
  SUPPLIER_TRUST_VERIFICATION_STATUSES,
  SUPPLIER_TRUST_VERIFICATION_KINDS,
  SUPPLIER_SPECIALTY_REVIEW_STATUSES,
  PRODUCT_OFFER_STATUSES,
  MARKETPLACE_REQUEST_KINDS,
  MARKETPLACE_REQUEST_VISIBILITIES,
  MARKETPLACE_REQUEST_STATUSES,
  MARKETPLACE_REQUEST_DELIVERY_MODES,
  MARKETPLACE_REQUEST_PRICE_PREFERENCES,
  MARKETPLACE_PROPOSAL_STATUSES,
  MARKETPLACE_ORDER_STATUSES,
  OWNER_PRODUCT_PROCESS_STATUSES,
  OWNER_PRODUCT_WEIGHT_UNITS,
} from "@/config/schema/enums";
import {
  bigPk,
  createdAtCol,
  eventDateCol,
  intPk,
  publishableFeedIndexes,
  timestamps,
  updatedAtCol,
} from "@/config/schema/helpers";

/* core */
export const users = mysqlTable(
  "users",
  {
    id: bigPk(),
    firstName: varchar("first_name", { length: 100 }),
    lastName: varchar("last_name", { length: 100 }),
    phone: varchar("phone", { length: 20 }).notNull(),
    email: varchar("email", { length: 255 }),
    username: varchar("username", { length: 50 }),
    password: varchar("password", { length: 255 }),
    avatar: varchar("avatar", { length: 500 }).notNull().default("public/avatars/default.webp"),
    role: mysqlEnum("role", ROLES).notNull().default("CUSTOMER"),
    status: mysqlEnum("status", STATUSES).notNull().default("ACTIVE"),
    isVerified: boolean("is_verified").notNull().default(false),
    isBanned: boolean("is_banned").notNull().default(false),
    banReason: text("ban_reason"),
    banExpiry: timestamp("ban_expiry", { fsp: 3, mode: "date" }),
    bannedAt: timestamp("banned_at", { fsp: 3, mode: "date" }),
    responseStatus: mysqlEnum("response_status", USER_RESPONSE_STATUSES).notNull().default("AVAILABLE"),
    smsNotificationsEnabled: boolean("sms_notifications_enabled").notNull().default(true),
    otpCode: varchar("otp_code", { length: 10 }),
    otpExpiry: timestamp("otp_expiry", { fsp: 3, mode: "date" }),
    otpTryCount: int("otp_try_count").notNull().default(0),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("uk_users_phone").on(t.phone),
    uniqueIndex("uk_users_username").on(t.username),
    index("ix_users_role").on(t.role),
    index("ix_users_status_deleted").on(t.status, t.deletedAt),
    index("ix_users_created_at").on(t.createdAt),
    index("ix_users_email").on(t.email),
  ],
);

/** Maps imported legacy user ids (e.g. old main) to new bigint user ids. */
export const userLegacyIds = mysqlTable(
  "user_legacy_ids",
  {
    userId: bigint("user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    source: mysqlEnum("source", USER_LEGACY_SOURCES).notNull(),
    legacyId: bigint("legacy_id", { mode: "number", unsigned: true }).notNull(),
    createdAt: createdAtCol(),
  },
  (t) => [
    primaryKey({ columns: [t.source, t.legacyId], name: "pk_user_legacy_ids" }),
    uniqueIndex("uk_user_legacy_ids_user_source").on(t.userId, t.source),
    index("ix_user_legacy_ids_legacy_id").on(t.legacyId),
  ],
);

export const tokens = mysqlTable(
  "tokens",
  {
    id: bigPk(),
    userId: bigint("user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    tokenHash: varchar("token_hash", { length: 128 }).notNull(),
    expiresAt: timestamp("expires_at", { fsp: 3, mode: "date" }).notNull(),
    revoked: boolean("revoked").notNull().default(false),
    userAgent: varchar("user_agent", { length: 500 }),
    ip: varchar("ip", { length: 45 }),
    createdAt: createdAtCol(),
    updatedAt: updatedAtCol(),
  },
  (t) => [
    uniqueIndex("uk_tokens_token_hash").on(t.tokenHash),
    index("ix_tokens_user_id").on(t.userId),
    index("ix_tokens_user_active").on(t.userId, t.revoked, t.expiresAt),
    index("ix_tokens_expires_at").on(t.expiresAt),
  ],
);

export const provinces = mysqlTable(
  "provinces",
  {
    id: intPk(),
    name: varchar("name", { length: 100 }).notNull(),
    slug: varchar("slug", { length: 100 }).notNull(),
    sortOrder: int("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("uk_provinces_slug").on(t.slug),
    index("ix_provinces_is_active").on(t.isActive),
    index("ix_provinces_sort_order").on(t.sortOrder),
  ],
);

export const cities = mysqlTable(
  "cities",
  {
    id: intPk(),
    provinceId: int("province_id", { unsigned: true })
      .notNull()
      .references(() => provinces.id, { onDelete: "restrict", onUpdate: "cascade" }),
    name: varchar("name", { length: 100 }).notNull(),
    slug: varchar("slug", { length: 100 }).notNull(),
    sortOrder: int("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("uk_cities_province_slug").on(t.provinceId, t.slug),
    index("ix_cities_province_id").on(t.provinceId),
    index("ix_cities_is_active").on(t.isActive),
    index("ix_cities_sort_order").on(t.sortOrder),
  ],
);

export const categories = mysqlTable(
  "categories",
  {
    id: intPk(),
    parentId: int("parent_id", { unsigned: true }),
    domain: mysqlEnum("domain", CATEGORY_DOMAINS).notNull().default("CLASSIFIED"),
    name: varchar("name", { length: 150 }).notNull(),
    slug: varchar("slug", { length: 150 }).notNull(),
    icon: varchar("icon", { length: 500 }),
    sortOrder: int("sort_order").notNull().default(0),
    status: mysqlEnum("status", STATUSES).notNull().default("ACTIVE"),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("uk_categories_domain_slug").on(t.domain, t.slug),
    index("ix_categories_parent_id").on(t.parentId),
    index("ix_categories_domain").on(t.domain),
  ],
);

/* main-owned listings */
export const classifiedListings = mysqlTable(
  "classified_listings",
  {
    id: bigPk(),
    userId: bigint("user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    provinceId: int("province_id", { unsigned: true }).references(() => provinces.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    cityId: int("city_id", { unsigned: true }).references(() => cities.id, { onDelete: "set null", onUpdate: "cascade" }),
    categoryId: int("category_id", { unsigned: true }).references(() => categories.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    listingType: mysqlEnum("listing_type", LISTING_TYPES).notNull().default("SALE"),
    price: decimal("price", { precision: 15, scale: 2 }),
    isFixedPrice: boolean("is_fixed_price").notNull().default(true),
    isNegotiable: boolean("is_negotiable").notNull().default(false),
    isExchangeable: boolean("is_exchangeable").notNull().default(false),
    discount: decimal("discount", { precision: 5, scale: 2 }),
    latitude: decimal("latitude", { precision: 10, scale: 7 }),
    longitude: decimal("longitude", { precision: 10, scale: 7 }),
    address: varchar("address", { length: 500 }),
    district: varchar("district", { length: 200 }),
    contactPhone: varchar("contact_phone", { length: 20 }),
    orderCode: varchar("order_code", { length: 12 }).notNull(),
    status: mysqlEnum("status", STATUSES).notNull().default("INACTIVE"),
    approvalStatus: mysqlEnum("approval_status", APPROVAL_STATUSES).notNull().default("PENDING"),
    approvalRejectReason: text("approval_reject_reason"),
    publishedAt: timestamp("published_at", { fsp: 3, mode: "date" }),
    /** Aval `first_message`: SMS already sent on admin create. Later edits are in-app only. */
    firstMessage: boolean("first_message").notNull().default(false),
    viewCount: int("view_count", { unsigned: true }).notNull().default(0),
    promotionTier: tinyint("promotion_tier", { unsigned: true }).notNull().default(0),
    promotionUntil: timestamp("promotion_until", { fsp: 3, mode: "date" }),
    promotionDiscountPercent: decimal("promotion_discount_percent", { precision: 5, scale: 2 }),
    /** Overlay badge slug chosen when promoting as special sale. */
    promotionStyleBadge: varchar("promotion_style_badge", { length: 64 }),
    ...timestamps(),
  },
  (t) => [
    index("ix_classified_listings_user_id").on(t.userId),
    index("ix_classified_listings_feed").on(t.status, t.approvalStatus, t.publishedAt),
    ...publishableFeedIndexes("classified_listings", t),
    index("ix_classified_listings_city_feed").on(t.cityId, t.status, t.approvalStatus, t.publishedAt),
    index("ix_classified_listings_category_feed").on(t.categoryId, t.status, t.approvalStatus),
    index("ix_classified_listings_created_at").on(t.createdAt),
    index("ix_classified_listings_promotion_feed").on(t.promotionTier, t.promotionUntil, t.publishedAt),
    uniqueIndex("uk_classified_listings_order_code").on(t.orderCode),
  ],
);

export const classifiedListingMedia = mysqlTable(
  "classified_listing_media",
  {
    id: bigPk(),
    listingId: bigint("listing_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => classifiedListings.id, { onDelete: "cascade", onUpdate: "cascade" }),
    filePath: varchar("file_path", { length: 512 }).notNull(),
    mediaKind: mysqlEnum("media_kind", MEDIA_KINDS).notNull().default("IMAGE"),
    sortOrder: int("sort_order").notNull().default(0),
    ...timestamps(),
  },
  (t) => [index("ix_clm_listing_sort").on(t.listingId, t.sortOrder)],
);

export const ownerProductRegistrations = mysqlTable(
  "owner_product_registrations",
  {
    id: bigPk(),
    userId: bigint("user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    categoryId: int("category_id", { unsigned: true }).references(() => categories.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    cityId: int("city_id", { unsigned: true }).references(() => cities.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    title: varchar("title", { length: 255 }),
    description: text("description"),
    phone: varchar("phone", { length: 20 }),
    orderCode: varchar("order_code", { length: 12 }).notNull(),
    businessId: bigint("business_id", { mode: "number", unsigned: true }),
    price: decimal("price", { precision: 18, scale: 2 }).notNull().default("0"),
    weight: decimal("weight", { precision: 12, scale: 3 }),
    weightUnit: mysqlEnum("weight_unit", OWNER_PRODUCT_WEIGHT_UNITS).notNull().default("KG"),
    latitude: decimal("latitude", { precision: 10, scale: 7 }),
    longitude: decimal("longitude", { precision: 10, scale: 7 }),
    address: varchar("address", { length: 500 }),
    district: varchar("district", { length: 200 }),
    plantedAt: timestamp("planted_at", { fsp: 3, mode: "date" }),
    harvestedAt: timestamp("harvested_at", { fsp: 3, mode: "date" }),
    processStatus: mysqlEnum("process_status", OWNER_PRODUCT_PROCESS_STATUSES),
    /** PRE_SALE only: 15–30 days until stock-inquiry display (default 15). */
    preSaleDays: tinyint("pre_sale_days", { unsigned: true }),
    isFixedPrice: boolean("is_fixed_price").notNull().default(true),
    isNegotiable: boolean("is_negotiable").notNull().default(false),
    isExchangeable: boolean("is_exchangeable").notNull().default(false),
    discount: decimal("discount", { precision: 5, scale: 2 }),
    publishedAt: timestamp("published_at", { fsp: 3, mode: "date" }),
    /** Aval `first_message`: SMS already sent on admin create. Later edits are in-app only. */
    firstMessage: boolean("first_message").notNull().default(false),
    viewCount: int("view_count", { unsigned: true }).notNull().default(0),
    status: mysqlEnum("status", STATUSES).notNull().default("INACTIVE"),
    approvalStatus: mysqlEnum("approval_status", APPROVAL_STATUSES).notNull().default("PENDING"),
    approvalRejectReason: text("approval_reject_reason"),
    promotionTier: tinyint("promotion_tier", { unsigned: true }).notNull().default(0),
    promotionUntil: timestamp("promotion_until", { fsp: 3, mode: "date" }),
    promotionDiscountPercent: decimal("promotion_discount_percent", { precision: 5, scale: 2 }),
    /** Overlay badge slug chosen when promoting as special sale. */
    promotionStyleBadge: varchar("promotion_style_badge", { length: 64 }),
    ...timestamps(),
  },
  (t) => [
    index("ix_opr_user_id").on(t.userId),
    index("ix_opr_city_id").on(t.cityId),
    index("ix_opr_business_id").on(t.businessId),
    index("ix_opr_published_at").on(t.publishedAt),
    ...publishableFeedIndexes("owner_product_registrations", t),
    index("ix_opr_category_feed").on(t.categoryId, t.status, t.approvalStatus),
    index("ix_opr_created_at").on(t.createdAt),
    index("ix_opr_promotion_feed").on(t.promotionTier, t.promotionUntil, t.publishedAt),
    index("ix_opr_process_status").on(t.processStatus, t.harvestedAt),
    uniqueIndex("uk_opr_order_code").on(t.orderCode),
  ],
);

export const ownerProductRegistrationMedia = mysqlTable(
  "owner_product_registration_media",
  {
    id: bigPk(),
    registrationId: bigint("registration_id", { mode: "number", unsigned: true }).notNull(),
    filePath: varchar("file_path", { length: 512 }).notNull(),
    mediaKind: mysqlEnum("media_kind", MEDIA_KINDS).notNull().default("IMAGE"),
    sortOrder: int("sort_order").notNull().default(0),
    ...timestamps(),
  },
  (t) => [
    index("ix_oprm_registration_sort").on(t.registrationId, t.sortOrder),
    // Auto-generated name exceeds MySQL's 64-char identifier limit.
    foreignKey({
      columns: [t.registrationId],
      foreignColumns: [ownerProductRegistrations.id],
      name: "fk_oprm_registration",
    })
      .onDelete("cascade")
      .onUpdate("cascade"),
  ],
);

export const listingReviews = mysqlTable(
  "listing_reviews",
  {
    id: bigPk(),
    entityType: mysqlEnum("entity_type", LISTING_ENTITY_TYPES).notNull(),
    entityId: bigint("entity_id", { mode: "number", unsigned: true }).notNull(),
    userId: bigint("user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    score: tinyint("score", { unsigned: true }),
    body: text("body").notNull(),
    replyToId: bigint("reply_to_id", { mode: "number", unsigned: true }),
    approvalStatus: mysqlEnum("approval_status", APPROVAL_STATUSES).notNull().default("PENDING"),
    ...timestamps(),
  },
  (t) => [
    index("ix_listing_reviews_entity").on(t.entityType, t.entityId, t.createdAt),
    index("ix_listing_reviews_user_id").on(t.userId),
    index("ix_listing_reviews_reply_to").on(t.replyToId),
    index("ix_listing_reviews_approval").on(t.approvalStatus, t.createdAt),
  ],
);

/* equipment */
export const equipmentTypes = mysqlTable(
  "equipment_types",
  {
    id: intPk(),
    kind: mysqlEnum("kind", EQUIPMENT_TYPE_KINDS).notNull(),
    name: varchar("name", { length: 100 }).notNull(),
    slug: varchar("slug", { length: 100 }).notNull(),
    categoryId: int("category_id", { unsigned: true }).references(() => categories.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    sortOrder: int("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps(),
  },
  (t) => [uniqueIndex("uk_equipment_types_slug").on(t.slug)],
);

export const equipmentServiceRequests = mysqlTable(
  "equipment_service_requests",
  {
    id: bigPk(),
    userId: bigint("user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    equipmentTypeId: int("equipment_type_id", { unsigned: true }),
    equipmentKind: mysqlEnum("equipment_kind", EQUIPMENT_OFFERING_KINDS).notNull().default("DRONE"),
    visibility: mysqlEnum("visibility", EQUIPMENT_REQUEST_VISIBILITIES).notNull().default("OPEN_BID"),
    mode: mysqlEnum("mode", EQUIPMENT_REQUEST_MODES).notNull().default("SERVICE"),
    targetBusinessId: bigint("target_business_id", { mode: "number", unsigned: true }),
    targetOfferingId: bigint("target_offering_id", { mode: "number", unsigned: true }),
    provinceId: int("province_id", { unsigned: true }).references(() => provinces.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    cityId: int("city_id", { unsigned: true }).references(() => cities.id, { onDelete: "set null", onUpdate: "cascade" }),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    latitude: decimal("latitude", { precision: 10, scale: 7 }),
    longitude: decimal("longitude", { precision: 10, scale: 7 }),
    radiusKm: decimal("radius_km", { precision: 8, scale: 2 }),
    acreageHectares: decimal("acreage_hectares", { precision: 12, scale: 2 }),
    crop: varchar("crop", { length: 120 }),
    operationType: mysqlEnum("operation_type", DRONE_OPERATION_TYPES),
    rentalDays: int("rental_days", { unsigned: true }),
    requiresOperator: boolean("requires_operator").notNull().default(true),
    neededFrom: date("needed_from"),
    neededTo: date("needed_to"),
    status: mysqlEnum("status", EQUIPMENT_SERVICE_REQUEST_STATUSES).notNull().default("OPEN"),
    ...timestamps(),
  },
  (t) => [
    index("ix_esr_user_id").on(t.userId),
    index("ix_esr_status").on(t.status),
    index("ix_esr_kind_status").on(t.equipmentKind, t.status),
    index("ix_esr_target_business").on(t.targetBusinessId),
    index("ix_esr_coords").on(t.latitude, t.longitude),
    // Auto-generated name exceeds MySQL's 64-char identifier limit.
    foreignKey({
      columns: [t.equipmentTypeId],
      foreignColumns: [equipmentTypes.id],
      name: "fk_esr_equipment_type",
    }).onUpdate("cascade"),
  ],
);

export const equipmentServiceQuotes = mysqlTable(
  "equipment_service_quotes",
  {
    id: bigPk(),
    requestId: bigint("request_id", { mode: "number", unsigned: true }).notNull(),
    providerUserId: bigint("provider_user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    businessId: bigint("business_id", { mode: "number", unsigned: true }),
    offeringId: bigint("offering_id", { mode: "number", unsigned: true }),
    quotedPrice: decimal("quoted_price", { precision: 15, scale: 2 }).notNull(),
    message: varchar("message", { length: 500 }),
    status: mysqlEnum("status", EQUIPMENT_SERVICE_QUOTE_STATUSES).notNull().default("PENDING"),
    ...timestamps(),
  },
  (t) => [
    index("ix_esq_request_id").on(t.requestId),
    index("ix_esq_provider_user_id").on(t.providerUserId),
    index("ix_esq_business_id").on(t.businessId),
    // Auto-generated name exceeds MySQL's 64-char identifier limit.
    foreignKey({
      columns: [t.requestId],
      foreignColumns: [equipmentServiceRequests.id],
      name: "fk_esq_request",
    })
      .onDelete("cascade")
      .onUpdate("cascade"),
  ],
);

export const equipmentServiceOrders = mysqlTable(
  "equipment_service_orders",
  {
    id: bigPk(),
    requestId: bigint("request_id", { mode: "number", unsigned: true }).notNull(),
    quoteId: bigint("quote_id", { mode: "number", unsigned: true }).notNull(),
    businessId: bigint("business_id", { mode: "number", unsigned: true }).notNull(),
    requesterUserId: bigint("requester_user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    providerUserId: bigint("provider_user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    agreedPrice: decimal("agreed_price", { precision: 15, scale: 2 }).notNull(),
    status: mysqlEnum("status", EQUIPMENT_SERVICE_ORDER_STATUSES).notNull().default("PENDING"),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("uk_eso_request").on(t.requestId),
    uniqueIndex("uk_eso_quote").on(t.quoteId),
    index("ix_eso_business").on(t.businessId, t.status),
    index("ix_eso_requester").on(t.requesterUserId, t.status),
    index("ix_eso_provider").on(t.providerUserId, t.status),
    foreignKey({
      columns: [t.requestId],
      foreignColumns: [equipmentServiceRequests.id],
      name: "fk_eso_request",
    })
      .onDelete("restrict")
      .onUpdate("cascade"),
    foreignKey({
      columns: [t.quoteId],
      foreignColumns: [equipmentServiceQuotes.id],
      name: "fk_eso_quote",
    })
      .onDelete("restrict")
      .onUpdate("cascade"),
    foreignKey({
      columns: [t.businessId],
      foreignColumns: [businessProfiles.id],
      name: "fk_eso_business",
    })
      .onDelete("restrict")
      .onUpdate("cascade"),
  ],
);

export const listingEquipmentProfiles = mysqlTable(
  "listing_equipment_profiles",
  {
    id: bigPk(),
    entityType: mysqlEnum("entity_type", LISTING_ENTITY_TYPES).notNull(),
    entityId: bigint("entity_id", { mode: "number", unsigned: true }).notNull(),
    equipmentKind: mysqlEnum("equipment_kind", EQUIPMENT_TYPE_KINDS).notNull(),
    brand: varchar("brand", { length: 100 }),
    model: varchar("model", { length: 100 }),
    manufactureYear: smallint("manufacture_year", { unsigned: true }),
    operatingHours: int("operating_hours", { unsigned: true }),
    horsepower: int("horsepower", { unsigned: true }),
    droneFlightHours: int("drone_flight_hours", { unsigned: true }),
    payloadKg: int("payload_kg", { unsigned: true }),
    metadata: json("metadata"),
    ...timestamps(),
  },
  (t) => [uniqueIndex("uk_listing_equipment_profiles_entity").on(t.entityType, t.entityId)],
);

/* feed + article */
export const feedItems = mysqlTable(
  "feed_items",
  {
    id: bigPk(),
    authorUserId: bigint("author_user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    categoryId: int("category_id", { unsigned: true })
      .notNull()
      .references(() => categories.id, { onUpdate: "cascade" }),
    format: mysqlEnum("format", FEED_FORMATS).notNull().default("STORY"),
    title: varchar("title", { length: 255 }).notNull(),
    summary: text("summary"),
    coverImagePath: varchar("cover_image_path", { length: 512 }),
    ctaUrl: varchar("cta_url", { length: 500 }),
    status: mysqlEnum("status", STATUSES).notNull().default("INACTIVE"),
    approvalStatus: mysqlEnum("approval_status", APPROVAL_STATUSES).notNull().default("PENDING"),
    publishedAt: timestamp("published_at", { fsp: 3, mode: "date" }),
    viewCount: int("view_count", { unsigned: true }).notNull().default(0),
    featuredSortOrder: int("featured_sort_order").notNull().default(0),
    ...timestamps(),
  },
  (t) => [
    index("ix_feed_items_feed").on(t.status, t.approvalStatus, t.publishedAt),
    ...publishableFeedIndexes("feed_items", t),
    index("ix_feed_items_author_id").on(t.authorUserId),
    index("ix_feed_items_category_id").on(t.categoryId),
  ],
);

export const feedItemFrames = mysqlTable(
  "feed_item_frames",
  {
    id: bigPk(),
    feedItemId: bigint("feed_item_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => feedItems.id, { onDelete: "cascade", onUpdate: "cascade" }),
    title: varchar("title", { length: 255 }),
    body: text("body"),
    mediaPath: varchar("media_path", { length: 512 }),
    mediaKind: mysqlEnum("media_kind", MEDIA_KINDS),
    durationSeconds: int("duration_seconds", { unsigned: true }),
    linkUrl: varchar("link_url", { length: 500 }),
    linkTargetType: mysqlEnum("link_target_type", LINK_TARGET_TYPES),
    linkTargetId: bigint("link_target_id", { mode: "number", unsigned: true }),
    sortOrder: int("sort_order").notNull().default(0),
    ...timestamps(),
  },
  (t) => [index("ix_feed_item_frames_feed_sort").on(t.feedItemId, t.sortOrder)],
);

export const articles = mysqlTable(
  "articles",
  {
    id: bigPk(),
    authorUserId: bigint("author_user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    kind: mysqlEnum("kind", ARTICLE_KINDS).notNull().default("ARTICLE"),
    title: varchar("title", { length: 255 }).notNull(),
    slug: varchar("slug", { length: 255 }).notNull(),
    excerpt: text("excerpt"),
    body: text("body"),
    coverImagePath: varchar("cover_image_path", { length: 512 }),
    status: mysqlEnum("status", CONTENT_STATUSES).notNull().default("DRAFT"),
    approvalStatus: mysqlEnum("approval_status", APPROVAL_STATUSES).notNull().default("PENDING"),
    publishedAt: timestamp("published_at", { fsp: 3, mode: "date" }),
    viewCount: int("view_count", { unsigned: true }).notNull().default(0),
    blogPriority: tinyint("blog_priority", { unsigned: true }),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("uk_articles_slug").on(t.slug),
    ...publishableFeedIndexes("articles", t),
    index("ix_articles_author_id").on(t.authorUserId),
    index("ix_articles_kind_feed").on(t.kind, t.publishedAt),
    index("ix_articles_blog_priority").on(t.blogPriority),
  ],
);

export const promotionStyleBadges = mysqlTable(
  "promotion_style_badges",
  {
    id: intPk(),
    slug: varchar("slug", { length: 64 }).notNull(),
    label: varchar("label", { length: 255 }).notNull(),
    iconKey: varchar("icon_key", { length: 64 }).notNull().default("Star"),
    className: varchar("class_name", { length: 255 }).notNull().default("bg-purple-700 text-white"),
    sortOrder: int("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: createdAtCol(),
    updatedAt: updatedAtCol(),
  },
  (t) => [
    uniqueIndex("uk_promotion_style_badges_slug").on(t.slug),
    index("ix_promotion_style_badges_active_sort").on(t.isActive, t.sortOrder),
  ],
);

export const tags = mysqlTable(
  "tags",
  {
    id: bigPk(),
    name: varchar("name", { length: 255 }).notNull(),
    slug: varchar("slug", { length: 255 }).notNull(),
    scope: mysqlEnum("scope", TAG_SCOPES).notNull().default("CONTENT"),
    /** Mosaic tile: AUTO | BOLD (large) | NORMAL (square) | BANNER (full-width). */
    displayStyle: mysqlEnum("display_style", TAG_DISPLAY_STYLES).notNull().default("AUTO"),
    /** Convenience flag mirrored with displayStyle=BOLD for admin sorting/filters. */
    isBold: boolean("is_bold").notNull().default(false),
    /** Higher values appear earlier on /blog mosaic. */
    sortOrder: int("sort_order").notNull().default(0),
    /** Optional mosaic center icon (uploaded image path). */
    icon: varchar("icon", { length: 500 }),
    createdAt: createdAtCol(),
  },
  (t) => [
    uniqueIndex("uk_tags_slug_scope").on(t.slug, t.scope),
    index("ix_tags_scope_name").on(t.scope, t.name),
    index("ix_tags_scope_sort").on(t.scope, t.sortOrder),
  ],
);
export const articleTags = mysqlTable(
  "article_tags",
  {
    articleId: bigint("article_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => articles.id, { onDelete: "cascade", onUpdate: "cascade" }),
    tagId: bigint("tag_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => tags.id, { onDelete: "cascade", onUpdate: "cascade" }),
    createdAt: createdAtCol(),
  },
  (t) => [primaryKey({ columns: [t.articleId, t.tagId], name: "pk_article_tags" }), index("ix_article_tags_tag_id").on(t.tagId)],
);

export const contentReactions = mysqlTable(
  "content_reactions",
  {
    id: bigPk(),
    entityType: mysqlEnum("entity_type", CONTENT_ENTITY_TYPES).notNull(),
    entityId: bigint("entity_id", { mode: "number", unsigned: true }).notNull(),
    userId: bigint("user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    reactionType: varchar("reaction_type", { length: 32 }).notNull().default("LIKE"),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("uk_content_reactions_user_entity").on(t.userId, t.entityType, t.entityId),
    index("ix_content_reactions_entity").on(t.entityType, t.entityId),
  ],
);

export const contentComments = mysqlTable(
  "content_comments",
  {
    id: bigPk(),
    entityType: mysqlEnum("entity_type", CONTENT_ENTITY_TYPES).notNull(),
    entityId: bigint("entity_id", { mode: "number", unsigned: true }).notNull(),
    userId: bigint("user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    body: text("body").notNull(),
    approvalStatus: mysqlEnum("approval_status", APPROVAL_STATUSES).notNull().default("PENDING"),
    replyToId: bigint("reply_to_id", { mode: "number", unsigned: true }),
    ...timestamps(),
  },
  (t) => [
    index("ix_content_comments_entity").on(t.entityType, t.entityId, t.createdAt),
    index("ix_content_comments_user_id").on(t.userId),
    index("ix_content_comments_approval").on(t.approvalStatus, t.createdAt),
  ],
);

/* communication + engagement */
export const conversations = mysqlTable(
  "conversations",
  {
    id: bigPk(),
    publicId: char("public_id", { length: 36 }).notNull(),
    kind: mysqlEnum("kind", CONVERSATION_KINDS).notNull().default("DIRECT"),
    title: varchar("title", { length: 255 }),
    avatarPath: varchar("avatar_path", { length: 512 }),
    contextType: mysqlEnum("context_type", CONVERSATION_CONTEXT_TYPES).notNull().default("NONE"),
    contextId: bigint("context_id", { mode: "number", unsigned: true }),
    createdByUserId: bigint("created_by_user_id", { mode: "number", unsigned: true }).references(() => users.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    lastMessageId: bigint("last_message_id", { mode: "number", unsigned: true }),
    lastMessageAt: timestamp("last_message_at", { fsp: 3, mode: "date" }),
    lastMessagePreview: varchar("last_message_preview", { length: 255 }),
    memberCount: int("member_count", { unsigned: true }).notNull().default(0),
    messageCount: bigint("message_count", { mode: "number", unsigned: true }).notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: createdAtCol(),
    updatedAt: updatedAtCol(),
    archivedAt: timestamp("archived_at", { fsp: 3, mode: "date" }),
  },
  (t) => [
    uniqueIndex("uk_conversations_public_id").on(t.publicId),
    index("ix_conversations_last_message_at").on(t.lastMessageAt),
    index("ix_conversations_created_by").on(t.createdByUserId),
    index("ix_conversations_context").on(t.contextType, t.contextId),
  ],
);

export const conversationMembers = mysqlTable(
  "conversation_members",
  {
    conversationId: bigint("conversation_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade", onUpdate: "cascade" }),
    userId: bigint("user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    role: mysqlEnum("role", CONVERSATION_MEMBER_ROLES).notNull().default("MEMBER"),
    lastReadMessageId: bigint("last_read_message_id", { mode: "number", unsigned: true }),
    lastReadAt: timestamp("last_read_at", { fsp: 3, mode: "date" }),
    unreadCount: int("unread_count", { unsigned: true }).notNull().default(0),
    notificationLevel: mysqlEnum("notification_level", CONVERSATION_NOTIFICATION_LEVELS).notNull().default("ALL"),
    isPinned: boolean("is_pinned").notNull().default(false),
    isHidden: boolean("is_hidden").notNull().default(false),
    hiddenAt: timestamp("hidden_at", { fsp: 3, mode: "date" }),
    mutedUntil: timestamp("muted_until", { fsp: 3, mode: "date" }),
    joinedAt: createdAtCol(),
    leftAt: timestamp("left_at", { fsp: 3, mode: "date" }),
    updatedAt: updatedAtCol(),
  },
  (t) => [
    primaryKey({ columns: [t.conversationId, t.userId], name: "pk_conversation_members" }),
    index("ix_conversation_members_user_inbox").on(t.userId, t.updatedAt),
    index("ix_conversation_members_user_unread").on(t.userId, t.unreadCount),
  ],
);

export const conversationMessages = mysqlTable(
  "conversation_messages",
  {
    id: bigPk(),
    conversationId: bigint("conversation_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade", onUpdate: "cascade" }),
    senderUserId: bigint("sender_user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "restrict", onUpdate: "cascade" }),
    kind: mysqlEnum("kind", CONVERSATION_MESSAGE_KINDS).notNull().default("TEXT"),
    body: text("body"),
    metadata: json("metadata"),
    replyToId: bigint("reply_to_id", { mode: "number", unsigned: true }),
    clientMessageId: varchar("client_message_id", { length: 36 }),
    editedAt: timestamp("edited_at", { fsp: 3, mode: "date" }),
    deletedAt: timestamp("deleted_at", { fsp: 3, mode: "date" }),
    createdAt: createdAtCol(),
  },
  (t) => [
    index("ix_conversation_messages_thread").on(t.conversationId, t.createdAt),
    index("ix_conversation_messages_thread_id").on(t.conversationId, t.id),
    index("ix_conversation_messages_sender").on(t.senderUserId, t.createdAt),
  ],
);

export const userSavedItems = mysqlTable(
  "user_saved_items",
  {
    id: bigPk(),
    userId: bigint("user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    entityType: mysqlEnum("entity_type", SAVE_ENTITY_TYPES).notNull(),
    entityId: bigint("entity_id", { mode: "number", unsigned: true }).notNull(),
    createdAt: createdAtCol(),
  },
  (t) => [
    uniqueIndex("uk_user_saved_items").on(t.userId, t.entityType, t.entityId),
    index("ix_user_saved_items_entity").on(t.entityType, t.entityId),
  ],
);

export const follows = mysqlTable(
  "follows",
  {
    id: bigPk(),
    followerId: bigint("follower_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    followingId: bigint("following_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    status: mysqlEnum("status", FOLLOW_STATUSES).notNull().default("PENDING"),
    createdAt: createdAtCol(),
    updatedAt: updatedAtCol(),
  },
  (t) => [
    uniqueIndex("uk_follows_follower_following").on(t.followerId, t.followingId),
    index("ix_follows_following_id").on(t.followingId, t.status),
  ],
);

/* commerce */
export const vendors = mysqlTable(
  "vendors",
  {
    id: bigPk(),
    userId: bigint("user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    name: varchar("name", { length: 255 }).notNull(),
    slug: varchar("slug", { length: 255 }).notNull(),
    description: text("description"),
    cityId: int("city_id", { unsigned: true }).references(() => cities.id, { onDelete: "set null", onUpdate: "cascade" }),
    address: varchar("address", { length: 500 }),
    isVerified: boolean("is_verified").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("uk_vendors_slug").on(t.slug),
    index("ix_vendors_user_id").on(t.userId),
    index("ix_vendors_city_id").on(t.cityId),
  ],
);

export const vendorMedia = mysqlTable(
  "vendor_media",
  {
    id: bigPk(),
    vendorId: bigint("vendor_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => vendors.id, { onDelete: "cascade", onUpdate: "cascade" }),
    filePath: varchar("file_path", { length: 512 }).notNull(),
    mediaKind: mysqlEnum("media_kind", MEDIA_KINDS).notNull().default("IMAGE"),
    sortOrder: int("sort_order").notNull().default(0),
    isPrimary: boolean("is_primary").notNull().default(false),
    ...timestamps(),
  },
  (t) => [index("ix_vendor_media_vendor_sort").on(t.vendorId, t.sortOrder)],
);

export const products = mysqlTable(
  "products",
  {
    id: bigPk(),
    vendorId: bigint("vendor_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => vendors.id, { onDelete: "cascade", onUpdate: "cascade" }),
    categoryId: int("category_id", { unsigned: true }).references(() => categories.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    parentId: bigint("parent_id", { mode: "number", unsigned: true }),
    name: varchar("name", { length: 255 }).notNull(),
    slug: varchar("slug", { length: 255 }).notNull(),
    sku: varchar("sku", { length: 100 }),
    type: mysqlEnum("type", PRODUCT_TYPES).notNull().default("SIMPLE"),
    status: mysqlEnum("status", STATUSES).notNull().default("ACTIVE"),
    description: text("description"),
    price: decimal("price", { precision: 12, scale: 2 }).notNull().default("0"),
    stockQuantity: int("stock_quantity").notNull().default(0),
    isInfiniteStock: boolean("is_infinite_stock").notNull().default(false),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("uk_products_slug").on(t.slug),
    uniqueIndex("uk_products_vendor_sku").on(t.vendorId, t.sku),
    index("ix_products_vendor_id").on(t.vendorId),
    index("ix_products_category_id").on(t.categoryId),
    index("ix_products_status").on(t.status),
  ],
);

export const productMedia = mysqlTable(
  "product_media",
  {
    id: bigPk(),
    productId: bigint("product_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => products.id, { onDelete: "cascade", onUpdate: "cascade" }),
    filePath: varchar("file_path", { length: 512 }).notNull(),
    mediaKind: mysqlEnum("media_kind", MEDIA_KINDS).notNull().default("IMAGE"),
    sortOrder: int("sort_order").notNull().default(0),
    isPrimary: boolean("is_primary").notNull().default(false),
    ...timestamps(),
  },
  (t) => [index("ix_product_media_product_sort").on(t.productId, t.sortOrder)],
);

export const orders = mysqlTable(
  "orders",
  {
    id: bigPk(),
    buyerUserId: bigint("buyer_user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    vendorId: bigint("vendor_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => vendors.id, { onDelete: "cascade", onUpdate: "cascade" }),
    cityId: int("city_id", { unsigned: true }).references(() => cities.id, { onDelete: "set null", onUpdate: "cascade" }),
    status: mysqlEnum("status", ORDER_STATUSES).notNull().default("PENDING"),
    paymentStatus: mysqlEnum("payment_status", PAYMENT_STATUSES).notNull().default("UNPAID"),
    subtotalAmount: decimal("subtotal_amount", { precision: 14, scale: 2 }).notNull().default("0"),
    discountAmount: decimal("discount_amount", { precision: 14, scale: 2 }).notNull().default("0"),
    shippingAmount: decimal("shipping_amount", { precision: 14, scale: 2 }).notNull().default("0"),
    totalAmount: decimal("total_amount", { precision: 14, scale: 2 }).notNull().default("0"),
    trackingCode: varchar("tracking_code", { length: 100 }),
    paymentRefCode: varchar("payment_ref_code", { length: 100 }),
    paidAt: timestamp("paid_at", { fsp: 3, mode: "date" }),
    ...timestamps(),
  },
  (t) => [
    index("ix_orders_buyer_id").on(t.buyerUserId),
    index("ix_orders_vendor_id").on(t.vendorId),
    index("ix_orders_status").on(t.status, t.paymentStatus),
    index("ix_orders_created_at").on(t.createdAt),
  ],
);

export const orderItems = mysqlTable(
  "order_items",
  {
    id: bigPk(),
    orderId: bigint("order_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => orders.id, { onDelete: "cascade", onUpdate: "cascade" }),
    productId: bigint("product_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => products.id, { onDelete: "restrict", onUpdate: "cascade" }),
    quantity: int("quantity", { unsigned: true }).notNull().default(1),
    unitPrice: decimal("unit_price", { precision: 12, scale: 2 }).notNull().default("0"),
    totalPrice: decimal("total_price", { precision: 14, scale: 2 }).notNull().default("0"),
    ...timestamps(),
  },
  (t) => [index("ix_order_items_order_id").on(t.orderId), index("ix_order_items_product_id").on(t.productId)],
);

export const wallets = mysqlTable(
  "wallets",
  {
    id: bigPk(),
    userId: bigint("user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    balance: decimal("balance", { precision: 14, scale: 2 }).notNull().default("0"),
    currencyCode: char("currency_code", { length: 3 }).notNull().default("IRR"),
    isLocked: boolean("is_locked").notNull().default(false),
    ...timestamps(),
  },
  (t) => [uniqueIndex("uk_wallets_user_id").on(t.userId)],
);

export const walletTransactions = mysqlTable(
  "wallet_transactions",
  {
    id: bigPk(),
    walletId: bigint("wallet_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => wallets.id, { onDelete: "cascade", onUpdate: "cascade" }),
    orderId: bigint("order_id", { mode: "number", unsigned: true }).references(() => orders.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    type: mysqlEnum("type", TRANSACTION_TYPES).notNull(),
    status: mysqlEnum("status", TRANSACTION_STATUSES).notNull().default("PENDING"),
    amount: decimal("amount", { precision: 14, scale: 2 }).notNull(),
    balanceAfter: decimal("balance_after", { precision: 14, scale: 2 }),
    referenceCode: varchar("reference_code", { length: 100 }),
    description: text("description"),
    processedAt: timestamp("processed_at", { fsp: 3, mode: "date" }),
    ...timestamps(),
  },
  (t) => [
    index("ix_wallet_transactions_wallet_id").on(t.walletId),
    index("ix_wallet_transactions_order_id").on(t.orderId),
    index("ix_wallet_transactions_type_status").on(t.type, t.status),
    index("ix_wallet_transactions_created_at").on(t.createdAt),
  ],
);

/** SEP / Shaparak payment intents. Opaque publicId is ResNum — never encode type/id/price in it. */
export const payments = mysqlTable(
  "payments",
  {
    id: bigPk(),
    publicId: char("public_id", { length: 36 }).notNull(),
    userId: bigint("user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "restrict", onUpdate: "cascade" }),
    purpose: mysqlEnum("purpose", GATEWAY_PAYMENT_PURPOSES).notNull(),
    status: mysqlEnum("status", GATEWAY_PAYMENT_STATUSES).notNull().default("PENDING"),
    fulfillmentStatus: mysqlEnum("fulfillment_status", GATEWAY_FULFILLMENT_STATUSES).notNull().default("PENDING"),
    gateway: mysqlEnum("gateway", GATEWAY_PROVIDERS).notNull().default("SEP"),
    amount: decimal("amount", { precision: 14, scale: 2 }).notNull(),
    currencyCode: char("currency_code", { length: 3 }).notNull().default("IRR"),
    resNum: varchar("res_num", { length: 64 }).notNull(),
    refNum: varchar("ref_num", { length: 64 }),
    rrn: varchar("rrn", { length: 64 }),
    traceNo: varchar("trace_no", { length: 64 }),
    token: varchar("token", { length: 255 }),
    metadata: json("metadata"),
    failureReason: varchar("failure_reason", { length: 500 }),
    expiresAt: timestamp("expires_at", { fsp: 3, mode: "date" }),
    paidAt: timestamp("paid_at", { fsp: 3, mode: "date" }),
    fulfilledAt: timestamp("fulfilled_at", { fsp: 3, mode: "date" }),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("uk_payments_public_id").on(t.publicId),
    uniqueIndex("uk_payments_res_num").on(t.resNum),
    uniqueIndex("uk_payments_ref_num").on(t.refNum),
    index("ix_payments_user_status").on(t.userId, t.status),
    index("ix_payments_created_at").on(t.createdAt),
  ],
);

/* Videos hosted on Arvan Cloud VOD (transcoding + HLS delivery offloaded). */
export const videos = mysqlTable(
  "videos",
  {
    id: bigPk(),
    publicId: char("public_id", { length: 36 }).notNull(),
    userId: bigint("user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    title: varchar("title", { length: 255 }),
    description: text("description"),
    entityType: mysqlEnum("entity_type", VIDEO_ENTITY_TYPES).notNull().default("NONE"),
    entityId: bigint("entity_id", { mode: "number", unsigned: true }),
    status: mysqlEnum("status", VIDEO_STATUSES).notNull().default("pending_upload"),
    /** Random token that authorizes the resumable-upload proxy (revocable, short-lived). */
    uploadToken: char("upload_token", { length: 36 }).notNull(),
    /** Arvan identifiers kept for streaming + later deletion / bulk cleanup. */
    arvanChannelId: varchar("arvan_channel_id", { length: 128 }).notNull(),
    arvanFileId: varchar("arvan_file_id", { length: 255 }),
    arvanVideoId: varchar("arvan_video_id", { length: 128 }),
    /** Arvan TUS upload URL (the resumable-upload proxy forwards chunks here). */
    arvanUploadUrl: varchar("arvan_upload_url", { length: 1024 }),
    playerUrl: varchar("player_url", { length: 1024 }),
    hlsUrl: varchar("hls_url", { length: 1024 }),
    mp4Url: varchar("mp4_url", { length: 1024 }),
    thumbnailUrl: varchar("thumbnail_url", { length: 1024 }),
    durationSec: int("duration_sec", { unsigned: true }),
    sizeBytes: bigint("size_bytes", { mode: "number", unsigned: true }),
    publishedAt: timestamp("published_at", { fsp: 3, mode: "date" }),
    viewCount: int("view_count", { unsigned: true }).notNull().default(0),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("uk_videos_public_id").on(t.publicId),
    uniqueIndex("uk_videos_upload_token").on(t.uploadToken),
    index("ix_videos_user_id").on(t.userId),
    index("ix_videos_entity").on(t.entityType, t.entityId),
    index("ix_videos_status").on(t.status),
    index("ix_videos_arvan_video_id").on(t.arvanVideoId),
    index("ix_videos_created_at").on(t.createdAt),
    index("ix_videos_public_feed").on(t.status, t.publishedAt, t.deletedAt),
  ],
);

export const videoTags = mysqlTable(
  "video_tags",
  {
    videoId: bigint("video_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => videos.id, { onDelete: "cascade", onUpdate: "cascade" }),
    tagId: bigint("tag_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => tags.id, { onDelete: "cascade", onUpdate: "cascade" }),
    createdAt: createdAtCol(),
  },
  (t) => [primaryKey({ columns: [t.videoId, t.tagId], name: "pk_video_tags" }), index("ix_video_tags_tag_id").on(t.tagId)],
);

/* official market prices (replaces price_destination / price_subject / price_history) */
export const marketHubs = mysqlTable(
  "market_hubs",
  {
    id: intPk(),
    name: varchar("name", { length: 150 }).notNull(),
    slug: varchar("slug", { length: 150 }).notNull(),
    provinceId: int("province_id", { unsigned: true }).references(() => provinces.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    cityId: int("city_id", { unsigned: true }).references(() => cities.id, { onDelete: "set null", onUpdate: "cascade" }),
    publishDeadline: timestamp("publish_deadline", { fsp: 3, mode: "date" }),
    sortOrder: int("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("uk_market_hubs_slug").on(t.slug),
    index("ix_market_hubs_province_id").on(t.provinceId),
    index("ix_market_hubs_city_id").on(t.cityId),
  ],
);

export const priceCommodities = mysqlTable(
  "price_commodities",
  {
    id: intPk(),
    parentId: int("parent_id", { unsigned: true }),
    categoryId: int("category_id", { unsigned: true }).references(() => categories.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    name: varchar("name", { length: 150 }).notNull(),
    slug: varchar("slug", { length: 150 }).notNull(),
    icon: varchar("icon", { length: 500 }),
    unit: mysqlEnum("unit", PRICE_UNITS).notNull().default("KG"),
    sortOrder: int("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("uk_price_commodities_slug").on(t.slug),
    index("ix_price_commodities_parent_id").on(t.parentId),
    index("ix_price_commodities_category_id").on(t.categoryId),
  ],
);

export const priceCommodityVariants = mysqlTable(
  "price_commodity_variants",
  {
    id: intPk(),
    commodityId: int("commodity_id", { unsigned: true })
      .notNull()
      .references(() => priceCommodities.id, { onDelete: "cascade", onUpdate: "cascade" }),
    name: varchar("name", { length: 100 }).notNull(),
    slug: varchar("slug", { length: 100 }).notNull(),
    qualityGrade: varchar("quality_grade", { length: 50 }),
    packagingType: varchar("packaging_type", { length: 50 }),
    sortOrder: int("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("uk_price_commodity_variants_slug").on(t.commodityId, t.slug),
    index("ix_price_commodity_variants_commodity_id").on(t.commodityId),
  ],
);

export const marketHubTrackedItems = mysqlTable(
  "market_hub_tracked_items",
  {
    id: intPk(),
    hubId: int("hub_id", { unsigned: true })
      .notNull()
      .references(() => marketHubs.id, { onDelete: "cascade", onUpdate: "cascade" }),
    commodityId: int("commodity_id", { unsigned: true })
      .notNull()
      .references(() => priceCommodities.id, { onDelete: "cascade", onUpdate: "cascade" }),
    variantId: int("variant_id", { unsigned: true }),
    displayOrder: int("display_order").notNull().default(0),
    isFeatured: boolean("is_featured").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: createdAtCol(),
  },
  (t) => [
    uniqueIndex("uk_market_hub_tracked_items").on(t.hubId, t.commodityId, t.variantId),
    index("ix_market_hub_tracked_items_hub_order").on(t.hubId, t.displayOrder),
    // Auto-generated name exceeds MySQL's 64-char identifier limit.
    foreignKey({
      columns: [t.variantId],
      foreignColumns: [priceCommodityVariants.id],
      name: "fk_mhti_variant",
    })
      .onDelete("cascade")
      .onUpdate("cascade"),
  ],
);

export const marketPriceSnapshots = mysqlTable(
  "market_price_snapshots",
  {
    id: bigPk(),
    hubId: int("hub_id", { unsigned: true })
      .notNull()
      .references(() => marketHubs.id, { onDelete: "cascade", onUpdate: "cascade" }),
    commodityId: int("commodity_id", { unsigned: true })
      .notNull()
      .references(() => priceCommodities.id, { onDelete: "cascade", onUpdate: "cascade" }),
    variantId: int("variant_id", { unsigned: true }).references(() => priceCommodityVariants.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    minPrice: decimal("min_price", { precision: 15, scale: 2 }).notNull(),
    maxPrice: decimal("max_price", { precision: 15, scale: 2 }).notNull(),
    referencePrice: decimal("reference_price", { precision: 15, scale: 2 }),
    currencyCode: char("currency_code", { length: 3 }).notNull().default("IRR"),
    effectiveDate: date("effective_date").notNull(),
    source: mysqlEnum("source", MARKET_PRICE_SOURCES).notNull().default("MANUAL"),
    note: text("note"),
    createdByUserId: bigint("created_by_user_id", { mode: "number", unsigned: true }).references(() => users.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    createdAt: createdAtCol(),
  },
  (t) => [
    uniqueIndex("uk_market_price_snapshots_scope_date").on(t.hubId, t.commodityId, t.variantId, t.effectiveDate),
    index("ix_market_price_snapshots_hub_date").on(t.hubId, t.effectiveDate),
    index("ix_market_price_snapshots_commodity_date").on(t.commodityId, t.effectiveDate),
    index("ix_market_price_snapshots_created_at").on(t.createdAt),
  ],
);

/* ops + analytics */
export const notifications = mysqlTable(
  "notifications",
  {
    id: bigPk(),
    /** NULL = broadcast/system; non-null = per-user. */
    userId: bigint("user_id", { mode: "number", unsigned: true }).references(() => users.id, {
      onDelete: "cascade",
      onUpdate: "cascade",
    }),
    type: mysqlEnum("type", NOTIFICATION_TYPES).notNull(),
    status: mysqlEnum("status", NOTIFICATION_STATUSES).notNull().default("UNREAD"),
    title: varchar("title", { length: 255 }).notNull(),
    message: text("message").notNull(),
    actionUrl: varchar("action_url", { length: 500 }),
    metadata: json("metadata"),
    readAt: timestamp("read_at", { fsp: 3, mode: "date" }),
    ...timestamps(),
  },
  (t) => [
    index("ix_notifications_user_id").on(t.userId),
    index("ix_notifications_type").on(t.type),
    index("ix_notifications_user_status_created").on(t.userId, t.status, t.createdAt),
    index("ix_notifications_status_created").on(t.status, t.createdAt),
    index("ix_notifications_deleted_at").on(t.deletedAt),
  ],
);

/** Per-user hide for broadcast notifications (userId NULL on notifications row). */
export const notificationDismissals = mysqlTable(
  "notification_dismissals",
  {
    userId: bigint("user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    notificationId: bigint("notification_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => notifications.id, { onDelete: "cascade", onUpdate: "cascade" }),
    createdAt: createdAtCol(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.notificationId], name: "pk_notification_dismissals" })],
);

export const deviceTokens = mysqlTable(
  "device_tokens",
  {
    id: bigPk(),
    userId: bigint("user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    token: varchar("token", { length: 512 }).notNull(),
    platform: mysqlEnum("platform", DEVICE_PLATFORMS).notNull(),
    createdAt: createdAtCol(),
    deletedAt: timestamp("deleted_at", { fsp: 3, mode: "date" }),
  },
  (t) => [uniqueIndex("uk_device_tokens_token").on(t.token), index("ix_device_tokens_user_id").on(t.userId)],
);

export const reports = mysqlTable(
  "reports",
  {
    id: bigPk(),
    reporterUserId: bigint("reporter_user_id", { mode: "number", unsigned: true }).references(() => users.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    entityType: mysqlEnum("entity_type", REPORT_ENTITY_TYPES),
    entityId: bigint("entity_id", { mode: "number", unsigned: true }),
    description: text("description"),
    status: mysqlEnum("status", REPORT_STATUSES).notNull().default("OPEN"),
    createdAt: createdAtCol(),
    updatedAt: updatedAtCol(),
  },
  (t) => [index("ix_reports_status_created").on(t.status, t.createdAt), index("ix_reports_entity").on(t.entityType, t.entityId)],
);

export const tickets = mysqlTable(
  "tickets",
  {
    id: bigPk(),
    ticketNumber: varchar("ticket_number", { length: 30 }).notNull(),
    userId: bigint("user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "restrict", onUpdate: "cascade" }),
    assignedToId: bigint("assigned_to_id", { mode: "number", unsigned: true }).references(() => users.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    subject: varchar("subject", { length: 255 }).notNull(),
    category: mysqlEnum("category", TICKET_CATEGORIES).notNull().default("GENERAL"),
    priority: mysqlEnum("priority", TICKET_PRIORITIES).notNull().default("MEDIUM"),
    status: mysqlEnum("status", TICKET_STATUSES).notNull().default("OPEN"),
    relatedOrderId: bigint("related_order_id", { mode: "number", unsigned: true }).references(() => orders.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    relatedClassifiedListingId: bigint("related_classified_listing_id", {
      mode: "number",
      unsigned: true,
    }).references(() => classifiedListings.id, { onDelete: "set null", onUpdate: "cascade" }),
    relatedOwnerProductId: bigint("related_owner_product_id", { mode: "number", unsigned: true }),
    closedAt: timestamp("closed_at", { fsp: 3, mode: "date" }),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("uk_tickets_ticket_number").on(t.ticketNumber),
    index("ix_tickets_user_id").on(t.userId),
    index("ix_tickets_assigned_to_id").on(t.assignedToId),
    index("ix_tickets_status_priority").on(t.status, t.priority),
    index("ix_tickets_status_created").on(t.status, t.createdAt),
    index("ix_tickets_deleted_at").on(t.deletedAt),
    // Auto-generated name exceeds MySQL's 64-char identifier limit.
    foreignKey({
      columns: [t.relatedOwnerProductId],
      foreignColumns: [ownerProductRegistrations.id],
      name: "fk_tickets_owner_product",
    })
      .onDelete("set null")
      .onUpdate("cascade"),
  ],
);

export const ticketMessages = mysqlTable(
  "ticket_messages",
  {
    id: bigPk(),
    ticketId: bigint("ticket_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => tickets.id, { onDelete: "cascade", onUpdate: "cascade" }),
    senderId: bigint("sender_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "restrict", onUpdate: "cascade" }),
    body: text("body").notNull(),
    isInternal: boolean("is_internal").notNull().default(false),
    attachments: json("attachments"),
    createdAt: createdAtCol(),
    updatedAt: updatedAtCol(),
  },
  (t) => [
    index("ix_ticket_messages_ticket_id").on(t.ticketId),
    index("ix_ticket_messages_sender_id").on(t.senderId),
    index("ix_ticket_messages_ticket_created").on(t.ticketId, t.createdAt),
  ],
);

export const events = mysqlTable(
  "events",
  {
    id: bigPk(),
    title: varchar("title", { length: 255 }).notNull(),
    slug: varchar("slug", { length: 255 }).notNull(),
    startsAt: timestamp("starts_at", { fsp: 3, mode: "date" }).notNull(),
    endsAt: timestamp("ends_at", { fsp: 3, mode: "date" }),
    /** Go-live time; public feeds hide until `publishedAt <= now`. */
    publishedAt: timestamp("published_at", { fsp: 3, mode: "date" }),
    location: varchar("location", { length: 255 }),
    description: text("description"),
    executor: varchar("executor", { length: 255 }),
    sponsor: varchar("sponsor", { length: 255 }),
    category: varchar("category", { length: 100 }),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("uk_events_slug").on(t.slug),
    index("ix_events_upcoming_feed").on(t.startsAt, t.deletedAt),
    index("ix_events_published_at").on(t.publishedAt),
  ],
);

export const eventMedia = mysqlTable(
  "event_media",
  {
    id: bigPk(),
    eventId: bigint("event_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => events.id, { onDelete: "cascade", onUpdate: "cascade" }),
    filePath: varchar("file_path", { length: 512 }).notNull(),
    mediaKind: mysqlEnum("media_kind", MEDIA_KINDS).notNull().default("IMAGE"),
    sortOrder: int("sort_order").notNull().default(0),
    ...timestamps(),
  },
  (t) => [index("ix_event_media_event_sort").on(t.eventId, t.sortOrder)],
);

export const anonymousSessions = mysqlTable(
  "anonymous_sessions",
  {
    id: bigPk(),
    publicId: char("public_id", { length: 36 }).notNull(),
    visitorHash: varchar("visitor_hash", { length: 64 }).notNull(),
    userId: bigint("user_id", { mode: "number", unsigned: true }).references(() => users.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    platform: mysqlEnum("platform", ANALYTICS_PLATFORMS).notNull().default("unknown"),
    userAgent: varchar("user_agent", { length: 512 }),
    firstSeenAt: createdAtCol(),
    lastSeenAt: timestamp("last_seen_at", { fsp: 3, mode: "date" })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => [
    uniqueIndex("uk_anonymous_sessions_public_id").on(t.publicId),
    index("ix_anonymous_sessions_visitor_hash").on(t.visitorHash),
    index("ix_anonymous_sessions_user_id").on(t.userId),
    index("ix_anonymous_sessions_last_seen_at").on(t.lastSeenAt),
  ],
);

export const trackEvents = mysqlTable(
  "track_events",
  {
    id: bigPk(),
    sessionId: bigint("session_id", { mode: "number", unsigned: true }).references(() => anonymousSessions.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    userId: bigint("user_id", { mode: "number", unsigned: true }).references(() => users.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    eventType: mysqlEnum("event_type", TRACK_EVENT_TYPES).notNull(),
    entityType: mysqlEnum("entity_type", TRACKABLE_ENTITY_TYPES).notNull(),
    entityId: bigint("entity_id", { mode: "number", unsigned: true }).notNull(),
    dedupeKey: varchar("dedupe_key", { length: 191 }),
    referrerPath: varchar("referrer_path", { length: 500 }),
    metadata: json("metadata"),
    eventDate: eventDateCol(),
    createdAt: createdAtCol(),
  },
  (t) => [
    uniqueIndex("uk_track_events_dedupe_key").on(t.dedupeKey),
    index("ix_track_events_entity").on(t.entityType, t.entityId, t.createdAt),
    index("ix_track_events_session_id").on(t.sessionId),
    index("ix_track_events_user_id").on(t.userId),
    index("ix_track_events_event_type").on(t.eventType, t.createdAt),
    index("ix_track_events_event_date").on(t.eventDate, t.eventType),
  ],
);

export const entityMetrics = mysqlTable(
  "entity_metrics",
  {
    entityType: mysqlEnum("entity_type", TRACKABLE_ENTITY_TYPES).notNull(),
    entityId: bigint("entity_id", { mode: "number", unsigned: true }).notNull(),
    viewCount: int("view_count", { unsigned: true }).notNull().default(0),
    uniqueViewCount: int("unique_view_count", { unsigned: true }).notNull().default(0),
    impressionCount: int("impression_count", { unsigned: true }).notNull().default(0),
    clickCount: int("click_count", { unsigned: true }).notNull().default(0),
    contactCount: int("contact_count", { unsigned: true }).notNull().default(0),
    shareCount: int("share_count", { unsigned: true }).notNull().default(0),
    saveCount: int("save_count", { unsigned: true }).notNull().default(0),
    lastViewedAt: timestamp("last_viewed_at", { fsp: 3, mode: "date" }),
    updatedAt: updatedAtCol(),
  },
  (t) => [
    primaryKey({ columns: [t.entityType, t.entityId], name: "pk_entity_metrics" }),
    index("ix_entity_metrics_view_count").on(t.viewCount),
    index("ix_entity_metrics_last_viewed_at").on(t.lastViewedAt),
  ],
);

export const searchEvents = mysqlTable(
  "search_events",
  {
    id: bigPk(),
    userId: bigint("user_id", { mode: "number", unsigned: true }),
    term: varchar("term", { length: 100 }).notNull(),
    resource: mysqlEnum("resource", SEARCH_EVENT_RESOURCES).notNull(),
    createdAt: createdAtCol(),
  },
  (t) => [
    index("ix_search_events_user_id").on(t.userId, t.createdAt),
    index("ix_search_events_term").on(t.term, t.createdAt),
    index("ix_search_events_created_at").on(t.createdAt),
  ],
);

export const platformSettings = mysqlTable(
  "platform_settings",
  {
    id: bigPk(),
    key: varchar("key", { length: 100 }).notNull(),
    value: json("value").notNull(),
    description: text("description"),
    updatedBy: bigint("updated_by", { mode: "number", unsigned: true }).references(() => users.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    updatedAt: updatedAtCol(),
    createdAt: createdAtCol(),
  },
  (t) => [uniqueIndex("uk_platform_settings_key").on(t.key), index("ix_platform_settings_updated_by").on(t.updatedBy)],
);

export const auditLogs = mysqlTable(
  "audit_logs",
  {
    id: bigPk(),
    actorUserId: bigint("actor_user_id", { mode: "number", unsigned: true }).references(() => users.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    action: varchar("action", { length: 64 }).notNull(),
    category: mysqlEnum("category", AUDIT_LOG_CATEGORIES).notNull().default("SYSTEM"),
    entityType: varchar("entity_type", { length: 32 }),
    entityId: bigint("entity_id", { mode: "number", unsigned: true }),
    metadata: json("metadata"),
    ip: varchar("ip", { length: 45 }),
    userAgent: varchar("user_agent", { length: 512 }),
    requestId: varchar("request_id", { length: 64 }),
    createdAt: createdAtCol(),
  },
  (t) => [
    index("ix_audit_logs_actor_user_id").on(t.actorUserId, t.createdAt),
    index("ix_audit_logs_category_created").on(t.category, t.createdAt),
    index("ix_audit_logs_entity").on(t.entityType, t.entityId),
    index("ix_audit_logs_created_at").on(t.createdAt),
  ],
);

/* ─── Business / supplier marketplace ─────────────────────────────────────── */

export const businessTypes = mysqlTable(
  "business_types",
  {
    id: intPk(),
    slug: varchar("slug", { length: 64 }).notNull(),
    name: varchar("name", { length: 100 }).notNull(),
    description: text("description"),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: int("sort_order").notNull().default(0),
    createdAt: createdAtCol(),
    updatedAt: updatedAtCol(),
  },
  (t) => [uniqueIndex("uk_business_types_slug").on(t.slug), index("ix_business_types_active").on(t.isActive, t.sortOrder)],
);

export const supplierApplications = mysqlTable(
  "supplier_applications",
  {
    id: bigPk(),
    userId: bigint("user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    status: mysqlEnum("status", SUPPLIER_APPLICATION_STATUSES).notNull().default("PENDING"),
    applicationCategory: mysqlEnum("application_category", SUPPLIER_APPLICATION_CATEGORIES).notNull().default("SUPPLIER"),
    displayName: varchar("display_name", { length: 200 }).notNull(),
    description: text("description"),
    contactPhone: varchar("contact_phone", { length: 20 }).notNull(),
    contactEmail: varchar("contact_email", { length: 255 }),
    websiteUrl: varchar("website_url", { length: 512 }),
    instagramUrl: varchar("instagram_url", { length: 512 }),
    telegramUrl: varchar("telegram_url", { length: 512 }),
    whatsappPhone: varchar("whatsapp_phone", { length: 20 }),
    addressLine: varchar("address_line", { length: 500 }),
    latitude: decimal("latitude", { precision: 10, scale: 7 }),
    longitude: decimal("longitude", { precision: 10, scale: 7 }),
    serviceRadiusKm: decimal("service_radius_km", { precision: 8, scale: 2 }),
    operatingHours: text("operating_hours"),
    offeredServices: json("offered_services").$type<string[]>().default([]),
    yearsOfExperience: int("years_of_experience", { unsigned: true }),
    licensesNotes: text("licenses_notes"),
    insuranceNotes: text("insurance_notes"),
    equipmentCapabilities: json("equipment_capabilities").$type<Array<(typeof EQUIPMENT_OFFERING_KINDS)[number]>>().default([]),
    provinceId: int("province_id", { unsigned: true }).references(() => provinces.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    cityId: int("city_id", { unsigned: true }).references(() => cities.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    coverageNotes: text("coverage_notes"),
    coverageProvinceIds: json("coverage_province_ids").$type<number[]>().default([]),
    coverageNationwide: boolean("coverage_nationwide").notNull().default(false),
    coverageExport: boolean("coverage_export").notNull().default(false),
    interestTags: json("interest_tags").$type<string[]>().default([]),
    supplierRoles: json("supplier_roles").$type<Array<(typeof SUPPLIER_ROLES)[number]>>().default([]),
    activityScopes: json("activity_scopes").$type<Array<(typeof SUPPLIER_ACTIVITY_SCOPES)[number]>>().default([]),
    /** Kind-specific fields for non-SUPPLIER application categories. */
    kindPayload: json("kind_payload").$type<Record<string, unknown>>().default({}),
    documents: json("documents")
      .$type<Array<{ path: string; originalName?: string; mimeType?: string; size?: number }>>()
      .notNull()
      .default([]),
    logoPath: varchar("logo_path", { length: 512 }),
    coverPath: varchar("cover_path", { length: 512 }),
    galleryPaths: json("gallery_paths").$type<string[]>().default([]),
    termsAcceptedAt: timestamp("terms_accepted_at", { fsp: 3, mode: "date" }),
    rejectReason: text("reject_reason"),
    reviewedBy: bigint("reviewed_by", { mode: "number", unsigned: true }).references(() => users.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    reviewedAt: timestamp("reviewed_at", { fsp: 3, mode: "date" }),
    businessProfileId: bigint("business_profile_id", { mode: "number", unsigned: true }),
    ...timestamps(),
  },
  (t) => [
    index("ix_supplier_apps_user_id").on(t.userId),
    index("ix_supplier_apps_status").on(t.status, t.createdAt),
    index("ix_supplier_apps_city").on(t.cityId),
    index("ix_supplier_apps_user_category_status").on(t.userId, t.applicationCategory, t.status),
  ],
);

export const businessProfiles = mysqlTable(
  "business_profiles",
  {
    id: bigPk(),
    ownerUserId: bigint("owner_user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    name: varchar("name", { length: 200 }).notNull(),
    slug: varchar("slug", { length: 220 }).notNull(),
    kind: mysqlEnum("kind", BUSINESS_KINDS).notNull().default("SUPPLIER"),
    description: text("description"),
    logoPath: varchar("logo_path", { length: 512 }),
    coverPath: varchar("cover_path", { length: 512 }),
    contactPhone: varchar("contact_phone", { length: 20 }),
    contactEmail: varchar("contact_email", { length: 255 }),
    websiteUrl: varchar("website_url", { length: 512 }),
    instagramUrl: varchar("instagram_url", { length: 512 }),
    telegramUrl: varchar("telegram_url", { length: 512 }),
    whatsappPhone: varchar("whatsapp_phone", { length: 20 }),
    addressLine: varchar("address_line", { length: 500 }),
    latitude: decimal("latitude", { precision: 10, scale: 7 }),
    longitude: decimal("longitude", { precision: 10, scale: 7 }),
    serviceRadiusKm: decimal("service_radius_km", { precision: 8, scale: 2 }),
    operatingHours: text("operating_hours"),
    offeredServices: json("offered_services").$type<string[]>().default([]),
    yearsOfExperience: int("years_of_experience", { unsigned: true }),
    licensesNotes: text("licenses_notes"),
    insuranceNotes: text("insurance_notes"),
    equipmentCapabilities: json("equipment_capabilities").$type<Array<(typeof EQUIPMENT_OFFERING_KINDS)[number]>>().default([]),
    galleryPaths: json("gallery_paths").$type<string[]>().default([]),
    provinceId: int("province_id", { unsigned: true }).references(() => provinces.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    cityId: int("city_id", { unsigned: true }).references(() => cities.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    coverageNotes: text("coverage_notes"),
    status: mysqlEnum("status", BUSINESS_PROFILE_STATUSES).notNull().default("ACTIVE"),
    trustLevel: tinyint("trust_level", { unsigned: true }).notNull().default(1),
    sourceApplicationId: bigint("source_application_id", { mode: "number", unsigned: true }),
    promotionTier: tinyint("promotion_tier", { unsigned: true }).notNull().default(0),
    promotionUntil: timestamp("promotion_until", { fsp: 3, mode: "date" }),
    promotionDiscountPercent: decimal("promotion_discount_percent", { precision: 5, scale: 2 }),
    publishedAt: timestamp("published_at", { fsp: 3, mode: "date" }),
    /** Last meaningful supplier activity (catalog, quote, profile update). */
    lastActiveAt: timestamp("last_active_at", { fsp: 3, mode: "date" }),
    ...timestamps(),
  },
  (t) => [
    index("ix_business_profiles_owner").on(t.ownerUserId),
    uniqueIndex("uk_business_profiles_slug").on(t.slug),
    uniqueIndex("uk_business_profiles_source_app").on(t.sourceApplicationId),
    index("ix_business_profiles_status").on(t.status, t.deletedAt),
    index("ix_business_profiles_kind_status").on(t.kind, t.status, t.deletedAt),
    index("ix_business_profiles_city").on(t.cityId),
    index("ix_business_profiles_coords").on(t.latitude, t.longitude),
    index("ix_business_profiles_promotion_feed").on(t.promotionTier, t.promotionUntil, t.publishedAt),
    index("ix_business_profiles_last_active").on(t.status, t.lastActiveAt),
    foreignKey({
      columns: [t.sourceApplicationId],
      foreignColumns: [supplierApplications.id],
      name: "fk_bp_source_app",
    })
      .onDelete("set null")
      .onUpdate("cascade"),
  ],
);

/** Co-worker farmers / partners listed by a supplier business. */
export const businessCoworkers = mysqlTable(
  "business_coworkers",
  {
    id: bigPk(),
    businessId: bigint("business_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => businessProfiles.id, { onDelete: "cascade", onUpdate: "cascade" }),
    name: varchar("name", { length: 200 }).notNull(),
    phone: varchar("phone", { length: 20 }),
    specialty: varchar("specialty", { length: 500 }),
    description: text("description"),
    avatarPath: varchar("avatar_path", { length: 512 }),
    displayOrder: smallint("display_order", { unsigned: true }).notNull().default(0),
    ...timestamps(),
  },
  (t) => [index("ix_business_coworkers_business").on(t.businessId, t.displayOrder)],
);

/** User → business store follows (separate from personal user→user follows). */
export const businessFollows = mysqlTable(
  "business_follows",
  {
    id: bigPk(),
    followerId: bigint("follower_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    businessId: bigint("business_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => businessProfiles.id, { onDelete: "cascade", onUpdate: "cascade" }),
    status: mysqlEnum("status", FOLLOW_STATUSES).notNull().default("FOLLOWING"),
    createdAt: createdAtCol(),
    updatedAt: updatedAtCol(),
  },
  (t) => [
    uniqueIndex("uk_business_follows_follower_business").on(t.followerId, t.businessId),
    index("ix_business_follows_business").on(t.businessId, t.status),
    index("ix_business_follows_follower").on(t.followerId, t.status),
  ],
);

/** Product-supplier–only fields (1:1 with business_profiles where kind = SUPPLIER). */
export const businessSupplierProfiles = mysqlTable("business_supplier_profiles", {
  businessId: bigint("business_id", { mode: "number", unsigned: true })
    .primaryKey()
    .notNull()
    .references(() => businessProfiles.id, { onDelete: "cascade", onUpdate: "cascade" }),
  coverageNotes: text("coverage_notes"),
  coverageProvinceIds: json("coverage_province_ids").$type<number[]>().default([]),
  coverageNationwide: boolean("coverage_nationwide").notNull().default(false),
  coverageExport: boolean("coverage_export").notNull().default(false),
  interestTags: json("interest_tags").$type<string[]>().notNull().default([]),
  offeredServices: json("offered_services").$type<string[]>().notNull().default([]),
  yearsOfExperience: int("years_of_experience", { unsigned: true }),
  supplierRoles: json("supplier_roles").$type<Array<(typeof SUPPLIER_ROLES)[number]>>().default([]),
  activityScopes: json("activity_scopes").$type<Array<(typeof SUPPLIER_ACTIVITY_SCOPES)[number]>>().default([]),
  whatsappPhone: varchar("whatsapp_phone", { length: 20 }),
  specialtyProfile: json("specialty_profile").$type<Record<string, unknown> | null>(),
  specialtyDocuments: json("specialty_documents")
    .$type<Array<{ path: string; originalName?: string; mimeType?: string; size?: number; kind?: string }>>()
    .default([]),
  specialtyCompletedAt: timestamp("specialty_completed_at", { fsp: 3, mode: "date" }),
  specialtyReviewStatus: mysqlEnum("specialty_review_status", SUPPLIER_SPECIALTY_REVIEW_STATUSES).notNull().default("NONE"),
  specialtyRejectReason: text("specialty_reject_reason"),
  createdAt: createdAtCol(),
  updatedAt: updatedAtCol(),
});

/**
 * Trust upgrade requests:
 * SPECIALTY → target 2 (green), IDENTITY → target 3 (blue), FEATURED → target 4 (gold nomination)
 */
export const supplierTrustVerifications = mysqlTable(
  "supplier_trust_verifications",
  {
    id: bigPk(),
    businessId: bigint("business_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => businessProfiles.id, { onDelete: "cascade", onUpdate: "cascade" }),
    userId: bigint("user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    status: mysqlEnum("status", SUPPLIER_TRUST_VERIFICATION_STATUSES).notNull().default("PENDING"),
    kind: mysqlEnum("kind", SUPPLIER_TRUST_VERIFICATION_KINDS).notNull().default("IDENTITY"),
    targetLevel: tinyint("target_level", { unsigned: true }).notNull().default(3),
    nationalId: varchar("national_id", { length: 10 }),
    payload: json("payload").$type<Record<string, unknown> | null>(),
    documents: json("documents")
      .$type<Array<{ path: string; originalName?: string; mimeType?: string; size?: number; kind?: string }>>()
      .notNull()
      .default([]),
    videoPath: varchar("video_path", { length: 512 }),
    rejectReason: text("reject_reason"),
    reviewedBy: bigint("reviewed_by", { mode: "number", unsigned: true }).references(() => users.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    reviewedAt: timestamp("reviewed_at", { fsp: 3, mode: "date" }),
    createdAt: createdAtCol(),
    updatedAt: updatedAtCol(),
  },
  (t) => [
    index("ix_stv_business").on(t.businessId),
    index("ix_stv_user_status").on(t.userId, t.status),
    index("ix_stv_status_created").on(t.status, t.createdAt),
    index("ix_stv_kind_status").on(t.kind, t.status),
  ],
);

/** Drone-operator–only fields (1:1 where kind = DRONE). */
export const businessDroneProfiles = mysqlTable("business_drone_profiles", {
  businessId: bigint("business_id", { mode: "number", unsigned: true })
    .primaryKey()
    .notNull()
    .references(() => businessProfiles.id, { onDelete: "cascade", onUpdate: "cascade" }),
  licensesNotes: text("licenses_notes"),
  insuranceNotes: text("insurance_notes"),
  offeredServices: json("offered_services").$type<string[]>().notNull().default([]),
  yearsOfExperience: int("years_of_experience", { unsigned: true }),
  defaultServiceRadiusKm: decimal("default_service_radius_km", { precision: 8, scale: 2 }),
  createdAt: createdAtCol(),
  updatedAt: updatedAtCol(),
});

/** Combine-operator–only fields (1:1 where kind = COMBINE). */
export const businessCombineProfiles = mysqlTable("business_combine_profiles", {
  businessId: bigint("business_id", { mode: "number", unsigned: true })
    .primaryKey()
    .notNull()
    .references(() => businessProfiles.id, { onDelete: "cascade", onUpdate: "cascade" }),
  licensesNotes: text("licenses_notes"),
  insuranceNotes: text("insurance_notes"),
  offeredServices: json("offered_services").$type<string[]>().notNull().default([]),
  yearsOfExperience: int("years_of_experience", { unsigned: true }),
  defaultServiceRadiusKm: decimal("default_service_radius_km", { precision: 8, scale: 2 }),
  supportedCrops: json("supported_crops").$type<string[]>().notNull().default([]),
  createdAt: createdAtCol(),
  updatedAt: updatedAtCol(),
});

/** Inputs-supplier–only fields (1:1 with business_profiles where kind = INPUTS). */
export const businessInputsProfiles = mysqlTable("business_inputs_profiles", {
  businessId: bigint("business_id", { mode: "number", unsigned: true })
    .primaryKey()
    .notNull()
    .references(() => businessProfiles.id, { onDelete: "cascade", onUpdate: "cascade" }),
  coverageNotes: text("coverage_notes"),
  coverageProvinceIds: json("coverage_province_ids").$type<number[]>().default([]),
  coverageNationwide: boolean("coverage_nationwide").notNull().default(false),
  coverageExport: boolean("coverage_export").notNull().default(false),
  interestTags: json("interest_tags").$type<string[]>().notNull().default([]),
  offeredServices: json("offered_services").$type<string[]>().notNull().default([]),
  yearsOfExperience: int("years_of_experience", { unsigned: true }),
  inputsCategories: json("inputs_categories")
    .$type<Array<(typeof INPUTS_SUPPLIER_CATEGORIES)[number]>>()
    .default([]),
  inputsRoles: json("inputs_roles")
    .$type<Array<(typeof INPUTS_SUPPLIER_ROLES)[number]>>()
    .default([]),
  activityScopes: json("activity_scopes").$type<Array<(typeof SUPPLIER_ACTIVITY_SCOPES)[number]>>().default([]),
  whatsappPhone: varchar("whatsapp_phone", { length: 20 }),
  specialtyProfile: json("specialty_profile").$type<Record<string, unknown> | null>(),
  specialtyDocuments: json("specialty_documents")
    .$type<Array<{ path: string; originalName?: string; mimeType?: string; size?: number; kind?: string }>>()
    .default([]),
  specialtyCompletedAt: timestamp("specialty_completed_at", { fsp: 3, mode: "date" }),
  specialtyReviewStatus: mysqlEnum("specialty_review_status", SUPPLIER_SPECIALTY_REVIEW_STATUSES).notNull().default("NONE"),
  specialtyRejectReason: text("specialty_reject_reason"),
  createdAt: createdAtCol(),
  updatedAt: updatedAtCol(),
});

export const businessTypeMembers = mysqlTable(
  "business_type_members",
  {
    businessId: bigint("business_id", { mode: "number", unsigned: true }).notNull(),
    typeId: int("type_id", { unsigned: true }).notNull(),
    createdAt: createdAtCol(),
  },
  (t) => [
    primaryKey({ columns: [t.businessId, t.typeId], name: "pk_business_type_members" }),
    foreignKey({
      columns: [t.businessId],
      foreignColumns: [businessProfiles.id],
      name: "fk_btm_business",
    })
      .onDelete("cascade")
      .onUpdate("cascade"),
    foreignKey({
      columns: [t.typeId],
      foreignColumns: [businessTypes.id],
      name: "fk_btm_type",
    })
      .onDelete("cascade")
      .onUpdate("cascade"),
    index("ix_btm_type_id").on(t.typeId),
  ],
);

export const catalogProducts = mysqlTable(
  "catalog_products",
  {
    id: intPk(),
    slug: varchar("slug", { length: 100 }).notNull(),
    name: varchar("name", { length: 150 }).notNull(),
    description: text("description"),
    defaultUnit: mysqlEnum("default_unit", PRICE_UNITS).notNull().default("TON"),
    sortOrder: int("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: createdAtCol(),
    updatedAt: updatedAtCol(),
  },
  (t) => [uniqueIndex("uk_catalog_products_slug").on(t.slug), index("ix_catalog_products_active").on(t.isActive, t.sortOrder)],
);

/**
 * Supplier product catalog:
 * optional starting (base) price only — quotes still go through request flow.
 * Capacity is tracked per product rather than per supplier profile.
 * Category is aligned with owner-product categories so future buy/sell suggestions can match both sides.
 */
export const supplierProducts = mysqlTable(
  "supplier_products",
  {
    id: bigPk(),
    businessId: bigint("business_id", { mode: "number", unsigned: true }).notNull(),
    categoryId: int("category_id", { unsigned: true }).references(() => categories.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    catalogProductId: int("catalog_product_id", { unsigned: true }).references(() => catalogProducts.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    unit: mysqlEnum("unit", PRICE_UNITS).notNull().default("TON"),
    /** Optional starting price hint shown as «قیمت از». Final deal via quote. */
    basePrice: decimal("base_price", { precision: 15, scale: 2 }),
    priceUnit: mysqlEnum("price_unit", PRICE_UNITS),
    minOrderQty: decimal("min_order_qty", { precision: 15, scale: 2 }),
    minOrderUnit: mysqlEnum("min_order_unit", PRICE_UNITS),
    capacityNotes: text("capacity_notes"),
    capacityAmount: decimal("capacity_amount", { precision: 15, scale: 2 }),
    capacityUnit: mysqlEnum("capacity_unit", PRICE_UNITS),
    capacityPeriod: mysqlEnum("capacity_period", SUPPLIER_CAPACITY_PERIODS),
    seasonalityNotes: text("seasonality_notes"),
    packagingNotes: text("packaging_notes"),
    status: mysqlEnum("status", SUPPLIER_PRODUCT_STATUSES).notNull().default("ACTIVE"),
    publishedAt: timestamp("published_at", { fsp: 3, mode: "date" }),
    ...timestamps(),
  },
  (t) => [
    index("ix_supplier_products_business").on(t.businessId, t.status, t.deletedAt),
    index("ix_supplier_products_category").on(t.categoryId, t.status, t.deletedAt),
    index("ix_supplier_products_catalog").on(t.catalogProductId, t.status, t.deletedAt),
    index("ix_supplier_products_published").on(t.status, t.publishedAt),
    foreignKey({
      columns: [t.businessId],
      foreignColumns: [businessProfiles.id],
      name: "fk_supplier_products_business",
    })
      .onDelete("cascade")
      .onUpdate("cascade"),
  ],
);

export const supplierProductMedia = mysqlTable(
  "supplier_product_media",
  {
    id: bigPk(),
    supplierProductId: bigint("supplier_product_id", { mode: "number", unsigned: true }).notNull(),
    filePath: varchar("file_path", { length: 512 }).notNull(),
    mediaKind: mysqlEnum("media_kind", MEDIA_KINDS).notNull().default("IMAGE"),
    sortOrder: int("sort_order").notNull().default(0),
    ...timestamps(),
  },
  (t) => [
    index("ix_supplier_product_media_sort").on(t.supplierProductId, t.sortOrder),
    foreignKey({
      columns: [t.supplierProductId],
      foreignColumns: [supplierProducts.id],
      name: "fk_supplier_product_media_product",
    })
      .onDelete("cascade")
      .onUpdate("cascade"),
  ],
);

/** @deprecated Legacy priced supplier offers. Prefer supplier_products + marketplace_proposals. */
export const productOffers = mysqlTable(
  "product_offers",
  {
    id: bigPk(),
    businessId: bigint("business_id", { mode: "number", unsigned: true }).notNull(),
    catalogProductId: int("catalog_product_id", { unsigned: true }).notNull(),
    title: varchar("title", { length: 255 }),
    description: text("description"),
    price: decimal("price", { precision: 15, scale: 2 }).notNull(),
    unit: mysqlEnum("unit", PRICE_UNITS).notNull().default("TON"),
    quantityAvailable: decimal("quantity_available", { precision: 15, scale: 2 }),
    minOrderQty: decimal("min_order_qty", { precision: 15, scale: 2 }),
    status: mysqlEnum("status", PRODUCT_OFFER_STATUSES).notNull().default("ACTIVE"),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("uk_product_offers_biz_catalog").on(t.businessId, t.catalogProductId),
    index("ix_product_offers_status").on(t.status, t.deletedAt),
    index("ix_product_offers_catalog").on(t.catalogProductId),
    foreignKey({
      columns: [t.businessId],
      foreignColumns: [businessProfiles.id],
      name: "fk_po_business",
    })
      .onDelete("cascade")
      .onUpdate("cascade"),
    foreignKey({
      columns: [t.catalogProductId],
      foreignColumns: [catalogProducts.id],
      name: "fk_po_catalog",
    })
      .onDelete("restrict")
      .onUpdate("cascade"),
  ],
);

/** Business-owned drone / combine service & rental offerings with exact base location. */
export const businessEquipmentOfferings = mysqlTable(
  "business_equipment_offerings",
  {
    id: bigPk(),
    businessId: bigint("business_id", { mode: "number", unsigned: true }).notNull(),
    equipmentKind: mysqlEnum("equipment_kind", EQUIPMENT_OFFERING_KINDS).notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    modes: json("modes").$type<Array<(typeof EQUIPMENT_OFFERING_MODES)[number]>>().notNull().default(["SERVICE"]),
    latitude: decimal("latitude", { precision: 10, scale: 7 }).notNull(),
    longitude: decimal("longitude", { precision: 10, scale: 7 }).notNull(),
    provinceId: int("province_id", { unsigned: true }).references(() => provinces.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    cityId: int("city_id", { unsigned: true }).references(() => cities.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    serviceRadiusKm: decimal("service_radius_km", { precision: 8, scale: 2 }),
    pricingBasis: mysqlEnum("pricing_basis", EQUIPMENT_PRICING_BASES).notNull().default("PER_HECTARE"),
    priceRate: decimal("price_rate", { precision: 15, scale: 2 }).notNull(),
    includesOperator: boolean("includes_operator").notNull().default(true),
    isAvailable: boolean("is_available").notNull().default(true),
    status: mysqlEnum("status", EQUIPMENT_OFFERING_STATUSES).notNull().default("ACTIVE"),
    brand: varchar("brand", { length: 100 }),
    model: varchar("model", { length: 100 }),
    manufactureYear: smallint("manufacture_year", { unsigned: true }),
    droneFlightHours: int("drone_flight_hours", { unsigned: true }),
    payloadKg: int("payload_kg", { unsigned: true }),
    tankCapacityL: decimal("tank_capacity_l", { precision: 10, scale: 2 }),
    coverageHectaresPerHour: decimal("coverage_hectares_per_hour", { precision: 10, scale: 2 }),
    operationTypes: json("operation_types").$type<Array<(typeof DRONE_OPERATION_TYPES)[number]>>().default([]),
    certificationNotes: text("certification_notes"),
    operatingHours: int("operating_hours", { unsigned: true }),
    horsepower: int("horsepower", { unsigned: true }),
    headerWidthM: decimal("header_width_m", { precision: 8, scale: 2 }),
    supportedCrops: json("supported_crops").$type<string[]>().default([]),
    grainCapacityKg: int("grain_capacity_kg", { unsigned: true }),
    images: json("images")
      .$type<Array<{ path: string; originalName?: string; mimeType?: string; size?: number }>>()
      .notNull()
      .default([]),
    metadata: json("metadata"),
    promotionTier: tinyint("promotion_tier", { unsigned: true }).notNull().default(0),
    promotionUntil: timestamp("promotion_until", { fsp: 3, mode: "date" }),
    promotionDiscountPercent: decimal("promotion_discount_percent", { precision: 5, scale: 2 }),
    publishedAt: timestamp("published_at", { fsp: 3, mode: "date" }),
    ...timestamps(),
  },
  (t) => [
    index("ix_beo_business").on(t.businessId, t.status),
    index("ix_beo_kind_status").on(t.equipmentKind, t.status, t.isAvailable),
    index("ix_beo_coords").on(t.latitude, t.longitude),
    index("ix_beo_city").on(t.cityId),
    index("ix_beo_promotion_feed").on(t.promotionTier, t.promotionUntil, t.publishedAt),
    foreignKey({
      columns: [t.businessId],
      foreignColumns: [businessProfiles.id],
      name: "fk_beo_business",
    })
      .onDelete("cascade")
      .onUpdate("cascade"),
  ],
);

export const marketplaceRequests = mysqlTable(
  "marketplace_requests",
  {
    id: bigPk(),
    requesterUserId: bigint("requester_user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    kind: mysqlEnum("kind", MARKETPLACE_REQUEST_KINDS).notNull().default("PRODUCT"),
    visibility: mysqlEnum("visibility", MARKETPLACE_REQUEST_VISIBILITIES).notNull().default("OPEN_BID"),
    targetBusinessId: bigint("target_business_id", { mode: "number", unsigned: true }),
    catalogProductId: int("catalog_product_id", { unsigned: true }),
    /** Set for PRICE_INQUIRY — the supplier catalog item being asked about. */
    supplierProductId: bigint("supplier_product_id", { mode: "number", unsigned: true }),
    title: varchar("title", { length: 255 }).notNull(),
    productType: varchar("product_type", { length: 255 }),
    description: text("description"),
    referenceImagePath: varchar("reference_image_path", { length: 512 }),
    quantity: decimal("quantity", { precision: 15, scale: 2 }),
    unit: mysqlEnum("unit", PRICE_UNITS).default("TON"),
    provinceId: int("province_id", { unsigned: true }).references(() => provinces.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    cityId: int("city_id", { unsigned: true }).references(() => cities.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    deliveryMode: mysqlEnum("delivery_mode", MARKETPLACE_REQUEST_DELIVERY_MODES).notNull().default("FLEXIBLE"),
    pricePreference: mysqlEnum("price_preference", MARKETPLACE_REQUEST_PRICE_PREFERENCES).notNull().default("AWAITING_SUPPLIER"),
    budgetPrice: decimal("budget_price", { precision: 15, scale: 2 }),
    targetSupplierRoles: json("target_supplier_roles").$type<string[] | null>(),
    deadlineAt: timestamp("deadline_at", { fsp: 3, mode: "date" }),
    expiresAt: timestamp("expires_at", { fsp: 3, mode: "date" }),
    status: mysqlEnum("status", MARKETPLACE_REQUEST_STATUSES).notNull().default("OPEN"),
    approvalStatus: mysqlEnum("approval_status", APPROVAL_STATUSES).notNull().default("PENDING"),
    /** Buyer has an unread quote reply (PRICE_INQUIRY). */
    requesterUnread: boolean("requester_unread").notNull().default(false),
    /** Supplier has an unread inquiry (PRICE_INQUIRY). */
    supplierUnread: boolean("supplier_unread").notNull().default(false),
    acceptedProposalId: bigint("accepted_proposal_id", { mode: "number", unsigned: true }),
    ...timestamps(),
  },
  (t) => [
    index("ix_mkt_req_requester").on(t.requesterUserId, t.status),
    index("ix_mkt_req_visibility_status").on(t.visibility, t.status, t.createdAt),
    index("ix_mkt_req_approval_status").on(t.approvalStatus, t.status, t.createdAt),
    index("ix_mkt_req_target_biz").on(t.targetBusinessId),
    index("ix_mkt_req_catalog").on(t.catalogProductId),
    index("ix_mkt_req_supplier_product").on(t.supplierProductId),
    index("ix_mkt_req_kind_requester_unread").on(t.kind, t.requesterUserId, t.requesterUnread),
    foreignKey({
      columns: [t.targetBusinessId],
      foreignColumns: [businessProfiles.id],
      name: "fk_mkt_req_target_biz",
    })
      .onDelete("set null")
      .onUpdate("cascade"),
    foreignKey({
      columns: [t.catalogProductId],
      foreignColumns: [catalogProducts.id],
      name: "fk_mkt_req_catalog",
    })
      .onDelete("set null")
      .onUpdate("cascade"),
    foreignKey({
      columns: [t.supplierProductId],
      foreignColumns: [supplierProducts.id],
      name: "fk_mkt_req_supplier_product",
    })
      .onDelete("set null")
      .onUpdate("cascade"),
  ],
);

export const marketplaceProposals = mysqlTable(
  "marketplace_proposals",
  {
    id: bigPk(),
    requestId: bigint("request_id", { mode: "number", unsigned: true }).notNull(),
    businessId: bigint("business_id", { mode: "number", unsigned: true }).notNull(),
    supplierProductId: bigint("supplier_product_id", { mode: "number", unsigned: true }),
    price: decimal("price", { precision: 15, scale: 2 }).notNull(),
    message: text("message"),
    deliveryDays: int("delivery_days", { unsigned: true }),
    availableQty: decimal("available_qty", { precision: 15, scale: 2 }),
    status: mysqlEnum("status", MARKETPLACE_PROPOSAL_STATUSES).notNull().default("PENDING"),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("uk_mkt_prop_request_biz").on(t.requestId, t.businessId),
    index("ix_mkt_prop_business").on(t.businessId, t.status),
    index("ix_mkt_prop_supplier_product").on(t.supplierProductId),
    foreignKey({
      columns: [t.requestId],
      foreignColumns: [marketplaceRequests.id],
      name: "fk_mkt_prop_request",
    })
      .onDelete("cascade")
      .onUpdate("cascade"),
    foreignKey({
      columns: [t.businessId],
      foreignColumns: [businessProfiles.id],
      name: "fk_mkt_prop_business",
    })
      .onDelete("cascade")
      .onUpdate("cascade"),
    foreignKey({
      columns: [t.supplierProductId],
      foreignColumns: [supplierProducts.id],
      name: "fk_mkt_prop_supplier_product",
    })
      .onDelete("set null")
      .onUpdate("cascade"),
  ],
);

export const marketplaceOrders = mysqlTable(
  "marketplace_orders",
  {
    id: bigPk(),
    requestId: bigint("request_id", { mode: "number", unsigned: true }).notNull(),
    proposalId: bigint("proposal_id", { mode: "number", unsigned: true }).notNull(),
    businessId: bigint("business_id", { mode: "number", unsigned: true }).notNull(),
    requesterUserId: bigint("requester_user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    agreedPrice: decimal("agreed_price", { precision: 15, scale: 2 }).notNull(),
    quantity: decimal("quantity", { precision: 15, scale: 2 }),
    unit: mysqlEnum("unit", PRICE_UNITS),
    status: mysqlEnum("status", MARKETPLACE_ORDER_STATUSES).notNull().default("PENDING"),
    ...timestamps(),
  },
  (t) => [
    index("ix_mkt_orders_request").on(t.requestId),
    uniqueIndex("uk_mkt_orders_proposal").on(t.proposalId),
    index("ix_mkt_orders_business").on(t.businessId, t.status),
    index("ix_mkt_orders_requester").on(t.requesterUserId, t.status),
    foreignKey({
      columns: [t.requestId],
      foreignColumns: [marketplaceRequests.id],
      name: "fk_mkt_ord_request",
    })
      .onDelete("restrict")
      .onUpdate("cascade"),
    foreignKey({
      columns: [t.proposalId],
      foreignColumns: [marketplaceProposals.id],
      name: "fk_mkt_ord_proposal",
    })
      .onDelete("restrict")
      .onUpdate("cascade"),
    foreignKey({
      columns: [t.businessId],
      foreignColumns: [businessProfiles.id],
      name: "fk_mkt_ord_business",
    })
      .onDelete("restrict")
      .onUpdate("cascade"),
  ],
);

// Circular FK: supplier_applications.business_profile_id → business_profiles
// (applied after business_profiles exists; drizzle may emit separate alter).
