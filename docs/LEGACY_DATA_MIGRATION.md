# Legacy data migration runbook

**Source (old):** MariaDB dump schema `sinaadbv1app` — file `sinaadbv1app (13).sql` (Laravel / Aval-style app).  
**Target (new):** First Farmer server Drizzle schema (`src/config/schema/tables.ts`).

This document is for **admins / ops** who migrate **existing old-database rows** into the new database.

## Goals

1. Cover **every old table** from the dump.
2. **Skip new-only tables** (equipment marketplace, supplier applications, trust, videos entity, etc.) — leave them empty.
3. Preserve IDs where safe; always keep remap maps for categories and polymorphic FKs.
4. Copy media files into the new `public/` tree and normalize paths.

## Preconditions

- [ ] New DB schema is fully migrated (`bun run db:migrate` / Drizzle migrations applied).
- [ ] New DB is **empty of product data** (or you accept ID collisions and remapping).
- [ ] You have a **data dump** of the old DB (the provided `sinaadbv1app (13).sql` is **schema-only** — no `INSERT`s). Export data separately from production.
- [ ] Old media storage is available (disk / S3 / previous `storage/app/public` tree).
- [ ] Work on a **staging** copy first; take backups of both DBs.
- [ ] Disable app writes during cutover (maintenance mode).

## Global rules

| Topic | Rule |
|--------|------|
| Soft delete | Keep `deleted_at`. Do not hard-delete on import. Soft-deleted rows may stay inactive (`status=INACTIVE`) if that matches product policy. |
| Timestamps | Copy `created_at` / `updated_at`. New columns use fractional seconds (`fsp: 3`) — MySQL will coerce. |
| Charset | Old dump may show mojibake in defaults (Persian status strings). Decode as UTF-8 from live DB, not from broken dump text. Build a **status lookup table** from distinct live values. |
| Media paths | Normalize to web paths under `public/...` (e.g. `public/classified/...`). Strip `storage/`, absolute prefixes, backslashes. Missing files → log + skip row. |
| User IDs | Prefer **preserve** `users.id` if target is empty. Always insert `user_legacy_ids` with `source = 'MAIN'`, `legacy_id = old.id`, `user_id = new.id`. |
| Category IDs | Old `category1s`…`category4s` + `categories` **cannot** keep the same IDs in one `categories` table. Maintain remap files: `cat1.json`, `cat2.json`, `cat3.json`, `cat4.json`, `categories_tree.json`. |
| Polymorphic FKs | Favorites, reports, reviews, saves, chat context must use **post-remap** entity IDs. |
| Passwords | Copy bcrypt hashes as-is into `users.password` if login-with-password is still used. OTP-only users can have `password = NULL`. |
| Auth tokens | **Do not migrate** OAuth/Sanctum/Passport tokens. Force re-login. |

## Suggested migration order

| Phase | What | Depends on |
|------:|------|------------|
| 0 | Skip framework / obsolete tables | — |
| 1 | `provinces` → `provinces`, `cities` → `cities` | — |
| 2 | `category1s`–`category4s` (+ optional `categories`) → `categories` | — |
| 3 | `users` + `user_metas` → `users` + `user_legacy_ids`; Spatie roles → `users.role` | — |
| 4 | `tag` → `tags`; selective `administrations` → `platform_settings` | users |
| 5 | `advertisements` → `classified_listings`; `properties` → `owner_product_registrations` | users, geo, categories |
| 6 | `files` → typed `*_media` (by FK) | listings / products |
| 7 | `post*` → `articles` + reactions/comments; `slides*` → `feed_items` / `feed_item_frames` | users, categories |
| 8 | `vendor` / `vendor_attachment` / `product` / `product_attachment` | users, categories |
| 9 | `order` / `order_item` / `wallet` | users, vendors, products |
| 10 | `price_destination` / `price_subject` / `price_history` → market price stack | geo |
| 11 | `event` / `event_media` | — |
| 12 | Chat stack → `conversations*` | users, listings |
| 13 | `favorites` / saves / `user_follower` | entities above |
| 14 | `reviews` / post&slide reviews → `listing_reviews` / `content_comments` | entities |
| 15 | `reports` / `tickets` / `ticket_items` | users, orders, listings |
| 16 | `notifications` / `device_tokens` | users |
| 17 | Optional analytics / search | entities |
| 18 | Optional audit / tokens | users |

