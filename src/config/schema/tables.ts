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
  mediumtext,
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
  ENTRY_CHANNELS,
  TRACKABLE_ENTITY_TYPES,
  TRACK_EVENT_TYPES,
  EQUIPMENT_TYPE_KINDS,
  FEED_FORMATS,
  FOLLOW_STATUSES,
  LINK_TARGET_TYPES,
  LISTING_ENTITY_TYPES,
  LISTING_PROMOTION_RECORD_SOURCES,
  LISTING_PROMOTION_TYPES,
  LISTING_TYPES,
  PROMOTABLE_ENTITY_TYPES,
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
  SUPPLIER_LISTING_AVAILABILITY_STATUSES,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  TRANSACTION_STATUSES,
  TRANSACTION_TYPES,
  REFERRAL_STATUSES,
  WALLET_HOLD_REASONS,
  WALLET_HOLD_STATUSES,
  WALLET_LOCK_REASONS,
  GATEWAY_PROVIDERS,
  GATEWAY_PAYMENT_PURPOSES,
  GATEWAY_PAYMENT_STATUSES,
  GATEWAY_FULFILLMENT_STATUSES,
  INVOICE_STATUSES,
  INVOICE_SOURCE_TYPES,
  USER_LEGACY_SOURCES,
  USER_RESPONSE_STATUSES,
  VIDEO_ENTITY_TYPES,
  VIDEO_STATUSES,
  OWNER_PRODUCT_PROCESS_STATUSES,
  OWNER_PRODUCT_WEIGHT_UNITS,
  BUSINESS_KINDS,
  LISTING_MODES,
  BUSINESS_APPLICATION_STATUSES,
  BUSINESS_PROFILE_STATUSES,
  BUSINESS_CHILD_STATUSES,
  CAPACITY_PERIODS,
  SUPPLY_VISIBILITIES,
  SUPPLY_REQUEST_KINDS,
  SUPPLY_REQUEST_STATUSES,
  SUPPLY_BID_STATUSES,
  SUPPLY_ORDER_STATUSES,
  SUPPLY_CONTRACT_MODES,
  SUPPLY_PROMOTION_TIERS,
  SUPPLY_PENALTY_BENEFICIARIES,
  SUPPLY_RFP_CREDIT_REASONS,
  SUPPLY_DELIVERY_MODES,
  SUPPLY_DELIVERY_KINDS,
  SUPPLY_PRICE_PREFERENCES,
  SUPPLY_STACK_KINDS,
  INPUTS_ACTIVITY_CATEGORIES,
  INPUTS_ORIGIN_TYPES,
  INPUTS_ITEM_CONDITIONS,
  EQUIPMENT_ACTIVITY_CATEGORIES,
  EQUIPMENT_ITEM_CONDITIONS,
  SUPPLIER_TRUST_VERIFICATION_KINDS,
  SUPPLIER_TRUST_VERIFICATION_STATUSES,
  SERVICE_APPLICATION_STATUSES,
  SERVICE_PROFILE_STATUSES,
  SERVICE_CATEGORIES,
  SERVICE_PRICING_BASES,
  SERVICE_REQUEST_KINDS,
  SERVICE_REQUEST_STATUSES,
  SERVICE_CANCEL_PARTIES,
  SERVICE_QUOTE_STATUSES,
  SERVICE_AVAILABILITY_SLOT_STATUSES,
  SERVICE_OUTAGE_STATUSES,
  SERVICE_PRESENCE_STATUSES,
  SERVICE_PRESENCE_SOURCES,
  GREENHOUSE_PLANT_KINDS,
  GREENHOUSE_SUPPLY_MODES,
  GREENHOUSE_STAGES,
  GREENHOUSE_NURSERY_UNITS,
  GREENHOUSE_CAPACITY_INTENTS,
  GREENHOUSE_VISIBILITIES,
  GREENHOUSE_LISTING_STATUSES,
  GREENHOUSE_POOL_STATUSES,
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
    lastEntryChannel: mysqlEnum("last_entry_channel", ENTRY_CHANNELS).notNull().default("unknown"),
    lastEntryPath: varchar("last_entry_path", { length: 500 }),
    lastEntryAt: timestamp("last_entry_at", { fsp: 3, mode: "date" }),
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
    index("ix_users_last_entry_channel").on(t.lastEntryChannel),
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
    orderCode: varchar("order_code", { length: 20 }).notNull(),
    status: mysqlEnum("status", STATUSES).notNull().default("INACTIVE"),
    approvalStatus: mysqlEnum("approval_status", APPROVAL_STATUSES).notNull().default("PENDING"),
    approvalRejectReason: text("approval_reject_reason"),
    publishedAt: timestamp("published_at", { fsp: 3, mode: "date" }),
    /** Admin-set end of the public window. Null falls back to platform listing_expiry days. */
    expiresAt: timestamp("expires_at", { fsp: 3, mode: "date" }),
    /** Set while the owner has archived the row. Public feeds hide it; the row is not deleted. */
    archivedAt: timestamp("archived_at", { fsp: 3, mode: "date" }),
    /** Paid promotion bump. Feed recency uses this ahead of published_at; it does not move expiry. */
    lastBumpedAt: timestamp("last_bumped_at", { fsp: 3, mode: "date" }),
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
    index("ix_classified_listings_archived_at").on(t.archivedAt),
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
    orderCode: varchar("order_code", { length: 20 }).notNull(),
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
    /** PRE_SALE only: 1–30 days until stock-inquiry display (default 15). */
    preSaleDays: tinyint("pre_sale_days", { unsigned: true }),
    /**
     * Seller harvest duration for BEFORE_HARVEST / READY_TO_HARVEST / HARVESTING.
     * Null falls back to 15. Cap 60. HARVESTED ignores this and uses 30.
     */
    harvestWindowDays: tinyint("harvest_window_days", { unsigned: true }),
    isFixedPrice: boolean("is_fixed_price").notNull().default(true),
    isNegotiable: boolean("is_negotiable").notNull().default(false),
    isExchangeable: boolean("is_exchangeable").notNull().default(false),
    discount: decimal("discount", { precision: 5, scale: 2 }),
    publishedAt: timestamp("published_at", { fsp: 3, mode: "date" }),
    /** Admin-set end of the public window. Null falls back to platform listing_expiry days. */
    expiresAt: timestamp("expires_at", { fsp: 3, mode: "date" }),
    /** Set while the owner has archived the row. Public feeds hide it; the row is not deleted. */
    archivedAt: timestamp("archived_at", { fsp: 3, mode: "date" }),
    /** Paid promotion bump. Feed recency uses this ahead of published_at; it does not move expiry. */
    lastBumpedAt: timestamp("last_bumped_at", { fsp: 3, mode: "date" }),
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
    index("ix_opr_published_at").on(t.publishedAt),
    ...publishableFeedIndexes("owner_product_registrations", t),
    index("ix_opr_category_feed").on(t.categoryId, t.status, t.approvalStatus),
    index("ix_opr_created_at").on(t.createdAt),
    index("ix_opr_promotion_feed").on(t.promotionTier, t.promotionUntil, t.publishedAt),
    index("ix_opr_process_status").on(t.processStatus, t.harvestedAt),
    index("ix_opr_archived_at").on(t.archivedAt),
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

/* classified listing equipment specs (sale/rental ads — not the removed drone/combine marketplace) */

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