After each phase: row-count check + orphan FK check (see [Validation](#validation)).

---

## Complete old → new table map

Legend:

- **MIGRATE** — must move data  
- **SKIP** — no useful target / framework junk  
- **PARTIAL** — migrate known keys only; archive the rest  

### Phase 0 — SKIP (framework / obsolete)

| Old table | Action | Reason |
|-----------|--------|--------|
| `migrations` | SKIP | Laravel migration history |
| `jobs` | SKIP | Queue |
| `failed_jobs` | SKIP | Queue |
| `password_reset_tokens` | SKIP | Ephemeral |
| `personal_access_tokens` | SKIP | Sanctum |
| `oauth_access_tokens` | SKIP | Passport |
| `oauth_auth_codes` | SKIP | Passport |
| `oauth_clients` | SKIP | Passport |
| `oauth_personal_access_clients` | SKIP | Passport |
| `oauth_refresh_tokens` | SKIP | Passport |
| `clients` | SKIP | OAuth clients |
| `refresh_tokens` | SKIP | Old refresh model |
| `permissions` | SKIP | No permissions table in new app |
| `model_has_permissions` | SKIP | |
| `role_has_permissions` | SKIP | |
| `countries` | SKIP | New app is Iran-only (no countries table) |
| `country_metas` | SKIP | |
| `province_metas` | SKIP | EAV unused |
| `city_metas` | SKIP | EAV unused |
| `advertisement_metas` | SKIP | Empty shell |
| `property_metas` | SKIP | Empty shell |
| `media` | SKIP | No media content table in new schema |
| `media_metas` | SKIP | |
| `products` (plural stub) | SKIP | Not the commerce catalog — do **not** confuse with `product` |
| `markets` | SKIP | Abandoned ads clone (unless product says otherwise) |
| `temporary_docs` | SKIP | New supplier docs are a different system |
| `interactions` | SKIP | CRM trees obsolete |
| `interaction_subjects` | SKIP | |
| `interaction_items` | SKIP | |
| `departments` | SKIP | No departments in new tickets |
| `department_user` | SKIP | |
| `message_deletes` | SKIP | No per-user message delete model |
| `reactions` | SKIP / archive | Prefer `post_reaction` / `slide_reaction` paths |

---

### Phase 1 — Geography

#### `provinces` → `provinces` (MIGRATE)

| Old | New | Notes |
|-----|-----|-------|
| `id` | `id` | Prefer preserve |
| `name` | `name` | |
| — | `slug` | Generate unique slug from name |
| `country_id` | — | DROP |
| `deleted_at` | `deleted_at` | Soft-deleted → also set `is_active = 0` if column exists |
| `created_at` / `updated_at` | same | |

#### `cities` → `cities` (MIGRATE)

| Old | New | Notes |
|-----|-----|-------|
| `id` | `id` | Prefer preserve |
| `province_id` | `province_id` | Must exist in new `provinces` |
| `name` | `name` | |
| — | `slug` | Generate |
| `deleted_at` | `deleted_at` | |

---

### Phase 2 — Categories

Old app has **two** trees:

1. `category1s` → `category2s` → `category3s` → `category4s` (used by ads / properties)  
2. `categories` (parent_id tree, used by `product` / some content)

Both flatten into one new table: **`categories`**.

#### `category1s` / `category2s` / `category3s` / `category4s` → `categories` (MIGRATE)

1. Insert level-1 as roots (`parent_id = NULL`).
2. Insert level-2 with `parent_id` = remapped level-1 id.
3. Same for level-3 / level-4.
4. Set `domain`:
   - Ads tree → `CLASSIFIED`
   - Property tree categories → `OWNER_PRODUCT` (if separate trees; otherwise same tree with domain by usage)
5. Generate `slug`; soft-delete → `status = INACTIVE`.
6. Save remap maps. Listings must point to the **deepest non-null** category id (prefer `category4_id`, else 3, else 2, else 1).

#### `categories` → `categories` (MIGRATE or merge carefully)

- Use a **separate remap namespace** (`legacy_categories_id → new_id`).
- Used by old `product.category_id`.
- Do not reuse ids from category1–4 without collision checks.

---

### Phase 3 — Users & roles

#### `users` → `users` + `user_legacy_ids` (MIGRATE)

| Old | New | Notes |
|-----|-----|-------|
| `id` | `id` | Preserve if possible |
| `phone_number` | `phone` | Required, unique. Normalize `09…` / `+98…` |
| `nick_name` | `username` | Unique; null if empty/duplicate |
| `first_name` | `first_name` | |
| `last_name` | `last_name` | |
| `email` | `email` | |
| `password` | `password` | Keep hash |
| `active` | `status` | `1 → ACTIVE`, `0 → INACTIVE` |
| `enable_notification` | `sms_notifications_enabled` | Parse truthy strings / `1` |
| `deleted_at` | `deleted_at` | |
| `created_at` / `updated_at` | same | |
| `credit` | → seed `wallets` | See wallet phase |
| `app_token`, `bio`, `tel`, `post_code`, `address`, `identification`, `reputation`, `referral_*`, `account_status`, `last_seen`, `birth_date` | DROP / archive CSV | No 1:1 columns |

Also insert:

```text
user_legacy_ids (user_id, source='MAIN', legacy_id=<old users.id>)
```

#### `user_metas` → flatten into `users` (PARTIAL)

| Meta key (examples) | Target |
|---------------------|--------|
| avatar / profile_image / photo | `users.avatar` (normalized path) |
| Unknown keys | Archive CSV — do not invent columns |

#### `roles` + `model_has_roles` → `users.role` (MIGRATE)

New schema has **no** `roles` table — single enum on `users.role`.

Suggested priority if multiple roles:  
`SUPER_ADMIN` > `ADMIN` > `SELLER` > `CUSTOMER` (and any other values in `ROLES` enum).

Map Spatie role **names** via an explicit lookup table before import.

#### `access_tokens` → `tokens` (OPTIONAL — usually SKIP)

If you must migrate sessions: hash tokens into `token_hash`; set `revoked` from `revoked_at`. Prefer force re-login.

#### `user_activities` → `audit_logs` (OPTIONAL / PARTIAL)

| Old | New |
|-----|-----|
| `user_id` | `actor_user_id` |
| `description` | `action` |
| `ip` / `device` | `ip` / `user_agent` |

Otherwise SKIP.

---

### Phase 4 — Tags & settings

#### `tag` → `tags` (MIGRATE)

| Old | New |
|-----|-----|
| `name` / `slug` | same |
| — | `scope = CONTENT` |

There is **no** old post↔tag pivot in the dump. `article_tags` only if you reconstruct from `post.keyword` / `post_meta`.

#### `administrations` → `platform_settings` (PARTIAL)

| Old | New |
|-----|-----|
| `key` | `key` |
| `value` (text) | JSON-wrap string/number/bool |

Only migrate **known** keys used by the new app. Archive the rest.

---

### Phase 5 — Classified ads & owner products

#### `advertisements` → `classified_listings` (MIGRATE)

| Old | New | Notes |
|-----|-----|-------|
| `id` | `id` | Prefer preserve |
| `user_id` | `user_id` | Remap via `user_legacy_ids` if ids changed |
| `province_id` / `city_id` | same | |
| `category4_id`…`category1_id` | `category_id` | Deepest remapped leaf |
| `title` | `title` | Required — skip or placeholder if null |
| `description` | `description` | |
| `price` | `price` | varchar → decimal |
| `fixed_price` | `is_fixed_price` | |
| `exchangeable` | `is_exchangeable` | |
| `off_percentage` | `discount` | |
| `latitude` / `longitude` | same | varchar → decimal |
| `formatted_address` | `address` | |
| `district` | `district` | |
| `order_code` | `order_code` | Cast to varchar(12); must be unique |
| `visited` | `view_count` | |
| `published_at` | `published_at` | |
| `upgrade` / `upgrade_until` | `promotion_tier` / `promotion_until` | Map upgrade flag → tier number |
| `status` | **`status` + `approval_status`** | Split visibility vs moderation (see enum appendix) |
| `status_description` | `approval_reject_reason` | When rejected |
| `deleted_at` | `deleted_at` | |
| Equipment fields `model`, `worked_hour`, `created_year`, `lastic_status`, `document_status` | optional `listing_equipment_profiles` | Only if you want equipment data on classifieds |
| `uuid`, `admin_id`, `country_id`, `shop_name`, `usage`, `user_defined_category`, `renewal_time`, `edited_times`, `first_message`, `area`, `version`, `s1`, `s2` | DROP / archive | |

#### `properties` → `owner_product_registrations` (MIGRATE)

| Old | New | Notes |
|-----|-----|-------|
| `id` | `id` | Prefer preserve |
| `user_id` | `user_id` | |
| `category*_id` | `category_id` | Leaf remap; domain `OWNER_PRODUCT` |
| `city_id` / `province_id` | as supported by new table | |
| `name` | `title` | |
| `description` | `description` | |
| `owner_phone` | `phone` / contact field | |
| `price` | `price` | |
| `fixed_price` / `exchangeable` / `off_percentage` | matching bool/discount fields | |
| `planting_time` | `planted_at` | |
| `harvesting_time` | `harvested_at` | |
| `process_status` | `process_status` | Map to `OWNER_PRODUCT_PROCESS_STATUSES` |
| `supplied_amount` | `weight` (+ `weight_unit` default) | |
| `order_code` | `order_code` | Unique varchar |
| `visited` | `view_count` | |
| `status` | `status` + `approval_status` | Same split as ads |
| `upgrade` / `upgrade_until` | promotion fields | |
| `deleted_at` | `deleted_at` | |

---

### Phase 6 — Files → media tables

#### `files` → split by FK (MIGRATE)

| Old FK set | New table | Mapping |
|------------|-----------|---------|
| `advertisement_id` NOT NULL | `classified_listing_media` | `listing_id`, `file_path` ← `address` |
| `property_id` NOT NULL | `owner_product_registration_media` | `registration_id`, `file_path` |
| `product_id` NOT NULL | `product_media` | `product_id`, `file_path` (vendor catalog) |
| profile/avatar only (`user_id`, no listing) | `users.avatar` | If clearly avatar |
| `user_message_id` / `chat_room_id` | SKIP or message `metadata` JSON | Optional |
| `banner_id` / `media_id` only | SKIP | No target |

Rules:

- Infer `media_kind` from extension (`IMAGE` / `VIDEO` / …).
- `sort_order` by `id` or `created_at`.
- First image may be primary where the new table has `is_primary`.

#### `product_attachment` → `product_media` (MIGRATE)

`address` → `file_path`; `product_id` → `product_id`.

#### `vendor_attachment` → `vendor_media` (MIGRATE)

Same pattern.

#### `post_attachment` (PARTIAL)

Prefer cover from `post.cover_image` / `thumbnail`. Extra attachments: no article gallery table — archive paths or keep cover only.

#### `event_media` → `event_media` (MIGRATE)

`media` → `file_path`; `event_id` → `event_id`.

---

### Phase 7 — Posts & slides (content / feed)

#### `post` → `articles` (MIGRATE)

| Old | New |
|-----|-----|
| `user_id` | `author_user_id` |
| `title` / `slug` / `excerpt` | same |
| `content` | `body` |
| `cover_image` / `thumbnail` | `cover_image_path` |
| `status` (`draft`/`published`/`archived`) | `status` (`CONTENT_STATUSES`) + set `approval_status` |
| `published_at` | `published_at` |
| `priority` | `blog_priority` (clamp to allowed range) |
| — | `kind` default `ARTICLE` |

#### `post_reaction` → `content_reactions` (MIGRATE)

`entity_type = ARTICLE`, `entity_id = post_id`, remap user.

#### `post_review` → `content_comments` (MIGRATE)

`entity_type = ARTICLE`; `reply_to` → `reply_to_id`; map approval; **drop** `score` (comments have no score).

#### `post_save` → `user_saved_items` (MIGRATE)

`entity_type = ARTICLE`.

#### `post_meta` (PARTIAL / SKIP)

Archive EAV; only migrate known SEO keys if needed.

#### `slides` → `feed_items` (MIGRATE)

| Old | New |
|-----|-----|
| `user_id` | `author_user_id` |
| `category_id` | remap |
| `title` | `title` |
| `description` / `body` | `summary` |
| `cover` | `cover_image_path` |
| `link` | `cta_url` |
| `views` | `view_count` |
| `priority` | `featured_sort_order` |
| `published_at` / `status` | same pattern as content |
| — | `format` (`STORY` / `GALLERY`) from presence of `slide_items` |

#### `slide_items` → `feed_item_frames` (MIGRATE)

| Old | New |
|-----|-----|
| `slide_id` | `feed_item_id` |
| `head` | `title` |
| `body` | `body` |
| `media` | `media_path` + infer `media_kind` |

#### `slide_reaction` / `slide_review` / `slide_save`

Same as post_* with `entity_type = FEED_ITEM`.

---

### Phase 8 — Vendors & catalog products

#### `vendor` → `vendors` (MIGRATE)

| Old | New |
|-----|-----|
| `id` | `id` |
| `user_id` | `user_id` |
| `name` / `slug` | same |
| `deleted_at` | `deleted_at` + `is_active = 0` if deleted |

New fields (`description`, `city_id`, `address`, `is_verified`) → null / false.

#### `product` → `products` (MIGRATE)

| Old | New |
|-----|-----|
| `vendor_id` | `vendor_id` |
| `category_id` | remap via **legacy `categories`** map |
| `name` / `slug` / `description` / `price` | same |
| `stock_quantity` | `stock_quantity` |
| `parent_id` | `parent_id` |
| `type` | `PRODUCT_TYPES` (`SIMPLE` / `VARIANT` / `BUNDLE`) via lookup |
| `status` | `STATUSES` via lookup |

---

### Phase 9 — Orders & wallet

#### `order` → `orders` (MIGRATE)

| Old | New | Notes |
|-----|-----|-------|
| `user_id` | `buyer_user_id` | |
| — | `vendor_id` | **Derive** from `order_item` → `product.vendor_id` (assert single vendor) |
| `location_id` | `city_id` | Only if it was a city id |
| `status` | `ORDER_STATUSES` | Lookup |
| `total_amount` | `total_amount` | |
| `tracking_code` | `tracking_code` | |
| `ref_num` / `rrn` / `trace_num` | `payment_ref_code` | Concat or pick primary |
| — | `payment_status` | Infer from payment refs |

#### `order_item` → `order_items` (MIGRATE)

| Old | New |
|-----|-----|
| `order_id` / `product_id` / `quantity` | same |
| `price` | `unit_price` |
| — | `total_price = quantity * unit_price` |

#### `wallet` → `wallets` (MIGRATE)

| Old | New |
|-----|-----|
| `user_id` | `user_id` |
| `balance` | `balance` |
| — | `currency` default `IRR` |

If a user has `users.credit` but no wallet row, create wallet from credit.  
`wallet_transactions` = NEW — leave empty, or insert one `ADJUSTMENT` opening balance if finance requires it.

---

### Phase 10 — Market prices

| Old | New | Notes |
|-----|-----|-------|
| `price_destination` | `market_hubs` | `name` → name+slug; `price_deadline` → `publish_deadline` |
| `price_subject` | `price_commodities` (+ optional variants) | Tree via `parent_id`; link hubs with `market_hub_tracked_items` |
| `price_history` | `market_price_snapshots` | Map subject → commodity; hub via subject’s destination; `min_price`/`max_price`; `traded_price` → `reference_price`; `effective_date`; `source = IMPORT` |

Collapse duplicates on unique (hub, commodity, variant, date).

---

### Phase 11 — Events

#### `event` → `events` (MIGRATE)

| Old | New |
|-----|-----|
| `title` / `slug` | same |
| `date` | `starts_at` |
| `end_time` | `ends_at` |
| `location` / `description` / `executor` / `sponsor` / `category` | matching columns |
| — | `published_at` = `created_at` or `starts_at` |

`event_media` — see Phase 6.

---

### Phase 12 — Chat

| Old | New | Notes |
|-----|-----|-------|
| `chat_rooms` | `conversations` | `uuid` → `public_id`; `name` → `title`; `active` → `is_active`; deleted → `archived_at` |
| `chat_room_users` | `conversation_members` | roles from `owner_id`/`admin_id`; soft-delete → `left_at` / `is_hidden` |
| `user_messages` | `conversation_messages` | `user_id` → `sender_user_id`; `reply_to` → `reply_to_id`; listing FKs → `kind=LISTING_CARD` + metadata |
| `message_status` | into `conversation_members` | aggregate `last_read_at` / `last_read_message_id` |
| `user_deleted_chatroom` | `conversation_members` | `is_hidden = 1`, `hidden_at` |

Infer conversation `kind` / `context_type` / `context_id` from messages linked to ads/properties.

---

### Phase 13 — Follows & saves

#### `favorites` → `user_saved_items` (MIGRATE)

Pick the first non-null FK:

| Old FK | `entity_type` |
|--------|----------------|
| `advertisement_id` | `CLASSIFIED` |
| `property_id` | `OWNER_PRODUCT` |
| `product_id` | Archive — no product save type (or map later if product adds it) |
| `media_id` | SKIP |

#### `user_follower` → `follows` (MIGRATE)

| Old | New |
|-----|-----|
| `follower_id` | `follower_id` |
| `user_id` | `following_id` |
| `unfollowed_at` IS NULL | status `FOLLOWING` |
| else | `UNFOLLOWED` |

---

### Phase 14 — Reviews / comments

#### `reviews` → `listing_reviews` (MIGRATE)

| Old FK | `entity_type` |
|--------|----------------|
| `advertisement_id` | `CLASSIFIED` |
| `property_id` | `OWNER_PRODUCT` |
| `media_id` / `product_id` | SKIP / archive |

Map `score`, `body`, `reply_to` → `reply_to_id`; set approval policy.

`post_review` / `slide_review` already covered in Phase 7 → `content_comments`.

---

### Phase 15 — Reports & tickets

#### `reports` → `reports` (MIGRATE)

- `user_id` → `reporter_user_id`
- First non-null entity FK → `entity_type` + `entity_id` (`CLASSIFIED`, `OWNER_PRODUCT`, `USER`, …)
- `body` → `description`
- Status Persian/string → `REPORT_STATUSES`

#### `tickets` → `tickets` (MIGRATE)

| Old | New |
|-----|-----|
| `user_id` | `user_id` |
| `referred_to` | `assigned_to_id` |
| `req_id` | `ticket_number` (or generate) |
| `title` | `subject` |
| `priority` | `TICKET_PRIORITIES` |
| `status` | `TICKET_STATUSES` |
| `order_id` | `related_order_id` if valid |
| `description` | first `ticket_messages` row |
| `department_id` | DROP |

#### `ticket_items` → `ticket_messages` (MIGRATE)

| Old | New |
|-----|-----|
| `ticket_id` | `ticket_id` |
| `user_id` | `sender_id` |
| `body` | `body` |
| `attachments` | JSON array of normalized paths |

---

### Phase 16 — Notifications & devices

#### `notifications` → `notifications` (MIGRATE)

| Old | New |
|-----|-----|
| `user_id` | `user_id` |
| `type` | clamp to `NOTIFICATION_TYPES` (unknown → `SYSTEM`) |
| `title` | `title` |
| `body` | `message` |
| `data` | `metadata` JSON |
| `read_at` | `read_at` + status READ/UNREAD |

#### `device_tokens` → `device_tokens` (MIGRATE)

`token`, `platform` (`android`/`ios`/`web`), `user_id`, `deleted_at`. Unique on token — dedupe.

---

### Phase 17 — Search (optional)

#### `search_histories` → `search_events` (PARTIAL / lossy)

Old rows are often entity-click history, not typed search. Migrate only if `title` looks like a search term; set `resource` from which FK is set. Otherwise SKIP.

---

## NEW tables — leave empty

Do **not** invent legacy sources for these. They are new product surfaces:

- Supplier / business: `supplier_applications`, `business_profiles`, `business_supplier_profiles`, `business_drone_profiles`, `business_combine_profiles`, `business_types`, `business_type_members`, `supplier_trust_verifications`, `catalog_products`, `product_offers`, `marketplace_requests`, `marketplace_proposals`, `marketplace_orders`
- Equipment: `equipment_types`, `business_equipment_offerings`, `equipment_service_requests`, `equipment_service_quotes`, `equipment_service_orders` (except optional `listing_equipment_profiles` filled from ad equipment columns)
- Videos: `videos`, `video_tags`
- Analytics: `anonymous_sessions`, `track_events`, `entity_metrics` (optional: seed `view_count` from listing `visited` instead)
- Other: `notification_dismissals`, `wallet_transactions` (unless synthetic opening balance), `article_tags` (unless reconstructed)

---

## Enum / status cheat sheet

Old Persian / free-text statuses must be mapped from **live distinct values**, not from mojibake in the schema dump.

| Area | Old shape | New shape |
|------|-----------|-----------|
| User | `active` tinyint | `status` `ACTIVE` / `INACTIVE` |
| Listing | single `status` string | **Split** `status` (ACTIVE/INACTIVE) + `approval_status` (PENDING/APPROVED/REJECTED) |
| Content | draft / published / archived | `CONTENT_STATUSES` + approval |
| Follow | `unfollowed_at` | `FOLLOWING` / `UNFOLLOWED` |
| Saves | multi-column FKs | polymorphic `entity_type` + `entity_id` |
| Reports | multi-column FKs + string status | `entity_type` + `REPORT_STATUSES` |
| Tickets | string priority/status | `TICKET_PRIORITIES` / `TICKET_STATUSES` |
| Notifications | free `type` | clamp to `NOTIFICATION_TYPES` |
| Product type | char / Persian | `PRODUCT_TYPES` |
| Owner crop stage | `process_status` | `OWNER_PRODUCT_PROCESS_STATUSES` |

**Practical tip:** Before cutover, run on old DB:

```sql
SELECT status, COUNT(*) FROM advertisements GROUP BY status;
SELECT status, COUNT(*) FROM properties GROUP BY status;
SELECT status, COUNT(*) FROM post GROUP BY status;
SELECT status, COUNT(*) FROM `order` GROUP BY status;
SELECT name, COUNT(*) FROM roles r
  JOIN model_has_roles mhr ON mhr.role_id = r.id
 GROUP BY name;
```

Build a signed-off lookup CSV for each.

---

## Media file copy checklist

1. Collect paths from: `files.address`, `*_attachment.address`, `slides.cover`, `slide_items.media`, `post.cover_image`, `post.thumbnail`, `event_media.media`, avatar metas.
2. Normalize → `public/...`.
3. Copy binaries into the new server’s public directory (same relative path after normalize).
4. Log missing files; do not fail the whole import.
5. Spot-check 20 random URLs in staging.

---

## Validation

After each phase (example patterns):

```sql
-- Counts (adjust names)
SELECT 'users' AS t, COUNT(*) FROM users
UNION ALL SELECT 'classified_listings', COUNT(*) FROM classified_listings
UNION ALL SELECT 'owner_product_registrations', COUNT(*) FROM owner_product_registrations
UNION ALL SELECT 'classified_listing_media', COUNT(*) FROM classified_listing_media;

-- Orphan listings
SELECT COUNT(*) FROM classified_listings cl
LEFT JOIN users u ON u.id = cl.user_id
WHERE u.id IS NULL;

-- Legacy map coverage
SELECT COUNT(*) FROM user_legacy_ids WHERE source = 'MAIN';

-- Duplicate phones / order codes
SELECT phone, COUNT(*) FROM users GROUP BY phone HAVING COUNT(*) > 1;
SELECT order_code, COUNT(*) FROM classified_listings GROUP BY order_code HAVING COUNT(*) > 1;
```

Compare old vs new counts using the remap maps (categories will not match 1:1 by id).

### Sign-off checklist

- [ ] Users can log in (OTP / password as designed)
- [ ] Classified feed shows migrated ads with images
- [ ] Owner products show with images
- [ ] Chat history opens for sample rooms
- [ ] Orders/wallet balances match finance spot checks
- [ ] Market prices visible for sample hubs
- [ ] Notifications / device tokens sample OK
- [ ] No critical orphan FKs
- [ ] NEW features (supplier apply, equipment, videos) start empty and work for new data

---

## Deliverables the migration engineer should produce

1. Remap JSON/CSV files (`user`, `cat1`–`cat4`, `categories`, `classified`, `owner_product`, `vendor`, `product`, `conversation`, …).
2. Status/role lookup tables signed by product.
3. Media copy log (copied / missing).
4. Row-count before/after report.
5. List of SKIPPED old tables with reason (this doc §Phase 0 + PARTIAL archives).

---

## Quick index — every old table

| Old table | Target | Action |
|-----------|--------|--------|
| `access_tokens` | `tokens` | OPTIONAL SKIP |
| `administrations` | `platform_settings` | PARTIAL |
| `advertisement_metas` | — | SKIP |
| `advertisements` | `classified_listings` | MIGRATE |
| `categories` | `categories` | MIGRATE (separate remap) |
| `category1s` | `categories` | MIGRATE |
| `category2s` | `categories` | MIGRATE |
| `category3s` | `categories` | MIGRATE |
| `category4s` | `categories` | MIGRATE |
| `chat_room_users` | `conversation_members` | MIGRATE |
| `chat_rooms` | `conversations` | MIGRATE |
| `cities` | `cities` | MIGRATE |
| `city_metas` | — | SKIP |
| `clients` | — | SKIP |
| `countries` | — | SKIP |
| `country_metas` | — | SKIP |
| `department_user` | — | SKIP |
| `departments` | — | SKIP |
| `device_tokens` | `device_tokens` | MIGRATE |
| `event` | `events` | MIGRATE |
| `event_media` | `event_media` | MIGRATE |
| `failed_jobs` | — | SKIP |
| `favorites` | `user_saved_items` | MIGRATE |
| `files` | `*_media` / avatar | MIGRATE (split) |
| `interaction_items` | — | SKIP |
| `interaction_subjects` | — | SKIP |
| `interactions` | — | SKIP |
| `jobs` | — | SKIP |
| `markets` | — | SKIP |
| `media` | — | SKIP |
| `media_metas` | — | SKIP |
| `message_deletes` | — | SKIP |
| `message_status` | `conversation_members` | MIGRATE (aggregate) |
| `migrations` | — | SKIP |
| `model_has_permissions` | — | SKIP |
| `model_has_roles` | `users.role` | MIGRATE |
| `notifications` | `notifications` | MIGRATE |
| `oauth_*` (5 tables) | — | SKIP |
| `order` | `orders` | MIGRATE |
| `order_item` | `order_items` | MIGRATE |
| `password_reset_tokens` | — | SKIP |
| `permissions` | — | SKIP |
| `personal_access_tokens` | — | SKIP |
| `post` | `articles` | MIGRATE |
| `post_attachment` | articles cover / archive | PARTIAL |
| `post_meta` | — | PARTIAL / SKIP |
| `post_reaction` | `content_reactions` | MIGRATE |
| `post_review` | `content_comments` | MIGRATE |
| `post_save` | `user_saved_items` | MIGRATE |
| `price_destination` | `market_hubs` | MIGRATE |
| `price_history` | `market_price_snapshots` | MIGRATE |
| `price_subject` | `price_commodities` (+ tracked items) | MIGRATE |
| `product` | `products` | MIGRATE |
| `product_attachment` | `product_media` | MIGRATE |
| `products` | — | SKIP (stub) |
| `properties` | `owner_product_registrations` | MIGRATE |
| `property_metas` | — | SKIP |
| `province_metas` | — | SKIP |
| `provinces` | `provinces` | MIGRATE |
| `reactions` | — | SKIP |
| `refresh_tokens` | — | SKIP |
| `reports` | `reports` | MIGRATE |
| `reviews` | `listing_reviews` | MIGRATE |
| `role_has_permissions` | — | SKIP |
| `roles` | `users.role` | MIGRATE (via model_has_roles) |
| `search_histories` | `search_events` | PARTIAL |
| `slide_items` | `feed_item_frames` | MIGRATE |
| `slide_reaction` | `content_reactions` | MIGRATE |
| `slide_review` | `content_comments` | MIGRATE |
| `slide_save` | `user_saved_items` | MIGRATE |
| `slides` | `feed_items` | MIGRATE |
| `tag` | `tags` | MIGRATE |
| `temporary_docs` | — | SKIP |
| `ticket_items` | `ticket_messages` | MIGRATE |
| `tickets` | `tickets` | MIGRATE |
| `user_activities` | `audit_logs` | OPTIONAL |
| `user_deleted_chatroom` | `conversation_members` | MIGRATE |
| `user_follower` | `follows` | MIGRATE |
| `user_messages` | `conversation_messages` | MIGRATE |
| `user_metas` | `users` (flatten) | PARTIAL |
| `users` | `users` + `user_legacy_ids` | MIGRATE |
| `vendor` | `vendors` | MIGRATE |
| `vendor_attachment` | `vendor_media` | MIGRATE |
| `wallet` | `wallets` | MIGRATE |

---

*Generated for First Farmer server from legacy dump `sinaadbv1app (13).sql` vs current Drizzle schema. Update this file if schema enums/columns change before cutover.*