export const podcastGroups = mysqlTable(
  "podcast_groups",
  {
    id: intPk(),
    title: varchar("title", { length: 255 }).notNull(),
    slug: varchar("slug", { length: 255 }).notNull(),
    description: text("description"),
    coverImagePath: varchar("cover_image_path", { length: 512 }),
    sortOrder: int("sort_order").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("uk_podcast_groups_slug").on(t.slug),
    index("ix_podcast_groups_active_sort").on(t.isActive, t.sortOrder),
  ],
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
    body: mediumtext("body"),
    coverImagePath: varchar("cover_image_path", { length: 512 }),
    audioPath: varchar("audio_path", { length: 512 }),
    videoPublicId: varchar("video_public_id", { length: 64 }),
    durationSeconds: int("duration_seconds", { unsigned: true }),
    episodeNumber: int("episode_number", { unsigned: true }),
    podcastGroupId: int("podcast_group_id", { unsigned: true }).references(() => podcastGroups.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    previousEpisodeId: bigint("previous_episode_id", { mode: "number", unsigned: true }),
    nextEpisodeId: bigint("next_episode_id", { mode: "number", unsigned: true }),
    hostName: varchar("host_name", { length: 255 }),
    guestName: varchar("guest_name", { length: 255 }),
    guestTitle: varchar("guest_title", { length: 512 }),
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
    index("ix_articles_podcast_group").on(t.podcastGroupId),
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

/** Immutable history of listing promotion purchases / admin grants / clears. */
export const listingPromotionRecords = mysqlTable(
  "listing_promotion_records",
  {
    id: bigPk(),
    userId: bigint("user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    actorUserId: bigint("actor_user_id", { mode: "number", unsigned: true }).references(() => users.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    entityType: mysqlEnum("entity_type", PROMOTABLE_ENTITY_TYPES).notNull(),
    listingId: bigint("listing_id", { mode: "number", unsigned: true }).notNull(),
    promotionType: mysqlEnum("promotion_type", LISTING_PROMOTION_TYPES),
    source: mysqlEnum("source", LISTING_PROMOTION_RECORD_SOURCES).notNull(),
    amount: decimal("amount", { precision: 14, scale: 2 }),
    specialSaleDays: int("special_sale_days", { unsigned: true }),
    promotionTier: tinyint("promotion_tier", { unsigned: true }).notNull().default(0),
    promotionUntil: timestamp("promotion_until", { fsp: 3, mode: "date" }),
    promotionDiscountPercent: decimal("promotion_discount_percent", { precision: 5, scale: 2 }),
    promotionStyleBadge: varchar("promotion_style_badge", { length: 64 }),
    previousTier: tinyint("previous_tier", { unsigned: true }),
    previousUntil: timestamp("previous_until", { fsp: 3, mode: "date" }),
    ...timestamps(),
  },
  (t) => [
    index("ix_lpr_user_created").on(t.userId, t.createdAt),
    index("ix_lpr_listing").on(t.entityType, t.listingId, t.createdAt),
    index("ix_lpr_source_created").on(t.source, t.createdAt),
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
    /** Cash balance — may go negative down to -creditLimit (platform debt). Used for shopping later. */
    balance: decimal("balance", { precision: 14, scale: 2 }).notNull().default("0"),
    /**
     * Promo / referral bonus (≥ 0). Not withdrawable. Only for ads, upgrades, RFP packs — never shopping.
     */
    bonusBalance: decimal("bonus_balance", { precision: 14, scale: 2 }).notNull().default("0"),
    /** Max debt allowed: spending allowed while balance >= -creditLimit. */
    creditLimit: decimal("credit_limit", { precision: 14, scale: 2 }).notNull().default("0"),
    /** Escrow / reserved funds (≥ 0). Never negative. Not withdrawable. */
    balanceHeld: decimal("balance_held", { precision: 14, scale: 2 }).notNull().default("0"),
    currencyCode: char("currency_code", { length: 3 }).notNull().default("IRR"),
    isLocked: boolean("is_locked").notNull().default(false),
    lockReason: mysqlEnum("lock_reason", WALLET_LOCK_REASONS),
    lockedAt: timestamp("locked_at", { fsp: 3, mode: "date" }),
    ...timestamps(),
  },
  (t) => [uniqueIndex("uk_wallets_user_id").on(t.userId)],
);

export const walletHolds = mysqlTable(
  "wallet_holds",
  {
    id: bigPk(),
    walletId: bigint("wallet_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => wallets.id, { onDelete: "cascade", onUpdate: "cascade" }),
    userId: bigint("user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    amount: decimal("amount", { precision: 14, scale: 2 }).notNull(),
    reason: mysqlEnum("reason", WALLET_HOLD_REASONS).notNull().default("OTHER"),
    status: mysqlEnum("status", WALLET_HOLD_STATUSES).notNull().default("ACTIVE"),
    referenceType: varchar("reference_type", { length: 64 }),
    referenceId: varchar("reference_id", { length: 64 }),
    description: text("description"),
    releasedAt: timestamp("released_at", { fsp: 3, mode: "date" }),
    forfeitedAt: timestamp("forfeited_at", { fsp: 3, mode: "date" }),
    ...timestamps(),
  },
  (t) => [
    index("ix_wallet_holds_wallet_status").on(t.walletId, t.status),
    index("ix_wallet_holds_user_status").on(t.userId, t.status),
    index("ix_wallet_holds_reference").on(t.referenceType, t.referenceId),
  ],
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
    bonusAfter: decimal("bonus_after", { precision: 14, scale: 2 }),
    heldAfter: decimal("held_after", { precision: 14, scale: 2 }),
    referenceCode: varchar("reference_code", { length: 100 }),
    referenceType: varchar("reference_type", { length: 64 }),
    referenceId: varchar("reference_id", { length: 64 }),
    holdId: bigint("hold_id", { mode: "number", unsigned: true }).references(() => walletHolds.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    description: text("description"),
    processedAt: timestamp("processed_at", { fsp: 3, mode: "date" }),
    ...timestamps(),
  },
  (t) => [
    index("ix_wallet_transactions_wallet_id").on(t.walletId),
    index("ix_wallet_transactions_order_id").on(t.orderId),
    index("ix_wallet_transactions_type_status").on(t.type, t.status),
    index("ix_wallet_transactions_created_at").on(t.createdAt),
    index("ix_wallet_transactions_reference_code").on(t.referenceCode),
  ],
);

/** One shareable invite code per user (max 5 successful invites by default). */
export const referralCodes = mysqlTable(
  "referral_codes",
  {
    id: bigPk(),
    userId: bigint("user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    code: varchar("code", { length: 16 }).notNull(),
    maxInvites: int("max_invites").notNull().default(5),
    inviteCount: int("invite_count").notNull().default(0),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("uk_referral_codes_user_id").on(t.userId),
    uniqueIndex("uk_referral_codes_code").on(t.code),
  ],
);

/** Completed invite → invitee mapping (one referral per invitee). */
export const referrals = mysqlTable(
  "referrals",
  {
    id: bigPk(),
    referrerUserId: bigint("referrer_user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    inviteeUserId: bigint("invitee_user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    code: varchar("code", { length: 16 }).notNull(),
    bonusAmount: decimal("bonus_amount", { precision: 14, scale: 2 }).notNull(),
    status: mysqlEnum("status", REFERRAL_STATUSES).notNull().default("COMPLETED"),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("uk_referrals_invitee").on(t.inviteeUserId),
    index("ix_referrals_referrer").on(t.referrerUserId),
    index("ix_referrals_code").on(t.code),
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

/** Formal billing invoices issued from gateway payments or wallet purchases. */
export const invoices = mysqlTable(
  "invoices",
  {
    id: bigPk(),
    publicId: char("public_id", { length: 36 }).notNull(),
    userId: bigint("user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "restrict", onUpdate: "cascade" }),
    status: mysqlEnum("status", INVOICE_STATUSES).notNull().default("ISSUED"),
    sourceType: mysqlEnum("source_type", INVOICE_SOURCE_TYPES).notNull(),
    sourceId: varchar("source_id", { length: 64 }),
    amount: decimal("amount", { precision: 14, scale: 2 }).notNull(),
    currencyCode: char("currency_code", { length: 3 }).notNull().default("IRR"),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    lineItems: json("line_items"),
    metadata: json("metadata"),
    issuedAt: timestamp("issued_at", { fsp: 3, mode: "date" }).notNull(),
    voidedAt: timestamp("voided_at", { fsp: 3, mode: "date" }),
    issuedByAdminId: bigint("issued_by_admin_id", { mode: "number", unsigned: true }).references(() => users.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("uk_invoices_public_id").on(t.publicId),
    uniqueIndex("uk_invoices_source").on(t.sourceType, t.sourceId),
    index("ix_invoices_user_status").on(t.userId, t.status),
    index("ix_invoices_issued_at").on(t.issuedAt),
  ],
);

/** Phones that cannot sign in or receive an ad/product, including from admin. */
export const blockedPhones = mysqlTable(
  "blocked_phones",
  {
    id: bigPk(),
    phone: varchar("phone", { length: 20 }).notNull(),
    note: varchar("note", { length: 255 }),
    ...timestamps(),
  },
  (t) => [uniqueIndex("uk_blocked_phones_phone").on(t.phone)],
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
    /** Go-live time; public /videos feed hides until `publishedAt <= now` (future = scheduled). */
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
    /** Independent carousel order on the landing page. Unrelated to prices-page displayOrder. */
    landingOrder: int("landing_order").notNull().default(0),
    isFeatured: boolean("is_featured").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: createdAtCol(),
  },
  (t) => [
    uniqueIndex("uk_market_hub_tracked_items").on(t.hubId, t.commodityId, t.variantId),
    index("ix_market_hub_tracked_items_hub_order").on(t.hubId, t.displayOrder),
    index("ix_market_hub_tracked_items_landing_order").on(t.landingOrder),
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
    /** Manual signed change % vs prior period; null = hide badge (not auto-calculated). */
    changePercent: decimal("change_percent", { precision: 8, scale: 2 }),
    /** When true, public UI shows «عرضه و تقاضا» and hides prices and change %. */
    isSupplyDemand: boolean("is_supply_demand").notNull().default(false),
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
    imageUrl: varchar("image_url", { length: 500 }),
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

/** Browser Web Push subscription. One row per device endpoint. */
export const webPushSubscriptions = mysqlTable(
  "web_push_subscriptions",
  {
    id: bigPk(),
    userId: bigint("user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    endpoint: varchar("endpoint", { length: 512 }).notNull(),
    p256dh: varchar("p256dh", { length: 255 }).notNull(),
    auth: varchar("auth", { length: 255 }).notNull(),
    userAgent: varchar("user_agent", { length: 255 }),
    createdAt: createdAtCol(),
    updatedAt: updatedAtCol(),
  },
  (t) => [
    uniqueIndex("uk_web_push_subscriptions_endpoint").on(t.endpoint),
    index("ix_web_push_subscriptions_user").on(t.userId),
  ],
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
    /** Optional discriminator for multi-stack entities (e.g. BUSINESS → PRODUCT|INPUTS|EQUIPMENT). */
    entityKind: varchar("entity_kind", { length: 32 }),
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
    entryChannel: mysqlEnum("entry_channel", ENTRY_CHANNELS).notNull().default("unknown"),
    entryPath: varchar("entry_path", { length: 500 }),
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
    index("ix_anonymous_sessions_entry_channel").on(t.entryChannel),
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

/* business platform — thin parent shell + isolated PRODUCT / INPUTS / EQUIPMENT stacks */
export const businessProfiles = mysqlTable(
  "business_profiles",
  {
    id: bigPk(),
    ownerUserId: bigint("owner_user_id", { mode: "number", unsigned: true }).references(() => users.id, {
      onDelete: "cascade",
      onUpdate: "cascade",
    }),
    slug: varchar("slug", { length: 220 }).notNull(),
    contactPhone: varchar("contact_phone", { length: 20 }),
    /** Public support line for a platform-owned store. Not a login. */
    supportPhone: varchar("support_phone", { length: 20 }),
    whatsappPhone: varchar("whatsapp_phone", { length: 20 }),
    websiteUrl: varchar("website_url", { length: 512 }),
    instagramUrl: varchar("instagram_url", { length: 512 }),
    telegramUrl: varchar("telegram_url", { length: 512 }),
    provinceId: int("province_id", { unsigned: true }).references(() => provinces.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    cityId: int("city_id", { unsigned: true }).references(() => cities.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    latitude: decimal("latitude", { precision: 10, scale: 7 }),
    longitude: decimal("longitude", { precision: 10, scale: 7 }),
    address: varchar("address", { length: 500 }),
    status: mysqlEnum("status", BUSINESS_PROFILE_STATUSES).notNull().default("ACTIVE"),
    /** Set by admin when suspending; cleared on reactivate. Shown to owner. */
    statusReason: text("status_reason"),
    /** 1 = unverified, 2 = green (docs approved), 3 = gold (admin + score). */
    trustLevel: tinyint("trust_level", { unsigned: true }).notNull().default(1),
    /** Optional admin score used when promoting to gold. */
    trustScore: smallint("trust_score", { unsigned: true }),
    /** Policy snapshot: min collateral required for escrow eligibility. */
    collateralRequired: decimal("collateral_required", { precision: 14, scale: 2 }).notNull().default("0"),
    /** Denormalized sum of ACTIVE SUPPLIER_COLLATERAL holds. */
    collateralHeldAmount: decimal("collateral_held_amount", { precision: 14, scale: 2 }).notNull().default("0"),
    escrowEligible: boolean("escrow_eligible").notNull().default(false),
    strikeCount: int("strike_count", { unsigned: true }).notNull().default(0),
    escrowBannedAt: timestamp("escrow_banned_at", { fsp: 3, mode: "date" }),
    publishedAt: timestamp("published_at", { fsp: 3, mode: "date" }),
    listingMode: mysqlEnum("listing_mode", LISTING_MODES).notNull().default("INQUIRY"),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("uk_business_profiles_slug").on(t.slug),
    index("ix_business_profiles_owner").on(t.ownerUserId, t.deletedAt),
    index("ix_business_profiles_status").on(t.status, t.deletedAt),
    index("ix_business_profiles_city").on(t.cityId),
    index("ix_business_profiles_trust").on(t.trustLevel, t.status),
    index("ix_business_profiles_escrow").on(t.escrowEligible, t.escrowBannedAt),
    index("ix_business_profiles_listing_mode").on(t.listingMode),
  ],
);

/** Pending phone confirmation before a platform-owned store gets an owner. */
export const businessOwnerClaims = mysqlTable(
  "business_owner_claims",
  {
    id: bigPk(),
    businessId: bigint("business_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => businessProfiles.id, { onDelete: "cascade", onUpdate: "cascade" }),
    phone: varchar("phone", { length: 20 }).notNull(),
    otpCode: varchar("otp_code", { length: 10 }).notNull(),
    otpExpiry: timestamp("otp_expiry", { fsp: 3, mode: "date" }).notNull(),
    otpTryCount: int("otp_try_count").notNull().default(0),
    createdBy: bigint("created_by", { mode: "number", unsigned: true }).references(() => users.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    createdAt: createdAtCol(),
    updatedAt: updatedAtCol(),
  },
  (t) => [uniqueIndex("uk_business_owner_claims_business").on(t.businessId)],
);

export const listingBuyLinks = mysqlTable(
  "listing_buy_links",
  {
    id: bigPk(),
    kind: mysqlEnum("kind", BUSINESS_KINDS).notNull(),
    listingId: bigint("listing_id", { mode: "number", unsigned: true }).notNull(),
    url: varchar("url", { length: 512 }).notNull(),
    ...timestamps(),
  },
  (t) => [uniqueIndex("uk_listing_buy_links_kind_listing").on(t.kind, t.listingId)],
);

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
    kind: mysqlEnum("kind", SUPPLIER_TRUST_VERIFICATION_KINDS).notNull().default("SPECIALTY"),
    targetLevel: tinyint("target_level", { unsigned: true }).notNull().default(2),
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
    index("ix_stv_national_id").on(t.nationalId),
  ],
);

export const businessApplications = mysqlTable(
  "business_applications",
  {
    id: bigPk(),
    userId: bigint("user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    kind: mysqlEnum("kind", BUSINESS_KINDS).notNull(),
    status: mysqlEnum("status", BUSINESS_APPLICATION_STATUSES).notNull().default("DRAFT"),
    displayName: varchar("display_name", { length: 200 }).notNull(),
    description: text("description"),
    contactPhone: varchar("contact_phone", { length: 20 }).notNull(),
    whatsappPhone: varchar("whatsapp_phone", { length: 20 }),
    websiteUrl: varchar("website_url", { length: 512 }),
    instagramUrl: varchar("instagram_url", { length: 512 }),
    telegramUrl: varchar("telegram_url", { length: 512 }),
    provinceId: int("province_id", { unsigned: true }).references(() => provinces.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    cityId: int("city_id", { unsigned: true }).references(() => cities.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    latitude: decimal("latitude", { precision: 10, scale: 7 }),
    longitude: decimal("longitude", { precision: 10, scale: 7 }),
    address: varchar("address", { length: 500 }),
    logoPath: varchar("logo_path", { length: 512 }),
    coverPath: varchar("cover_path", { length: 512 }),
    galleryPaths: json("gallery_paths").$type<string[]>().notNull().default([]),
    videoPublicId: char("video_public_id", { length: 36 }),
    kindPayload: json("kind_payload").$type<Record<string, unknown>>().notNull(),
    termsAcceptedAt: timestamp("terms_accepted_at", { fsp: 3, mode: "date" }),
    rejectReason: text("reject_reason"),
    reviewedBy: bigint("reviewed_by", { mode: "number", unsigned: true }).references(() => users.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    reviewedAt: timestamp("reviewed_at", { fsp: 3, mode: "date" }),
    businessId: bigint("business_id", { mode: "number", unsigned: true }).references(() => businessProfiles.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    ...timestamps(),
  },
  (t) => [
    index("ix_business_apps_user_kind_status").on(t.userId, t.kind, t.status),
    index("ix_business_apps_kind_status").on(t.kind, t.status, t.createdAt),
    index("ix_business_apps_business").on(t.businessId),
  ],
);

export const productBusinessProfiles = mysqlTable(
  "product_business_profiles",
  {
    businessId: bigint("business_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => businessProfiles.id, { onDelete: "cascade", onUpdate: "cascade" }),
    status: mysqlEnum("status", BUSINESS_CHILD_STATUSES).notNull().default("ACTIVE"),
    roles: json("roles").$type<string[]>().notNull().default([]),
    activityCategories: json("activity_categories").$type<string[]>().notNull().default([]),
    transactionTypes: json("transaction_types").$type<string[]>().notNull().default([]),
    cooperationTypes: json("cooperation_types").$type<string[]>().notNull().default([]),
    paymentTerms: json("payment_terms").$type<string[]>().notNull().default([]),
    coverageProvinceIds: json("coverage_province_ids").$type<number[]>().notNull().default([]),
    coverageNationwide: boolean("coverage_nationwide").notNull().default(false),
    coverageExport: boolean("coverage_export").notNull().default(false),
    coverageNotes: text("coverage_notes"),
    provinceId: int("province_id", { unsigned: true }).references(() => provinces.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    cityId: int("city_id", { unsigned: true }).references(() => cities.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    latitude: decimal("latitude", { precision: 10, scale: 7 }),
    longitude: decimal("longitude", { precision: 10, scale: 7 }),
    address: varchar("address", { length: 500 }),
    capacityAmount: decimal("capacity_amount", { precision: 15, scale: 2 }),
    capacityUnit: mysqlEnum("capacity_unit", PRICE_UNITS),
    capacityPeriod: mysqlEnum("capacity_period", CAPACITY_PERIODS),
    yearsOfExperience: int("years_of_experience", { unsigned: true }),
    interestTags: json("interest_tags").$type<string[]>().notNull().default([]),
    name: varchar("name", { length: 200 }).notNull(),
    description: text("description"),
    logoPath: varchar("logo_path", { length: 500 }),
    coverPath: varchar("cover_path", { length: 500 }),
    galleryPaths: json("gallery_paths").$type<string[]>().notNull().default([]),
    videoPublicId: char("video_public_id", { length: 36 }),
    createdAt: createdAtCol(),
    updatedAt: updatedAtCol(),
  },
  (t) => [
    primaryKey({ columns: [t.businessId], name: "pk_product_business_profiles" }),
    index("ix_product_business_profiles_city").on(t.cityId),
  ],
);

export const inputsBusinessProfiles = mysqlTable(
  "inputs_business_profiles",
  {
    businessId: bigint("business_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => businessProfiles.id, { onDelete: "cascade", onUpdate: "cascade" }),
    status: mysqlEnum("status", BUSINESS_CHILD_STATUSES).notNull().default("ACTIVE"),
    roles: json("roles").$type<string[]>().notNull().default([]),
    activityCategories: json("activity_categories").$type<string[]>().notNull().default([]),
    transactionTypes: json("transaction_types").$type<string[]>().notNull().default([]),
    cooperationTypes: json("cooperation_types").$type<string[]>().notNull().default([]),
    paymentTerms: json("payment_terms").$type<string[]>().notNull().default([]),
    coverageProvinceIds: json("coverage_province_ids").$type<number[]>().notNull().default([]),
    coverageNationwide: boolean("coverage_nationwide").notNull().default(false),
    coverageExport: boolean("coverage_export").notNull().default(false),
    coverageNotes: text("coverage_notes"),
    provinceId: int("province_id", { unsigned: true }).references(() => provinces.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    cityId: int("city_id", { unsigned: true }).references(() => cities.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    latitude: decimal("latitude", { precision: 10, scale: 7 }),
    longitude: decimal("longitude", { precision: 10, scale: 7 }),
    address: varchar("address", { length: 500 }),
    capacityAmount: decimal("capacity_amount", { precision: 15, scale: 2 }),
    capacityUnit: mysqlEnum("capacity_unit", PRICE_UNITS),
    capacityPeriod: mysqlEnum("capacity_period", CAPACITY_PERIODS),
    yearsOfExperience: int("years_of_experience", { unsigned: true }),
    interestTags: json("interest_tags").$type<string[]>().notNull().default([]),
    name: varchar("name", { length: 200 }).notNull(),
    description: text("description"),
    logoPath: varchar("logo_path", { length: 500 }),
    coverPath: varchar("cover_path", { length: 500 }),
    galleryPaths: json("gallery_paths").$type<string[]>().notNull().default([]),
    videoPublicId: char("video_public_id", { length: 36 }),
    createdAt: createdAtCol(),
    updatedAt: updatedAtCol(),
  },
  (t) => [
    primaryKey({ columns: [t.businessId], name: "pk_inputs_business_profiles" }),
    index("ix_inputs_business_profiles_city").on(t.cityId),
  ],
);

export const productSupplierListings = mysqlTable(
  "product_supplier_listings",
  {
    id: bigPk(),
    businessId: bigint("business_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => businessProfiles.id, { onDelete: "cascade", onUpdate: "cascade" }),
    categoryId: int("category_id", { unsigned: true }).references(() => categories.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    unit: mysqlEnum("unit", PRICE_UNITS).notNull().default("TON"),
    basePrice: decimal("base_price", { precision: 18, scale: 2 }),
    discount: decimal("discount", { precision: 5, scale: 2 }),
    priceUnit: mysqlEnum("price_unit", PRICE_UNITS),
    minOrderQty: decimal("min_order_qty", { precision: 15, scale: 2 }),
    minOrderUnit: mysqlEnum("min_order_unit", PRICE_UNITS),
    capacityNotes: text("capacity_notes"),
    capacityAmount: decimal("capacity_amount", { precision: 15, scale: 2 }),
    capacityUnit: mysqlEnum("capacity_unit", PRICE_UNITS),
    capacityPeriod: mysqlEnum("capacity_period", CAPACITY_PERIODS),
    seasonalityNotes: text("seasonality_notes"),
    packagingNotes: text("packaging_notes"),
    variety: varchar("variety", { length: 120 }),
    grade: varchar("grade", { length: 80 }),
    originRegion: varchar("origin_region", { length: 160 }),
    moistureNotes: text("moisture_notes"),
    status: mysqlEnum("status", STATUSES).notNull().default("INACTIVE"),
    approvalStatus: mysqlEnum("approval_status", APPROVAL_STATUSES).notNull().default("PENDING"),
    approvalRejectReason: text("approval_reject_reason"),
    availabilityStatus: mysqlEnum("availability_status", SUPPLIER_LISTING_AVAILABILITY_STATUSES)
      .notNull()
      .default("READY"),
    publishedAt: timestamp("published_at", { fsp: 3, mode: "date" }),
    ...timestamps(),
  },
  (t) => [
    index("ix_product_listings_business").on(t.businessId, t.status, t.deletedAt),
    index("ix_product_listings_category").on(t.categoryId, t.status, t.deletedAt),
    index("ix_product_listings_published").on(t.status, t.publishedAt),
    ...publishableFeedIndexes("product_supplier_listings", t),
  ],
);

export const productSupplierListingMedia = mysqlTable(
  "product_supplier_listing_media",
  {
    id: bigPk(),
    listingId: bigint("listing_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => productSupplierListings.id, { onDelete: "cascade", onUpdate: "cascade" }),
    filePath: varchar("file_path", { length: 512 }).notNull(),
    mediaKind: mysqlEnum("media_kind", MEDIA_KINDS).notNull().default("IMAGE"),
    sortOrder: int("sort_order").notNull().default(0),
    ...timestamps(),
  },
  (t) => [index("ix_pslm_listing_sort").on(t.listingId, t.sortOrder)],
);

export const inputsSupplierListings = mysqlTable(
  "inputs_supplier_listings",
  {
    id: bigPk(),
    businessId: bigint("business_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => businessProfiles.id, { onDelete: "cascade", onUpdate: "cascade" }),
    categoryId: int("category_id", { unsigned: true }).references(() => categories.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    unit: mysqlEnum("unit", PRICE_UNITS).notNull().default("KG"),
    basePrice: decimal("base_price", { precision: 18, scale: 2 }),
    discount: decimal("discount", { precision: 5, scale: 2 }),
    priceUnit: mysqlEnum("price_unit", PRICE_UNITS),
    minOrderQty: decimal("min_order_qty", { precision: 15, scale: 2 }),
    minOrderUnit: mysqlEnum("min_order_unit", PRICE_UNITS),
    capacityNotes: text("capacity_notes"),
    capacityAmount: decimal("capacity_amount", { precision: 15, scale: 2 }),
    capacityUnit: mysqlEnum("capacity_unit", PRICE_UNITS),
    capacityPeriod: mysqlEnum("capacity_period", CAPACITY_PERIODS),
    seasonalityNotes: text("seasonality_notes"),
    packagingNotes: text("packaging_notes"),
    activityCategory: mysqlEnum("activity_category", INPUTS_ACTIVITY_CATEGORIES).notNull().default("FERTILIZER"),
    brand: varchar("brand", { length: 120 }),
    originType: mysqlEnum("origin_type", INPUTS_ORIGIN_TYPES),
    originCountry: varchar("origin_country", { length: 120 }),
    itemCondition: mysqlEnum("item_condition", INPUTS_ITEM_CONDITIONS),
    packSize: varchar("pack_size", { length: 80 }),
    specs: json("specs").$type<Record<string, string>>().notNull().default({}),
    status: mysqlEnum("status", STATUSES).notNull().default("INACTIVE"),
    approvalStatus: mysqlEnum("approval_status", APPROVAL_STATUSES).notNull().default("PENDING"),
    approvalRejectReason: text("approval_reject_reason"),
    availabilityStatus: mysqlEnum("availability_status", SUPPLIER_LISTING_AVAILABILITY_STATUSES)
      .notNull()
      .default("READY"),
    publishedAt: timestamp("published_at", { fsp: 3, mode: "date" }),
    ...timestamps(),
  },
  (t) => [
    index("ix_inputs_listings_business").on(t.businessId, t.status, t.deletedAt),
    index("ix_inputs_listings_category").on(t.categoryId, t.status, t.deletedAt),
    index("ix_inputs_listings_published").on(t.status, t.publishedAt),
    index("ix_inputs_listings_activity").on(t.activityCategory, t.status, t.deletedAt),
    ...publishableFeedIndexes("inputs_supplier_listings", t),
  ],
);

export const inputsSupplierListingMedia = mysqlTable(
  "inputs_supplier_listing_media",
  {
    id: bigPk(),
    listingId: bigint("listing_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => inputsSupplierListings.id, { onDelete: "cascade", onUpdate: "cascade" }),
    filePath: varchar("file_path", { length: 512 }).notNull(),
    mediaKind: mysqlEnum("media_kind", MEDIA_KINDS).notNull().default("IMAGE"),
    sortOrder: int("sort_order").notNull().default(0),
    ...timestamps(),
  },
  (t) => [index("ix_islm_listing_sort").on(t.listingId, t.sortOrder)],
);

export const equipmentBusinessProfiles = mysqlTable(
  "equipment_business_profiles",
  {
    businessId: bigint("business_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => businessProfiles.id, { onDelete: "cascade", onUpdate: "cascade" }),
    status: mysqlEnum("status", BUSINESS_CHILD_STATUSES).notNull().default("ACTIVE"),
    roles: json("roles").$type<string[]>().notNull().default([]),
    activityCategories: json("activity_categories").$type<string[]>().notNull().default([]),
    transactionTypes: json("transaction_types").$type<string[]>().notNull().default([]),
    cooperationTypes: json("cooperation_types").$type<string[]>().notNull().default([]),
    paymentTerms: json("payment_terms").$type<string[]>().notNull().default([]),
    coverageProvinceIds: json("coverage_province_ids").$type<number[]>().notNull().default([]),
    coverageNationwide: boolean("coverage_nationwide").notNull().default(false),
    coverageExport: boolean("coverage_export").notNull().default(false),
    coverageNotes: text("coverage_notes"),
    provinceId: int("province_id", { unsigned: true }).references(() => provinces.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    cityId: int("city_id", { unsigned: true }).references(() => cities.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    latitude: decimal("latitude", { precision: 10, scale: 7 }),
    longitude: decimal("longitude", { precision: 10, scale: 7 }),
    address: varchar("address", { length: 500 }),
    capacityAmount: decimal("capacity_amount", { precision: 15, scale: 2 }),
    capacityUnit: mysqlEnum("capacity_unit", PRICE_UNITS),
    capacityPeriod: mysqlEnum("capacity_period", CAPACITY_PERIODS),
    yearsOfExperience: int("years_of_experience", { unsigned: true }),
    interestTags: json("interest_tags").$type<string[]>().notNull().default([]),
    name: varchar("name", { length: 200 }).notNull(),
    description: text("description"),
    logoPath: varchar("logo_path", { length: 500 }),
    coverPath: varchar("cover_path", { length: 500 }),
    galleryPaths: json("gallery_paths").$type<string[]>().notNull().default([]),
    videoPublicId: char("video_public_id", { length: 36 }),
    createdAt: createdAtCol(),
    updatedAt: updatedAtCol(),
  },
  (t) => [
    primaryKey({ columns: [t.businessId], name: "pk_equipment_business_profiles" }),
    index("ix_equipment_business_profiles_city").on(t.cityId),
  ],
);

export const equipmentSupplierListings = mysqlTable(
  "equipment_supplier_listings",
  {
    id: bigPk(),
    businessId: bigint("business_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => businessProfiles.id, { onDelete: "cascade", onUpdate: "cascade" }),
    categoryId: int("category_id", { unsigned: true }).references(() => categories.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    unit: mysqlEnum("unit", PRICE_UNITS).notNull().default("UNIT"),
    basePrice: decimal("base_price", { precision: 18, scale: 2 }),
    discount: decimal("discount", { precision: 5, scale: 2 }),
    priceUnit: mysqlEnum("price_unit", PRICE_UNITS),
    minOrderQty: decimal("min_order_qty", { precision: 15, scale: 2 }),
    minOrderUnit: mysqlEnum("min_order_unit", PRICE_UNITS),
    capacityNotes: text("capacity_notes"),
    capacityAmount: decimal("capacity_amount", { precision: 15, scale: 2 }),
    capacityUnit: mysqlEnum("capacity_unit", PRICE_UNITS),
    capacityPeriod: mysqlEnum("capacity_period", CAPACITY_PERIODS),
    seasonalityNotes: text("seasonality_notes"),
    packagingNotes: text("packaging_notes"),
    activityCategory: mysqlEnum("activity_category", EQUIPMENT_ACTIVITY_CATEGORIES).notNull().default("SPECIALTY"),
    brand: varchar("brand", { length: 120 }),
    originType: mysqlEnum("origin_type", INPUTS_ORIGIN_TYPES),
    originCountry: varchar("origin_country", { length: 120 }),
    itemCondition: mysqlEnum("item_condition", EQUIPMENT_ITEM_CONDITIONS),
    packSize: varchar("pack_size", { length: 80 }),
    specs: json("specs").$type<Record<string, string>>().notNull().default({}),
    status: mysqlEnum("status", STATUSES).notNull().default("INACTIVE"),
    approvalStatus: mysqlEnum("approval_status", APPROVAL_STATUSES).notNull().default("PENDING"),
    approvalRejectReason: text("approval_reject_reason"),
    availabilityStatus: mysqlEnum("availability_status", SUPPLIER_LISTING_AVAILABILITY_STATUSES)
      .notNull()
      .default("READY"),
    publishedAt: timestamp("published_at", { fsp: 3, mode: "date" }),
    ...timestamps(),
  },
  (t) => [
    index("ix_equipment_listings_business").on(t.businessId, t.status, t.deletedAt),
    index("ix_equipment_listings_category").on(t.categoryId, t.status, t.deletedAt),
    index("ix_equipment_listings_published").on(t.status, t.publishedAt),
    index("ix_equipment_listings_activity").on(t.activityCategory, t.status, t.deletedAt),
    ...publishableFeedIndexes("equipment_supplier_listings", t),
  ],
);

export const equipmentSupplierListingMedia = mysqlTable(
  "equipment_supplier_listing_media",
  {
    id: bigPk(),
    listingId: bigint("listing_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => equipmentSupplierListings.id, { onDelete: "cascade", onUpdate: "cascade" }),
    filePath: varchar("file_path", { length: 512 }).notNull(),
    mediaKind: mysqlEnum("media_kind", MEDIA_KINDS).notNull().default("IMAGE"),
    sortOrder: int("sort_order").notNull().default(0),
    ...timestamps(),
  },
  (t) => [index("ix_eslm_listing_sort").on(t.listingId, t.sortOrder)],
);

export const equipmentSupplyRequests = mysqlTable(
  "equipment_supply_requests",
  {
    id: bigPk(),
    requesterUserId: bigint("requester_user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    visibility: mysqlEnum("visibility", SUPPLY_VISIBILITIES).notNull().default("OPEN"),
    requestKind: mysqlEnum("request_kind", SUPPLY_REQUEST_KINDS).notNull().default("RFP"),
    targetBusinessId: bigint("target_business_id", { mode: "number", unsigned: true }).references(() => businessProfiles.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    listingId: bigint("listing_id", { mode: "number", unsigned: true }).references(() => equipmentSupplierListings.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    title: varchar("title", { length: 255 }).notNull(),
    productType: varchar("product_type", { length: 255 }),
    description: text("description"),
    referenceImagePath: varchar("reference_image_path", { length: 512 }),
    quantity: decimal("quantity", { precision: 15, scale: 2 }),
    unit: mysqlEnum("unit", PRICE_UNITS),
    provinceId: int("province_id", { unsigned: true }).references(() => provinces.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    cityId: int("city_id", { unsigned: true }).references(() => cities.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    deliveryMode: mysqlEnum("delivery_mode", SUPPLY_DELIVERY_MODES).notNull().default("FLEXIBLE"),
    pricePreference: mysqlEnum("price_preference", SUPPLY_PRICE_PREFERENCES).notNull().default("AWAITING_SUPPLIER"),
    budgetPrice: decimal("budget_price", { precision: 18, scale: 2 }),
    deadlineAt: timestamp("deadline_at", { fsp: 3, mode: "date" }),
    expiresAt: timestamp("expires_at", { fsp: 3, mode: "date" }),
    activityCategories: json("activity_categories").$type<string[]>().notNull().default([]),
    waveGoldOpensAt: timestamp("wave_gold_opens_at", { fsp: 3, mode: "date" }),
    waveGreenOpensAt: timestamp("wave_green_opens_at", { fsp: 3, mode: "date" }),
    waveBaseOpensAt: timestamp("wave_base_opens_at", { fsp: 3, mode: "date" }),
    promotionTier: mysqlEnum("promotion_tier", SUPPLY_PROMOTION_TIERS).notNull().default("NORMAL"),
    promotionPaidAt: timestamp("promotion_paid_at", { fsp: 3, mode: "date" }),
    promotionPaymentPublicId: char("promotion_payment_public_id", { length: 36 }),
    quickUntil: timestamp("quick_until", { fsp: 3, mode: "date" }),
    pinUntil: timestamp("pin_until", { fsp: 3, mode: "date" }),
    maxBidCount: int("max_bid_count", { unsigned: true }),
    bidSlotsPurchased: int("bid_slots_purchased", { unsigned: true }).notNull().default(0),
    bidCount: int("bid_count", { unsigned: true }).notNull().default(0),
    status: mysqlEnum("status", SUPPLY_REQUEST_STATUSES).notNull().default("PENDING_ADMIN"),
    approvalStatus: mysqlEnum("approval_status", APPROVAL_STATUSES).notNull().default("PENDING"),
    acceptedBidId: bigint("accepted_bid_id", { mode: "number", unsigned: true }),
    requesterUnread: boolean("requester_unread").notNull().default(false),
    ownerUnread: boolean("owner_unread").notNull().default(false),
    requesterDeletedAt: timestamp("requester_deleted_at", { fsp: 3, mode: "date" }),
    ownerDeletedAt: timestamp("owner_deleted_at", { fsp: 3, mode: "date" }),
    ...timestamps(),
  },
  (t) => [
    index("ix_esr_requester").on(t.requesterUserId, t.status),
    index("ix_esr_target").on(t.targetBusinessId, t.status),
    index("ix_esr_listing").on(t.listingId),
    index("ix_esr_admin").on(t.approvalStatus, t.status, t.createdAt),
    index("ix_esr_deadline").on(t.status, t.deadlineAt),
    index("ix_esr_inbox_promo").on(t.status, t.promotionTier, t.pinUntil),
    index("ix_esr_inbox_waves").on(t.status, t.waveGoldOpensAt, t.waveGreenOpensAt, t.waveBaseOpensAt),
  ],
);

export const equipmentSupplyBids = mysqlTable(
  "equipment_supply_bids",
  {
    id: bigPk(),
    requestId: bigint("request_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => equipmentSupplyRequests.id, { onDelete: "cascade", onUpdate: "cascade" }),
    businessId: bigint("business_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => businessProfiles.id, { onDelete: "cascade", onUpdate: "cascade" }),
    price: decimal("price", { precision: 18, scale: 2 }).notNull(),
    unit: mysqlEnum("unit", PRICE_UNITS),
    message: text("message"),
    availableQty: decimal("available_qty", { precision: 15, scale: 2 }),
    deliveryDays: int("delivery_days", { unsigned: true }),
    deliveryKind: mysqlEnum("delivery_kind", SUPPLY_DELIVERY_KINDS).notNull().default("NEGOTIABLE"),
    listingId: bigint("listing_id", { mode: "number", unsigned: true }).references(() => equipmentSupplierListings.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    depositAmount: decimal("deposit_amount", { precision: 18, scale: 2 }),
    depositCurrency: char("deposit_currency", { length: 3 }).notNull().default("IRR"),
    status: mysqlEnum("status", SUPPLY_BID_STATUSES).notNull().default("PENDING"),
    ...timestamps(),
  },
  (t) => [
    index("ix_esb_request_business").on(t.requestId, t.businessId),
    index("ix_esb_business").on(t.businessId, t.status),
  ],
);

export const equipmentSupplyBidMedia = mysqlTable(
  "equipment_supply_bid_media",
  {
    id: bigPk(),
    bidId: bigint("bid_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => equipmentSupplyBids.id, { onDelete: "cascade", onUpdate: "cascade" }),
    filePath: varchar("file_path", { length: 512 }).notNull(),
    sortOrder: int("sort_order").notNull().default(0),
    ...timestamps(),
  },
  (t) => [index("ix_esbm_bid_sort").on(t.bidId, t.sortOrder)],
);

export const equipmentSupplyOrders = mysqlTable(
  "equipment_supply_orders",
  {
    id: bigPk(),
    contractRef: varchar("contract_ref", { length: 24 }).notNull(),
    requestId: bigint("request_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => equipmentSupplyRequests.id, { onDelete: "restrict", onUpdate: "cascade" }),
    bidId: bigint("bid_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => equipmentSupplyBids.id, { onDelete: "restrict", onUpdate: "cascade" }),
    businessId: bigint("business_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => businessProfiles.id, { onDelete: "restrict", onUpdate: "cascade" }),
    requesterUserId: bigint("requester_user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "restrict", onUpdate: "cascade" }),
    agreedPrice: decimal("agreed_price", { precision: 18, scale: 2 }).notNull(),
    quantity: decimal("quantity", { precision: 15, scale: 2 }),
    unit: mysqlEnum("unit", PRICE_UNITS),
    mode: mysqlEnum("mode", SUPPLY_CONTRACT_MODES).notNull().default("CONTACT_ONLY"),
    status: mysqlEnum("status", SUPPLY_ORDER_STATUSES).notNull().default("ACCEPTED"),
    platformFeeAmount: decimal("platform_fee_amount", { precision: 18, scale: 2 }).notNull().default("0"),
    depositAmount: decimal("deposit_amount", { precision: 18, scale: 2 }).notNull().default("0"),
    contractTotal: decimal("contract_total", { precision: 18, scale: 2 }),
    finalDueAmount: decimal("final_due_amount", { precision: 18, scale: 2 }),
    amountPaidByBuyer: decimal("amount_paid_by_buyer", { precision: 18, scale: 2 }).notNull().default("0"),
    amountHeld: decimal("amount_held", { precision: 18, scale: 2 }).notNull().default("0"),
    amountPaidToSupplier: decimal("amount_paid_to_supplier", { precision: 18, scale: 2 }).notNull().default("0"),
    deliveryDueAt: timestamp("delivery_due_at", { fsp: 3, mode: "date" }),
    deliveredAt: timestamp("delivered_at", { fsp: 3, mode: "date" }),
    acceptedAt: timestamp("accepted_at", { fsp: 3, mode: "date" }),
    completedAt: timestamp("completed_at", { fsp: 3, mode: "date" }),
    cancelledAt: timestamp("cancelled_at", { fsp: 3, mode: "date" }),
    cancelReason: text("cancel_reason"),
    penaltyAmount: decimal("penalty_amount", { precision: 18, scale: 2 }),
    penaltyBeneficiary: mysqlEnum("penalty_beneficiary", SUPPLY_PENALTY_BENEFICIARIES),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("uk_eso_bid").on(t.bidId),
    uniqueIndex("uk_eso_contract_ref").on(t.contractRef),
    index("ix_eso_business").on(t.businessId, t.status),
    index("ix_eso_request").on(t.requestId, t.status),
    index("ix_eso_requester").on(t.requesterUserId, t.status),
    index("ix_eso_delivery_sla").on(t.status, t.deliveryDueAt),
  ],
);

export const productSupplyRequests = mysqlTable(
  "product_supply_requests",
  {
    id: bigPk(),
    requesterUserId: bigint("requester_user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    visibility: mysqlEnum("visibility", SUPPLY_VISIBILITIES).notNull().default("OPEN"),
    requestKind: mysqlEnum("request_kind", SUPPLY_REQUEST_KINDS).notNull().default("RFP"),
    targetBusinessId: bigint("target_business_id", { mode: "number", unsigned: true }).references(() => businessProfiles.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    listingId: bigint("listing_id", { mode: "number", unsigned: true }).references(() => productSupplierListings.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    title: varchar("title", { length: 255 }).notNull(),
    productType: varchar("product_type", { length: 255 }),
    description: text("description"),
    referenceImagePath: varchar("reference_image_path", { length: 512 }),
    quantity: decimal("quantity", { precision: 15, scale: 2 }),
    unit: mysqlEnum("unit", PRICE_UNITS),
    provinceId: int("province_id", { unsigned: true }).references(() => provinces.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    cityId: int("city_id", { unsigned: true }).references(() => cities.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    deliveryMode: mysqlEnum("delivery_mode", SUPPLY_DELIVERY_MODES).notNull().default("FLEXIBLE"),
    pricePreference: mysqlEnum("price_preference", SUPPLY_PRICE_PREFERENCES).notNull().default("AWAITING_SUPPLIER"),
    budgetPrice: decimal("budget_price", { precision: 18, scale: 2 }),
    deadlineAt: timestamp("deadline_at", { fsp: 3, mode: "date" }),
    expiresAt: timestamp("expires_at", { fsp: 3, mode: "date" }),
    /** Overlap with supplier activity_categories for matching. */
    activityCategories: json("activity_categories").$type<string[]>().notNull().default([]),
    waveGoldOpensAt: timestamp("wave_gold_opens_at", { fsp: 3, mode: "date" }),
    waveGreenOpensAt: timestamp("wave_green_opens_at", { fsp: 3, mode: "date" }),
    waveBaseOpensAt: timestamp("wave_base_opens_at", { fsp: 3, mode: "date" }),
    promotionTier: mysqlEnum("promotion_tier", SUPPLY_PROMOTION_TIERS).notNull().default("NORMAL"),
    promotionPaidAt: timestamp("promotion_paid_at", { fsp: 3, mode: "date" }),
    promotionPaymentPublicId: char("promotion_payment_public_id", { length: 36 }),
    quickUntil: timestamp("quick_until", { fsp: 3, mode: "date" }),
    pinUntil: timestamp("pin_until", { fsp: 3, mode: "date" }),
    /** null = use platform default (unlimited while free-phase). */
    maxBidCount: int("max_bid_count", { unsigned: true }),
    bidSlotsPurchased: int("bid_slots_purchased", { unsigned: true }).notNull().default(0),
    /** Denormalized PENDING+ACCEPTED bid count for list UI. */
    bidCount: int("bid_count", { unsigned: true }).notNull().default(0),
    status: mysqlEnum("status", SUPPLY_REQUEST_STATUSES).notNull().default("PENDING_ADMIN"),
    approvalStatus: mysqlEnum("approval_status", APPROVAL_STATUSES).notNull().default("PENDING"),
    acceptedBidId: bigint("accepted_bid_id", { mode: "number", unsigned: true }),
    requesterUnread: boolean("requester_unread").notNull().default(false),
    ownerUnread: boolean("owner_unread").notNull().default(false),
    requesterDeletedAt: timestamp("requester_deleted_at", { fsp: 3, mode: "date" }),
    ownerDeletedAt: timestamp("owner_deleted_at", { fsp: 3, mode: "date" }),
    ...timestamps(),
  },
  (t) => [
    index("ix_psr_requester").on(t.requesterUserId, t.status),
    index("ix_psr_target").on(t.targetBusinessId, t.status),
    index("ix_psr_listing").on(t.listingId),
    index("ix_psr_admin").on(t.approvalStatus, t.status, t.createdAt),
    index("ix_psr_deadline").on(t.status, t.deadlineAt),
    index("ix_psr_inbox_promo").on(t.status, t.promotionTier, t.pinUntil),
    index("ix_psr_inbox_waves").on(t.status, t.waveGoldOpensAt, t.waveGreenOpensAt, t.waveBaseOpensAt),
  ],
);

export const productSupplyBids = mysqlTable(
  "product_supply_bids",
  {
    id: bigPk(),
    requestId: bigint("request_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => productSupplyRequests.id, { onDelete: "cascade", onUpdate: "cascade" }),
    businessId: bigint("business_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => businessProfiles.id, { onDelete: "cascade", onUpdate: "cascade" }),
    price: decimal("price", { precision: 18, scale: 2 }).notNull(),
    unit: mysqlEnum("unit", PRICE_UNITS),
    message: text("message"),
    availableQty: decimal("available_qty", { precision: 15, scale: 2 }),
    deliveryDays: int("delivery_days", { unsigned: true }),
    deliveryKind: mysqlEnum("delivery_kind", SUPPLY_DELIVERY_KINDS).notNull().default("NEGOTIABLE"),
    listingId: bigint("listing_id", { mode: "number", unsigned: true }).references(() => productSupplierListings.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    /** بیعانه proposed; null/0 = contact-only / none. */
    depositAmount: decimal("deposit_amount", { precision: 18, scale: 2 }),
    depositCurrency: char("deposit_currency", { length: 3 }).notNull().default("IRR"),
    status: mysqlEnum("status", SUPPLY_BID_STATUSES).notNull().default("PENDING"),
    ...timestamps(),
  },
  (t) => [index("ix_psb_request_business").on(t.requestId, t.businessId), index("ix_psb_business").on(t.businessId, t.status)],
);

export const productSupplyBidMedia = mysqlTable(
  "product_supply_bid_media",
  {
    id: bigPk(),
    bidId: bigint("bid_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => productSupplyBids.id, { onDelete: "cascade", onUpdate: "cascade" }),
    filePath: varchar("file_path", { length: 512 }).notNull(),
    sortOrder: int("sort_order").notNull().default(0),
    ...timestamps(),
  },
  (t) => [index("ix_psbm_bid_sort").on(t.bidId, t.sortOrder)],
);

export const productSupplyOrders = mysqlTable(
  "product_supply_orders",
  {
    id: bigPk(),
    contractRef: varchar("contract_ref", { length: 24 }).notNull(),
    requestId: bigint("request_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => productSupplyRequests.id, { onDelete: "restrict", onUpdate: "cascade" }),
    bidId: bigint("bid_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => productSupplyBids.id, { onDelete: "restrict", onUpdate: "cascade" }),
    businessId: bigint("business_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => businessProfiles.id, { onDelete: "restrict", onUpdate: "cascade" }),
    requesterUserId: bigint("requester_user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "restrict", onUpdate: "cascade" }),
    agreedPrice: decimal("agreed_price", { precision: 18, scale: 2 }).notNull(),
    quantity: decimal("quantity", { precision: 15, scale: 2 }),
    unit: mysqlEnum("unit", PRICE_UNITS),
    mode: mysqlEnum("mode", SUPPLY_CONTRACT_MODES).notNull().default("CONTACT_ONLY"),
    status: mysqlEnum("status", SUPPLY_ORDER_STATUSES).notNull().default("ACCEPTED"),
    platformFeeAmount: decimal("platform_fee_amount", { precision: 18, scale: 2 }).notNull().default("0"),
    depositAmount: decimal("deposit_amount", { precision: 18, scale: 2 }).notNull().default("0"),
    contractTotal: decimal("contract_total", { precision: 18, scale: 2 }),
    finalDueAmount: decimal("final_due_amount", { precision: 18, scale: 2 }),
    amountPaidByBuyer: decimal("amount_paid_by_buyer", { precision: 18, scale: 2 }).notNull().default("0"),
    amountHeld: decimal("amount_held", { precision: 18, scale: 2 }).notNull().default("0"),
    amountPaidToSupplier: decimal("amount_paid_to_supplier", { precision: 18, scale: 2 }).notNull().default("0"),
    deliveryDueAt: timestamp("delivery_due_at", { fsp: 3, mode: "date" }),
    deliveredAt: timestamp("delivered_at", { fsp: 3, mode: "date" }),
    acceptedAt: timestamp("accepted_at", { fsp: 3, mode: "date" }),
    completedAt: timestamp("completed_at", { fsp: 3, mode: "date" }),
    cancelledAt: timestamp("cancelled_at", { fsp: 3, mode: "date" }),
    cancelReason: text("cancel_reason"),
    penaltyAmount: decimal("penalty_amount", { precision: 18, scale: 2 }),
    penaltyBeneficiary: mysqlEnum("penalty_beneficiary", SUPPLY_PENALTY_BENEFICIARIES),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("uk_pso_bid").on(t.bidId),
    uniqueIndex("uk_pso_contract_ref").on(t.contractRef),
    index("ix_pso_business").on(t.businessId, t.status),
    index("ix_pso_request").on(t.requestId, t.status),
    index("ix_pso_requester").on(t.requesterUserId, t.status),
    index("ix_pso_delivery_sla").on(t.status, t.deliveryDueAt),
  ],
);

export const inputsSupplyRequests = mysqlTable(
  "inputs_supply_requests",
  {
    id: bigPk(),
    requesterUserId: bigint("requester_user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    visibility: mysqlEnum("visibility", SUPPLY_VISIBILITIES).notNull().default("OPEN"),
    requestKind: mysqlEnum("request_kind", SUPPLY_REQUEST_KINDS).notNull().default("RFP"),
    targetBusinessId: bigint("target_business_id", { mode: "number", unsigned: true }).references(() => businessProfiles.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    listingId: bigint("listing_id", { mode: "number", unsigned: true }).references(() => inputsSupplierListings.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    title: varchar("title", { length: 255 }).notNull(),
    productType: varchar("product_type", { length: 255 }),
    description: text("description"),
    referenceImagePath: varchar("reference_image_path", { length: 512 }),
    quantity: decimal("quantity", { precision: 15, scale: 2 }),
    unit: mysqlEnum("unit", PRICE_UNITS),
    provinceId: int("province_id", { unsigned: true }).references(() => provinces.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    cityId: int("city_id", { unsigned: true }).references(() => cities.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    deliveryMode: mysqlEnum("delivery_mode", SUPPLY_DELIVERY_MODES).notNull().default("FLEXIBLE"),
    pricePreference: mysqlEnum("price_preference", SUPPLY_PRICE_PREFERENCES).notNull().default("AWAITING_SUPPLIER"),
    budgetPrice: decimal("budget_price", { precision: 18, scale: 2 }),
    deadlineAt: timestamp("deadline_at", { fsp: 3, mode: "date" }),
    expiresAt: timestamp("expires_at", { fsp: 3, mode: "date" }),
    activityCategories: json("activity_categories").$type<string[]>().notNull().default([]),
    waveGoldOpensAt: timestamp("wave_gold_opens_at", { fsp: 3, mode: "date" }),
    waveGreenOpensAt: timestamp("wave_green_opens_at", { fsp: 3, mode: "date" }),
    waveBaseOpensAt: timestamp("wave_base_opens_at", { fsp: 3, mode: "date" }),
    promotionTier: mysqlEnum("promotion_tier", SUPPLY_PROMOTION_TIERS).notNull().default("NORMAL"),
    promotionPaidAt: timestamp("promotion_paid_at", { fsp: 3, mode: "date" }),
    promotionPaymentPublicId: char("promotion_payment_public_id", { length: 36 }),
    quickUntil: timestamp("quick_until", { fsp: 3, mode: "date" }),
    pinUntil: timestamp("pin_until", { fsp: 3, mode: "date" }),
    maxBidCount: int("max_bid_count", { unsigned: true }),
    bidSlotsPurchased: int("bid_slots_purchased", { unsigned: true }).notNull().default(0),
    bidCount: int("bid_count", { unsigned: true }).notNull().default(0),
    status: mysqlEnum("status", SUPPLY_REQUEST_STATUSES).notNull().default("PENDING_ADMIN"),
    approvalStatus: mysqlEnum("approval_status", APPROVAL_STATUSES).notNull().default("PENDING"),
    acceptedBidId: bigint("accepted_bid_id", { mode: "number", unsigned: true }),
    requesterUnread: boolean("requester_unread").notNull().default(false),
    ownerUnread: boolean("owner_unread").notNull().default(false),
    requesterDeletedAt: timestamp("requester_deleted_at", { fsp: 3, mode: "date" }),
    ownerDeletedAt: timestamp("owner_deleted_at", { fsp: 3, mode: "date" }),
    ...timestamps(),
  },
  (t) => [
    index("ix_isr_requester").on(t.requesterUserId, t.status),
    index("ix_isr_target").on(t.targetBusinessId, t.status),
    index("ix_isr_listing").on(t.listingId),
    index("ix_isr_admin").on(t.approvalStatus, t.status, t.createdAt),
    index("ix_isr_deadline").on(t.status, t.deadlineAt),
    index("ix_isr_inbox_promo").on(t.status, t.promotionTier, t.pinUntil),
    index("ix_isr_inbox_waves").on(t.status, t.waveGoldOpensAt, t.waveGreenOpensAt, t.waveBaseOpensAt),
  ],
);

export const inputsSupplyBids = mysqlTable(
  "inputs_supply_bids",
  {
    id: bigPk(),
    requestId: bigint("request_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => inputsSupplyRequests.id, { onDelete: "cascade", onUpdate: "cascade" }),
    businessId: bigint("business_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => businessProfiles.id, { onDelete: "cascade", onUpdate: "cascade" }),
    price: decimal("price", { precision: 18, scale: 2 }).notNull(),
    unit: mysqlEnum("unit", PRICE_UNITS),
    message: text("message"),
    availableQty: decimal("available_qty", { precision: 15, scale: 2 }),
    deliveryDays: int("delivery_days", { unsigned: true }),
    deliveryKind: mysqlEnum("delivery_kind", SUPPLY_DELIVERY_KINDS).notNull().default("NEGOTIABLE"),
    listingId: bigint("listing_id", { mode: "number", unsigned: true }).references(() => inputsSupplierListings.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    depositAmount: decimal("deposit_amount", { precision: 18, scale: 2 }),
    depositCurrency: char("deposit_currency", { length: 3 }).notNull().default("IRR"),
    status: mysqlEnum("status", SUPPLY_BID_STATUSES).notNull().default("PENDING"),
    ...timestamps(),
  },
  (t) => [index("ix_isb_request_business").on(t.requestId, t.businessId), index("ix_isb_business").on(t.businessId, t.status)],
);

export const inputsSupplyBidMedia = mysqlTable(
  "inputs_supply_bid_media",
  {
    id: bigPk(),
    bidId: bigint("bid_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => inputsSupplyBids.id, { onDelete: "cascade", onUpdate: "cascade" }),
    filePath: varchar("file_path", { length: 512 }).notNull(),
    sortOrder: int("sort_order").notNull().default(0),
    ...timestamps(),
  },
  (t) => [index("ix_isbm_bid_sort").on(t.bidId, t.sortOrder)],
);

export const inputsSupplyOrders = mysqlTable(
  "inputs_supply_orders",
  {
    id: bigPk(),
    contractRef: varchar("contract_ref", { length: 24 }).notNull(),
    requestId: bigint("request_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => inputsSupplyRequests.id, { onDelete: "restrict", onUpdate: "cascade" }),
    bidId: bigint("bid_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => inputsSupplyBids.id, { onDelete: "restrict", onUpdate: "cascade" }),
    businessId: bigint("business_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => businessProfiles.id, { onDelete: "restrict", onUpdate: "cascade" }),
    requesterUserId: bigint("requester_user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "restrict", onUpdate: "cascade" }),
    agreedPrice: decimal("agreed_price", { precision: 18, scale: 2 }).notNull(),
    quantity: decimal("quantity", { precision: 15, scale: 2 }),
    unit: mysqlEnum("unit", PRICE_UNITS),
    mode: mysqlEnum("mode", SUPPLY_CONTRACT_MODES).notNull().default("CONTACT_ONLY"),
    status: mysqlEnum("status", SUPPLY_ORDER_STATUSES).notNull().default("ACCEPTED"),
    platformFeeAmount: decimal("platform_fee_amount", { precision: 18, scale: 2 }).notNull().default("0"),
    depositAmount: decimal("deposit_amount", { precision: 18, scale: 2 }).notNull().default("0"),
    contractTotal: decimal("contract_total", { precision: 18, scale: 2 }),
    finalDueAmount: decimal("final_due_amount", { precision: 18, scale: 2 }),
    amountPaidByBuyer: decimal("amount_paid_by_buyer", { precision: 18, scale: 2 }).notNull().default("0"),
    amountHeld: decimal("amount_held", { precision: 18, scale: 2 }).notNull().default("0"),
    amountPaidToSupplier: decimal("amount_paid_to_supplier", { precision: 18, scale: 2 }).notNull().default("0"),
    deliveryDueAt: timestamp("delivery_due_at", { fsp: 3, mode: "date" }),
    deliveredAt: timestamp("delivered_at", { fsp: 3, mode: "date" }),
    acceptedAt: timestamp("accepted_at", { fsp: 3, mode: "date" }),
    completedAt: timestamp("completed_at", { fsp: 3, mode: "date" }),
    cancelledAt: timestamp("cancelled_at", { fsp: 3, mode: "date" }),
    cancelReason: text("cancel_reason"),
    penaltyAmount: decimal("penalty_amount", { precision: 18, scale: 2 }),
    penaltyBeneficiary: mysqlEnum("penalty_beneficiary", SUPPLY_PENALTY_BENEFICIARIES),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("uk_iso_bid").on(t.bidId),
    uniqueIndex("uk_iso_contract_ref").on(t.contractRef),
    index("ix_iso_business").on(t.businessId, t.status),
    index("ix_iso_request").on(t.requestId, t.status),
    index("ix_iso_requester").on(t.requesterUserId, t.status),
    index("ix_iso_delivery_sla").on(t.status, t.deliveryDueAt),
  ],
);

/** Per-business OPEN RFP free quota + purchased view credits. */
export const supplierRfpCreditAccounts = mysqlTable(
  "supplier_rfp_credit_accounts",
  {
    id: bigPk(),
    businessId: bigint("business_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => businessProfiles.id, { onDelete: "cascade", onUpdate: "cascade" }),
    creditsRemaining: int("credits_remaining", { unsigned: true }).notNull().default(0),
    periodFreeUsed: int("period_free_used", { unsigned: true }).notNull().default(0),
    periodStartedAt: timestamp("period_started_at", { fsp: 3, mode: "date" })
      .notNull()
      .default(sql`(CURRENT_TIMESTAMP(3))`),
    ...timestamps(),
  },
  (t) => [uniqueIndex("uk_supplier_rfp_credit_accounts_business").on(t.businessId)],
);

/** One SMS balance per user (supplier owner or service provider). */
export const requestAlertSmsAccounts = mysqlTable(
  "request_alert_sms_accounts",
  {
    id: bigPk(),
    userId: bigint("user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    creditsRemaining: int("credits_remaining").notNull().default(0),
    periodFreeUsed: int("period_free_used").notNull().default(0),
    periodStartedAt: timestamp("period_started_at", { fsp: 3, mode: "date" }).notNull().defaultNow(),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("uq_request_alert_sms_accounts_user").on(t.userId),
    index("ix_request_alert_sms_accounts_deleted_at").on(t.deletedAt),
  ],
);

export const requestAlertSmsLedger = mysqlTable(
  "request_alert_sms_ledger",
  {
    id: bigPk(),
    userId: bigint("user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    delta: int("delta").notNull(),
    reason: mysqlEnum("reason", ["FREE_QUOTA", "SEND", "PACK_PURCHASE"]).notNull(),
    alertKind: mysqlEnum("alert_kind", ["SUPPLY", "SERVICE"]),
    requestId: bigint("request_id", { mode: "number", unsigned: true }),
    description: varchar("description", { length: 255 }),
    ...timestamps(),
  },
  (t) => [
    index("ix_request_alert_sms_ledger_user").on(t.userId),
    index("ix_request_alert_sms_ledger_deleted_at").on(t.deletedAt),
  ],
);

export const supplierRfpCreditLedger = mysqlTable(
  "supplier_rfp_credit_ledger",
  {
    id: bigPk(),
    businessId: bigint("business_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => businessProfiles.id, { onDelete: "cascade", onUpdate: "cascade" }),
    delta: int("delta").notNull(),
    reason: mysqlEnum("reason", SUPPLY_RFP_CREDIT_REASONS).notNull(),
    stackKind: mysqlEnum("stack_kind", SUPPLY_STACK_KINDS),
    requestId: bigint("request_id", { mode: "number", unsigned: true }),
    paymentRef: varchar("payment_ref", { length: 100 }),
    description: text("description"),
    createdAt: createdAtCol(),
  },
  (t) => [index("ix_srcl_business_created").on(t.businessId, t.createdAt), index("ix_srcl_request").on(t.stackKind, t.requestId)],
);

/* ─── Service providers (farm work — standalone from goods business_profiles) ─── */

/**
 * Public service-provider identity (1 active per user in MVP).
 * ~80% like a supplier profile, but: NO listings · HAS map HQ · HAS calendar/outages.
 * Location (city + lat/lng + address) is required for publish.
 */
export const serviceProfiles = mysqlTable(
  "service_profiles",
  {
    id: bigPk(),
    ownerUserId: bigint("owner_user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    slug: varchar("slug", { length: 220 }).notNull(),
    name: varchar("name", { length: 200 }).notNull(),
    description: text("description").notNull(),
    contactPhone: varchar("contact_phone", { length: 20 }).notNull(),
    whatsappPhone: varchar("whatsapp_phone", { length: 20 }),
    websiteUrl: varchar("website_url", { length: 512 }),
    instagramUrl: varchar("instagram_url", { length: 512 }),
    telegramUrl: varchar("telegram_url", { length: 512 }),
    status: mysqlEnum("status", SERVICE_PROFILE_STATUSES).notNull().default("ACTIVE"),
    /** Set by admin when deactivating; cleared on reactivate. Shown to owner. */
    statusReason: text("status_reason"),
    /** Lite trust only (no escrow). 1 = published · 2 = docs verified. */
    trustLevel: tinyint("trust_level", { unsigned: true }).notNull().default(1),
    /** Iranian national ID — unique across active profiles when set (same owner may reuse via trust flow). */
    nationalId: varchar("national_id", { length: 10 }),
    categories: json("categories").$type<string[]>().notNull().default([]),
    coverageProvinceIds: json("coverage_province_ids").$type<number[]>().notNull().default([]),
    coverageNationwide: boolean("coverage_nationwide").notNull().default(false),
    coverageNotes: text("coverage_notes"),
    defaultServiceRadiusKm: int("default_service_radius_km", { unsigned: true }),
    /** When true, LIVE categories may publish a live pin (service_presence). */
    presenceSharingEnabled: boolean("presence_sharing_enabled").notNull().default(false),
    provinceId: int("province_id", { unsigned: true })
      .references(() => provinces.id, { onDelete: "restrict", onUpdate: "cascade" }),
    cityId: int("city_id", { unsigned: true })
      .references(() => cities.id, { onDelete: "restrict", onUpdate: "cascade" }),
    latitude: decimal("latitude", { precision: 10, scale: 7 }).notNull(),
    longitude: decimal("longitude", { precision: 10, scale: 7 }).notNull(),
    address: varchar("address", { length: 500 }).notNull(),
    yearsOfExperience: int("years_of_experience", { unsigned: true }),
    interestTags: json("interest_tags").$type<string[]>().notNull().default([]),
    specialtyPayload: json("specialty_payload").$type<Record<string, unknown>>().notNull().default({}),
    logoPath: varchar("logo_path", { length: 500 }),
    coverPath: varchar("cover_path", { length: 500 }),
    galleryPaths: json("gallery_paths").$type<string[]>().notNull().default([]),
    videoPublicId: char("video_public_id", { length: 36 }),
    publishedAt: timestamp("published_at", { fsp: 3, mode: "date" }),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("uk_service_profiles_slug").on(t.slug),
    uniqueIndex("uk_service_profiles_active_owner").on(t.ownerUserId),
    index("ix_service_profiles_owner").on(t.ownerUserId, t.deletedAt),
    index("ix_service_profiles_status").on(t.status, t.deletedAt),
    index("ix_service_profiles_city").on(t.cityId),
    index("ix_service_profiles_geo").on(t.latitude, t.longitude),
    index("ix_service_profiles_trust").on(t.trustLevel, t.status),
    index("ix_service_profiles_national_id").on(t.nationalId),
  ],
);

export const serviceTrustVerifications = mysqlTable(
  "service_trust_verifications",
  {
    id: bigPk(),
    serviceProfileId: bigint("service_profile_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => serviceProfiles.id, { onDelete: "cascade", onUpdate: "cascade" }),
    userId: bigint("user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    status: mysqlEnum("status", SUPPLIER_TRUST_VERIFICATION_STATUSES).notNull().default("PENDING"),
    kind: mysqlEnum("kind", SUPPLIER_TRUST_VERIFICATION_KINDS).notNull().default("SPECIALTY"),
    targetLevel: tinyint("target_level", { unsigned: true }).notNull().default(2),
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
    index("ix_srv_trv_service_profile").on(t.serviceProfileId),
    index("ix_srv_trv_user_status").on(t.userId, t.status),
    index("ix_srv_trv_status_created").on(t.status, t.createdAt),
    index("ix_srv_trv_kind_status").on(t.kind, t.status),
    index("ix_srv_trv_national_id").on(t.nationalId),
  ],
);

/** Apply / review queue (separate from business_applications). Map + address required; city optional. */
export const serviceApplications = mysqlTable(
  "service_applications",
  {
    id: bigPk(),
    userId: bigint("user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    status: mysqlEnum("status", SERVICE_APPLICATION_STATUSES).notNull().default("DRAFT"),
    displayName: varchar("display_name", { length: 200 }).notNull(),
    description: text("description").notNull(),
    contactPhone: varchar("contact_phone", { length: 20 }).notNull(),
    whatsappPhone: varchar("whatsapp_phone", { length: 20 }),
    websiteUrl: varchar("website_url", { length: 512 }),
    instagramUrl: varchar("instagram_url", { length: 512 }),
    telegramUrl: varchar("telegram_url", { length: 512 }),
    provinceId: int("province_id", { unsigned: true })
      .references(() => provinces.id, { onDelete: "restrict", onUpdate: "cascade" }),
    cityId: int("city_id", { unsigned: true })
      .references(() => cities.id, { onDelete: "restrict", onUpdate: "cascade" }),
    latitude: decimal("latitude", { precision: 10, scale: 7 }).notNull(),
    longitude: decimal("longitude", { precision: 10, scale: 7 }).notNull(),
    address: varchar("address", { length: 500 }).notNull(),
    logoPath: varchar("logo_path", { length: 512 }),
    coverPath: varchar("cover_path", { length: 512 }),
    galleryPaths: json("gallery_paths").$type<string[]>().notNull().default([]),
    videoPublicId: char("video_public_id", { length: 36 }),
    kindPayload: json("kind_payload").$type<Record<string, unknown>>().notNull(),
    termsAcceptedAt: timestamp("terms_accepted_at", { fsp: 3, mode: "date" }),
    rejectReason: text("reject_reason"),
    reviewedBy: bigint("reviewed_by", { mode: "number", unsigned: true }).references(() => users.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    reviewedAt: timestamp("reviewed_at", { fsp: 3, mode: "date" }),
    serviceProfileId: bigint("service_profile_id", { mode: "number", unsigned: true }).references(
      () => serviceProfiles.id,
      { onDelete: "set null", onUpdate: "cascade" },
    ),
    ...timestamps(),
  },
  (t) => [
    index("ix_service_apps_user_status").on(t.userId, t.status),
    index("ix_service_apps_status_created").on(t.status, t.createdAt),
    index("ix_service_apps_profile").on(t.serviceProfileId),
  ],
);

/**
 * MVP unavailable window on the profile (blocks FREE slots; DELAYED not-started jobs).
 */
export const serviceEquipmentOutages = mysqlTable(
  "service_equipment_outages",
  {
    id: bigPk(),
    serviceProfileId: bigint("service_profile_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => serviceProfiles.id, { onDelete: "cascade", onUpdate: "cascade" }),
    startsAt: timestamp("starts_at", { fsp: 3, mode: "date" }).notNull(),
    endsAt: timestamp("ends_at", { fsp: 3, mode: "date" }).notNull(),
    status: mysqlEnum("status", SERVICE_OUTAGE_STATUSES).notNull().default("ACTIVE"),
    reason: text("reason"),
    ...timestamps(),
  },
  (t) => [
    index("ix_service_equipment_outages_profile_status").on(t.serviceProfileId, t.status, t.startsAt),
    index("ix_service_equipment_outages_range").on(t.serviceProfileId, t.startsAt, t.endsAt),
  ],
);

/**
 * One calendar per profile. FREE windows are publicly readable for inquire/bid UX.
 */
export const serviceAvailabilitySlots = mysqlTable(
  "service_availability_slots",
  {
    id: bigPk(),
    serviceProfileId: bigint("service_profile_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => serviceProfiles.id, { onDelete: "cascade", onUpdate: "cascade" }),
    startsAt: timestamp("starts_at", { fsp: 3, mode: "date" }).notNull(),
    endsAt: timestamp("ends_at", { fsp: 3, mode: "date" }).notNull(),
    status: mysqlEnum("status", SERVICE_AVAILABILITY_SLOT_STATUSES).notNull().default("FREE"),
    heldByQuoteId: bigint("held_by_quote_id", { mode: "number", unsigned: true }),
    bookedByRequestId: bigint("booked_by_request_id", { mode: "number", unsigned: true }),
    outageId: bigint("outage_id", { mode: "number", unsigned: true }).references(
      () => serviceEquipmentOutages.id,
      { onDelete: "set null", onUpdate: "cascade" },
    ),
    note: varchar("note", { length: 500 }),
    ...timestamps(),
  },
  (t) => [
    index("ix_service_availability_slots_profile_range").on(t.serviceProfileId, t.startsAt, t.endsAt),
    index("ix_service_availability_slots_profile_status").on(t.serviceProfileId, t.status, t.deletedAt),
    index("ix_service_availability_slots_free_public").on(t.serviceProfileId, t.status, t.startsAt),
    index("ix_service_availability_slots_held_quote").on(t.heldByQuoteId),
    index("ix_service_availability_slots_booked_request").on(t.bookedByRequestId),
    index("ix_service_availability_slots_outage").on(t.outageId),
  ],
);

/**
 * Optional rate cards on the public profile — NOT a product catalog / listing feed.
 * Discovery is profile-first; these are just published prices.
 */
export const serviceOfferings = mysqlTable(
  "service_offerings",
  {
    id: bigPk(),
    serviceProfileId: bigint("service_profile_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => serviceProfiles.id, { onDelete: "cascade", onUpdate: "cascade" }),
    category: mysqlEnum("category", SERVICE_CATEGORIES).notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    status: mysqlEnum("status", STATUSES).notNull().default("ACTIVE"),
    isAvailable: boolean("is_available").notNull().default(true),
    includesOperator: boolean("includes_operator").notNull().default(true),
    pricingBasis: mysqlEnum("pricing_basis", SERVICE_PRICING_BASES).notNull().default("PER_HECTARE"),
    priceRate: decimal("price_rate", { precision: 18, scale: 2 }),
    priceNegotiable: boolean("price_negotiable").notNull().default(false),
    currency: varchar("currency", { length: 8 }).notNull().default("IRR"),
    specialtyJson: json("specialty_json").$type<Record<string, unknown>>().notNull().default({}),
    sortOrder: int("sort_order").notNull().default(0),
    publishedAt: timestamp("published_at", { fsp: 3, mode: "date" }),
    ...timestamps(),
  },
  (t) => [
    index("ix_service_offerings_profile_status").on(t.serviceProfileId, t.status, t.deletedAt),
    index("ix_service_offerings_category_status").on(t.category, t.status, t.isAvailable, t.deletedAt),
    index("ix_service_offerings_published").on(t.status, t.publishedAt),
  ],
);

/**
 * Plants already in a greenhouse (seedling, sapling, potted plant).
 * Not harvested produce. reservedQuantity is system-owned.
 */
export const greenhouseInventoryItems = mysqlTable(
  "greenhouse_inventory_items",
  {
    id: bigPk(),
    serviceProfileId: bigint("service_profile_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => serviceProfiles.id, { onDelete: "cascade", onUpdate: "cascade" }),
    crop: varchar("crop", { length: 120 }).notNull(),
    variety: varchar("variety", { length: 120 }),
    plantKind: mysqlEnum("plant_kind", GREENHOUSE_PLANT_KINDS).notNull(),
    supplyMode: mysqlEnum("supply_mode", GREENHOUSE_SUPPLY_MODES).notNull().default("STOCK"),
    stage: mysqlEnum("stage", GREENHOUSE_STAGES).notNull(),
    unit: mysqlEnum("unit", GREENHOUSE_NURSERY_UNITS).notNull(),
    cellsPerTray: int("cells_per_tray", { unsigned: true }),
    containerLabel: varchar("container_label", { length: 80 }),
    minOrderQty: decimal("min_order_qty", { precision: 15, scale: 2 }),
    substrate: varchar("substrate", { length: 32 }),
    quantity: decimal("quantity", { precision: 15, scale: 2 }).notNull(),
    reservedQuantity: decimal("reserved_quantity", { precision: 15, scale: 2 }).notNull().default("0"),
    readyFrom: timestamp("ready_from", { fsp: 3, mode: "date" }),
    notes: text("notes"),
    priceAmount: decimal("price_amount", { precision: 18, scale: 2 }),
    visibility: mysqlEnum("visibility", GREENHOUSE_VISIBILITIES).notNull().default("PUBLIC"),
    listingStatus: mysqlEnum("listing_status", GREENHOUSE_LISTING_STATUSES).notNull().default("ACTIVE"),
    ...timestamps(),
  },
  (t) => [
    index("ix_gh_inventory_profile_status").on(t.serviceProfileId, t.listingStatus, t.visibility),
    index("ix_gh_inventory_crop_stage").on(t.crop, t.stage, t.listingStatus),
  ],
);

/**
 * Future nursery production or rentable square meters.
 * reservedAmount is system-owned.
 */
export const greenhouseCapacityPools = mysqlTable(
  "greenhouse_capacity_pools",
  {
    id: bigPk(),
    serviceProfileId: bigint("service_profile_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => serviceProfiles.id, { onDelete: "cascade", onUpdate: "cascade" }),
    intent: mysqlEnum("intent", GREENHOUSE_CAPACITY_INTENTS).notNull(),
    crop: varchar("crop", { length: 120 }),
    variety: varchar("variety", { length: 120 }),
    unit: varchar("unit", { length: 16 }).notNull(),
    totalAmount: decimal("total_amount", { precision: 15, scale: 2 }).notNull(),
    reservedAmount: decimal("reserved_amount", { precision: 15, scale: 2 }).notNull().default("0"),
    windowFrom: timestamp("window_from", { fsp: 3, mode: "date" }),
    windowTo: timestamp("window_to", { fsp: 3, mode: "date" }),
    notes: text("notes"),
    visibility: mysqlEnum("visibility", GREENHOUSE_VISIBILITIES).notNull().default("PUBLIC"),
    status: mysqlEnum("status", GREENHOUSE_POOL_STATUSES).notNull().default("OPEN"),
    ...timestamps(),
  },
  (t) => [
    index("ix_gh_capacity_profile_status").on(t.serviceProfileId, t.status, t.visibility),
    index("ix_gh_capacity_crop").on(t.crop, t.status),
  ],
);

export const serviceOfferingMedia = mysqlTable(
  "service_offering_media",
  {
    id: bigPk(),
    offeringId: bigint("offering_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => serviceOfferings.id, { onDelete: "cascade", onUpdate: "cascade" }),
    filePath: varchar("file_path", { length: 512 }).notNull(),
    mediaKind: mysqlEnum("media_kind", MEDIA_KINDS).notNull().default("IMAGE"),
    sortOrder: int("sort_order").notNull().default(0),
    ...timestamps(),
  },
  (t) => [index("ix_som_offering_sort").on(t.offeringId, t.sortOrder)],
);

/**
 * Live map pin — exactly one row per service profile (MVP).
 * HQ / static location stays on service_profiles; this is the LIVE overlay.
 */
export const servicePresence = mysqlTable(
  "service_presence",
  {
    id: bigPk(),
    serviceProfileId: bigint("service_profile_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => serviceProfiles.id, { onDelete: "cascade", onUpdate: "cascade" }),
    /** Denormalized primary category for map filters. */
    category: mysqlEnum("category", SERVICE_CATEGORIES).notNull(),
    latitude: decimal("latitude", { precision: 10, scale: 7 }).notNull(),
    longitude: decimal("longitude", { precision: 10, scale: 7 }).notNull(),
    accuracyM: decimal("accuracy_m", { precision: 8, scale: 2 }),
    heading: decimal("heading", { precision: 6, scale: 2 }),
    speedKmh: decimal("speed_kmh", { precision: 8, scale: 2 }),
    status: mysqlEnum("status", SERVICE_PRESENCE_STATUSES).notNull().default("AVAILABLE"),
    source: mysqlEnum("source", SERVICE_PRESENCE_SOURCES).notNull().default("APP"),
    geohash: varchar("geohash", { length: 16 }),
    activeRequestId: bigint("active_request_id", { mode: "number", unsigned: true }),
    updatedAt: updatedAtCol(),
    createdAt: createdAtCol(),
  },
  (t) => [
    uniqueIndex("uk_service_presence_profile").on(t.serviceProfileId),
    index("ix_service_presence_map").on(t.category, t.status, t.updatedAt),
    index("ix_service_presence_geohash").on(t.geohash, t.category),
    index("ix_service_presence_active_request").on(t.activeRequestId),
  ],
);

/**
 * Farmer need: one request shape; optional targetServiceProfileId = ask one provider.
 * kind is stored for DB enum compatibility (derived from target).
 * Mirrors supplier RFP / price-inquiry — not a listing purchase.
 */
export const serviceRequests = mysqlTable(
  "service_requests",
  {
    id: bigPk(),
    publicId: char("public_id", { length: 36 }).notNull(),
    requesterUserId: bigint("requester_user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    category: mysqlEnum("category", SERVICE_CATEGORIES).notNull(),
    kind: mysqlEnum("kind", SERVICE_REQUEST_KINDS).notNull().default("OPEN_REQUEST"),
    /** Set when the farmer targets one provider; null = broadcast to matching providers. */
    targetServiceProfileId: bigint("target_service_profile_id", { mode: "number", unsigned: true }).references(
      () => serviceProfiles.id,
      { onDelete: "set null", onUpdate: "cascade" },
    ),
    /** Optional hint to a rate card — never required for discovery. */
    targetOfferingId: bigint("target_offering_id", { mode: "number", unsigned: true }).references(
      () => serviceOfferings.id,
      { onDelete: "set null", onUpdate: "cascade" },
    ),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    provinceId: int("province_id", { unsigned: true }).references(() => provinces.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    cityId: int("city_id", { unsigned: true }).references(() => cities.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    jobLatitude: decimal("job_latitude", { precision: 10, scale: 7 }),
    jobLongitude: decimal("job_longitude", { precision: 10, scale: 7 }),
    jobAddress: varchar("job_address", { length: 500 }),
    windowFrom: timestamp("window_from", { fsp: 3, mode: "date" }),
    windowTo: timestamp("window_to", { fsp: 3, mode: "date" }),
    windowFlexible: boolean("window_flexible").notNull().default(false),
    areaHectare: decimal("area_hectare", { precision: 12, scale: 3 }),
    estimatedDurationHours: decimal("estimated_duration_hours", { precision: 10, scale: 2 }),
    preferredPricingBasis: mysqlEnum("preferred_pricing_basis", SERVICE_PRICING_BASES),
    budgetAmount: decimal("budget_amount", { precision: 18, scale: 2 }),
    specialtyJson: json("specialty_json").$type<Record<string, unknown>>().notNull().default({}),
    status: mysqlEnum("status", SERVICE_REQUEST_STATUSES).notNull().default("PENDING_ADMIN"),
    approvalStatus: mysqlEnum("approval_status", APPROVAL_STATUSES).notNull().default("PENDING"),
    acceptedQuoteId: bigint("accepted_quote_id", { mode: "number", unsigned: true }),
    /** Winner profile after accept — denormalized for provider «سفارش‌ها» inbox. */
    acceptedServiceProfileId: bigint("accepted_service_profile_id", { mode: "number", unsigned: true }).references(
      () => serviceProfiles.id,
      { onDelete: "set null", onUpdate: "cascade" },
    ),
    bookedSlotId: bigint("booked_slot_id", { mode: "number", unsigned: true }),
    deadlineAt: timestamp("deadline_at", { fsp: 3, mode: "date" }),
    expiresAt: timestamp("expires_at", { fsp: 3, mode: "date" }),
    startedAt: timestamp("started_at", { fsp: 3, mode: "date" }),
    completedAt: timestamp("completed_at", { fsp: 3, mode: "date" }),
    cancelledAt: timestamp("cancelled_at", { fsp: 3, mode: "date" }),
    cancelReason: text("cancel_reason"),
    cancelledBy: mysqlEnum("cancelled_by", SERVICE_CANCEL_PARTIES),
    delayedAt: timestamp("delayed_at", { fsp: 3, mode: "date" }),
    delayNote: text("delay_note"),
    quoteCount: int("quote_count", { unsigned: true }).notNull().default(0),
    requesterUnread: boolean("requester_unread").notNull().default(false),
    providerUnread: boolean("provider_unread").notNull().default(false),
    requesterDeletedAt: timestamp("requester_deleted_at", { fsp: 3, mode: "date" }),
    providerDeletedAt: timestamp("provider_deleted_at", { fsp: 3, mode: "date" }),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("uk_service_requests_public_id").on(t.publicId),
    index("ix_service_requests_requester").on(t.requesterUserId, t.status, t.deletedAt),
    index("ix_service_requests_category_status").on(t.category, t.status, t.createdAt),
    index("ix_service_requests_kind_status").on(t.kind, t.status, t.createdAt),
    index("ix_service_requests_target_profile").on(t.targetServiceProfileId, t.kind, t.status),
    index("ix_service_requests_accepted_profile").on(t.acceptedServiceProfileId, t.status),
    index("ix_service_requests_target_offering").on(t.targetOfferingId, t.status),
    index("ix_service_requests_admin").on(t.approvalStatus, t.status, t.createdAt),
    index("ix_service_requests_deadline").on(t.status, t.deadlineAt),
    index("ix_service_requests_job_geo").on(t.category, t.status, t.jobLatitude, t.jobLongitude),
    index("ix_service_requests_booked_slot").on(t.bookedSlotId),
    index("ix_service_requests_window").on(t.status, t.windowFrom, t.windowTo),
  ],
);

export const serviceRequestMedia = mysqlTable(
  "service_request_media",
  {
    id: bigPk(),
    requestId: bigint("request_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => serviceRequests.id, { onDelete: "cascade", onUpdate: "cascade" }),
    filePath: varchar("file_path", { length: 512 }).notNull(),
    mediaKind: mysqlEnum("media_kind", MEDIA_KINDS).notNull().default("IMAGE"),
    sortOrder: int("sort_order").notNull().default(0),
    ...timestamps(),
  },
  (t) => [index("ix_srm_request_sort").on(t.requestId, t.sortOrder)],
);

/** Provider bid — must attach a FREE/HELD calendar slot (enforced in modules). */
export const serviceQuotes = mysqlTable(
  "service_quotes",
  {
    id: bigPk(),
    requestId: bigint("request_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => serviceRequests.id, { onDelete: "cascade", onUpdate: "cascade" }),
    serviceProfileId: bigint("service_profile_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => serviceProfiles.id, { onDelete: "cascade", onUpdate: "cascade" }),
    offeringId: bigint("offering_id", { mode: "number", unsigned: true }).references(() => serviceOfferings.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    price: decimal("price", { precision: 18, scale: 2 }).notNull(),
    pricingBasis: mysqlEnum("pricing_basis", SERVICE_PRICING_BASES).notNull().default("PER_JOB"),
    currency: varchar("currency", { length: 8 }).notNull().default("IRR"),
    proposedWindowFrom: timestamp("proposed_window_from", { fsp: 3, mode: "date" }),
    proposedWindowTo: timestamp("proposed_window_to", { fsp: 3, mode: "date" }),
    availabilitySlotId: bigint("availability_slot_id", { mode: "number", unsigned: true }),
    includesOperator: boolean("includes_operator").notNull().default(true),
    message: text("message"),
    specialtyJson: json("specialty_json").$type<Record<string, unknown>>().notNull().default({}),
    status: mysqlEnum("status", SERVICE_QUOTE_STATUSES).notNull().default("PENDING"),
    acceptedAt: timestamp("accepted_at", { fsp: 3, mode: "date" }),
    rejectedAt: timestamp("rejected_at", { fsp: 3, mode: "date" }),
    withdrawnAt: timestamp("withdrawn_at", { fsp: 3, mode: "date" }),
    ...timestamps(),
  },
  (t) => [
    index("ix_service_quotes_request_status").on(t.requestId, t.status),
    index("ix_service_quotes_profile").on(t.serviceProfileId, t.status, t.createdAt),
    index("ix_service_quotes_offering").on(t.offeringId),
    index("ix_service_quotes_request_profile").on(t.requestId, t.serviceProfileId),
    index("ix_service_quotes_availability_slot").on(t.availabilitySlotId),
  ],
);

export const serviceQuoteMedia = mysqlTable(
  "service_quote_media",
  {
    id: bigPk(),
    quoteId: bigint("quote_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => serviceQuotes.id, { onDelete: "cascade", onUpdate: "cascade" }),
    filePath: varchar("file_path", { length: 512 }).notNull(),
    mediaKind: mysqlEnum("media_kind", MEDIA_KINDS).notNull().default("IMAGE"),
    sortOrder: int("sort_order").notNull().default(0),
    ...timestamps(),
  },
  (t) => [index("ix_sqm_quote_sort").on(t.quoteId, t.sortOrder)],
);

/** Audit trail for job status transitions after quote accept. */
export const serviceJobEvents = mysqlTable(
  "service_job_events",
  {
    id: bigPk(),
    requestId: bigint("request_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => serviceRequests.id, { onDelete: "cascade", onUpdate: "cascade" }),
    quoteId: bigint("quote_id", { mode: "number", unsigned: true }).references(() => serviceQuotes.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    actorUserId: bigint("actor_user_id", { mode: "number", unsigned: true }).references(() => users.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    fromStatus: mysqlEnum("from_status", SERVICE_REQUEST_STATUSES),
    toStatus: mysqlEnum("to_status", SERVICE_REQUEST_STATUSES).notNull(),
    note: text("note"),
    metadata: json("metadata").$type<Record<string, unknown> | null>(),
    createdAt: createdAtCol(),
  },
  (t) => [
    index("ix_service_job_events_request").on(t.requestId, t.createdAt),
    index("ix_service_job_events_actor").on(t.actorUserId, t.createdAt),
  ],
);

/* ─── Admin departments / permissions catalog (STAFF grants) ─── */

export const adminDepartments = mysqlTable(
  "admin_departments",
  {
    id: bigPk(),
    slug: varchar("slug", { length: 64 }).notNull(),
    labelFa: varchar("label_fa", { length: 120 }).notNull(),
    sortOrder: int("sort_order", { unsigned: true }).notNull().default(0),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("uk_admin_departments_slug").on(t.slug),
    index("ix_admin_departments_sort").on(t.sortOrder),
  ],
);

export const adminPermissions = mysqlTable(
  "admin_permissions",
  {
    id: bigPk(),
    departmentId: bigint("department_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => adminDepartments.id, { onDelete: "restrict", onUpdate: "cascade" }),
    slug: varchar("slug", { length: 64 }).notNull(),
    labelFa: varchar("label_fa", { length: 120 }).notNull(),
    sortOrder: int("sort_order", { unsigned: true }).notNull().default(0),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("uk_admin_permissions_slug").on(t.slug),
    index("ix_admin_permissions_department").on(t.departmentId, t.sortOrder),
  ],
);

export const adminStaffPermissions = mysqlTable(
  "admin_staff_permissions",
  {
    id: bigPk(),
    userId: bigint("user_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    permissionId: bigint("permission_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => adminPermissions.id, { onDelete: "cascade", onUpdate: "cascade" }),
    grantedByUserId: bigint("granted_by_user_id", { mode: "number", unsigned: true }).references(
      () => users.id,
      { onDelete: "set null", onUpdate: "cascade" },
    ),
    createdAt: createdAtCol(),
  },
  (t) => [
    uniqueIndex("uk_admin_staff_permissions_user_perm").on(t.userId, t.permissionId),
    index("ix_admin_staff_permissions_user").on(t.userId),
    index("ix_admin_staff_permissions_permission").on(t.permissionId),
  ],
);

const SMS_BROADCAST_KINDS = ["classified", "owner-product", "inputs-equipment", "product-supplier"] as const;

/** One row per spreadsheet SMS attempt, so admin can see field, repeat count, and whether the phone is a user. */
export const smsBroadcastLogs = mysqlTable(
  "sms_broadcast_logs",
  {
    id: bigPk(),
    phone: varchar("phone", { length: 20 }).notNull(),
    kind: mysqlEnum("kind", SMS_BROADCAST_KINDS).notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    sentTitle: varchar("sent_title", { length: 32 }).notNull(),
    ok: boolean("ok").notNull().default(false),
    kept: boolean("kept").notNull().default(false),
    error: varchar("error", { length: 500 }),
    userId: bigint("user_id", { mode: "number", unsigned: true }).references(() => users.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    createdAt: createdAtCol(),
  },
  (t) => [
    index("ix_sms_broadcast_logs_phone").on(t.phone),
    index("ix_sms_broadcast_logs_kind_phone").on(t.kind, t.phone),
    index("ix_sms_broadcast_logs_created").on(t.createdAt),
    index("ix_sms_broadcast_logs_user").on(t.userId),
  ],
);
