# Inputs Suppliers — Complete Workflow Plan

> **Status:** Design / planning document  
> **Scope:** End-to-end lifecycle for **INPUTS** (نهاده و تجهیزات) suppliers — onboarding, trust, catalog, marketplace requests, bids, contracts, and monetization  
> **Mirror of:** Product supplier workflow (`docs/supply-marketplace-contract-plan.md`, `docs/supply-marketplace-progress.md`)  
> **Rollout:** INPUTS shares the same architecture as PRODUCT today; **money features** (escrow, RFP packs, Quick/Pin) ship in **Phase 2b** after product burn-in  
> **Codebase baseline:** Mirrored stacks — `inputs_business_profiles`, `inputs_supply_*`, `/inputs-supply`, `/inputs/{slug}`  
> **Last updated:** 2026-08-29

---

## Table of contents

1. [Vision](#1-vision)
2. [How this relates to product suppliers](#2-how-this-relates-to-product-suppliers)
3. [Actors & entry points](#3-actors--entry-points)
4. [Stack overview (mirrored architecture)](#4-stack-overview-mirrored-architecture)
5. [Phase model](#5-phase-model)
6. [Complete workflows](#6-complete-workflows)
   - [6.1 Normal user → inputs supplier application](#61-normal-user--inputs-supplier-application)
   - [6.2 Admin review → business creation](#62-admin-review--business-creation)
   - [6.3 Post-approval profile & edit](#63-post-approval-profile--edit)
   - [6.4 Trust ladder (specialty → green → gold)](#64-trust-ladder-specialty--green--gold)
   - [6.5 Catalog (listings)](#65-catalog-listings)
   - [6.6 Buyer creates supply request](#66-buyer-creates-supply-request)
   - [6.7 Supplier inbox & matching](#67-supplier-inbox--matching)
   - [6.8 Supplier bids](#68-supplier-bids)
   - [6.9 Buyer accepts → contract → chat](#69-buyer-accepts--contract--chat)
   - [6.10 Price inquiry (no contract path)](#610-price-inquiry-no-contract-path)
   - [6.11 Contracts list & lifecycle](#611-contracts-list--lifecycle)
7. [Forms & field differences (INPUTS vs PRODUCT)](#7-forms--field-differences-inputs-vs-product)
8. [Trust, matching & monetization](#8-trust-matching--monetization)
9. [API surface (`inputs-supply`)](#9-api-surface-inputs-supply)
10. [Client routes & screens](#10-client-routes--screens)
11. [Database (INPUTS tables)](#11-database-inputs-tables)
12. [Notifications & conversations](#12-notifications--conversations)
13. [Admin & ops](#13-admin--ops)
14. [Feature flags & rollout order](#14-feature-flags--rollout-order)
15. [Implementation checklist](#15-implementation-checklist)
16. [Known gaps & sync items](#16-known-gaps--sync-items)
17. [Appendix — glossary & enums](#17-appendix--glossary--enums)

---

## 1. Vision

Give **inputs & equipment suppliers** (کود، بذر، سم، آبیاری، گلخانه، ماشین‌آلات، ابزار، قطعات) the **same trustworthy marketplace** as agricultural product suppliers:

- Discoverable public profile + catalog
- Receive **matched OPEN RFPs** and **DIRECT** requests
- Bid with price, quantity, delivery, optional media
- Accept → **قرارداد** + in-app chat (Phase 0: contact-only)
- Later: escrow (بیعانه), collateral, کارشناس — same model as product, gated to Phase 2b

**Principle:** One parent `business_profiles` row per user hub; **INPUTS** is a **child stack** alongside **PRODUCT**, not a separate app. A user may hold both stacks under one business parent.

---

## 2. How this relates to product suppliers

| Topic | PRODUCT | INPUTS |
|-------|---------|--------|
| Business kind | `PRODUCT` | `INPUTS` |
| Child profile table | `product_business_profiles` | `inputs_business_profiles` |
| Supply API prefix | `/product-supply` | `/inputs-supply` |
| Public directory | `/suppliers`, `/suppliers/{slug}` | `/inputs`, `/inputs/{slug}` |
| Apply URL | `/suppliers/apply?kind=PRODUCT` | `/suppliers/apply?kind=INPUTS` |
| Manage URL | `/profile/business/{id}?kind=PRODUCT&tab=…` | `/profile/business/{id}?kind=INPUTS&tab=…` |
| Matching / inbox / bids | ✅ Shared logic via `createSupplyKindRoutes("INPUTS")` | ✅ Same |
| Phase 1 money (Quick/Pin, RFP packs, bid slots) | ✅ Mounted on `/product-supply` | ❌ Not yet (`SUPPLY_PHASE1_MONEY_KINDS`) |
| Phase 2 escrow | ✅ Product first (`SUPPLY_ESCROW_KINDS = ["PRODUCT"]`) | ❌ Forced `CONTACT_ONLY` until Phase 2b |
| Collateral lock | `POST /me/business/product/collateral/lock` | Planned: `…/inputs/collateral/lock` |

**Shared services:** `supply-request.service.ts`, `supply-matching.utils.ts`, `supply-contract.service.ts`, wallet, platform settings key `supply_marketplace`.

**Reference docs:**
- `docs/supply-marketplace-contract-plan.md` — full contract/escrow design (both kinds)
- `docs/supply-marketplace-progress.md` — what shipped on product first
- `docs/BUSINESS-PLATFORM-TECHNICAL-PLAN.md` — parent business hub model

---

## 3. Actors & entry points

| Actor | Role | INPUTS-specific entry |
|-------|------|------------------------|
| Visitor | Discovers inputs suppliers | `/inputs` feed |
| Buyer (any user) | Posts نهاده request | `/inputs/request` or from listing/profile |
| Inputs supplier owner | Manages business | `/profile/business` → manage with `?kind=INPUTS` |
| Applicant | Applies before approval | `/suppliers/apply?kind=INPUTS` |
| Admin | Reviews applications & OPEN RFPs | Admin business applications + `/admin/inputs-supply/requests` |
| Platform | Matching, waves, flags | `supply_marketplace` settings |

---

## 4. Stack overview (mirrored architecture)

```text
users
  └── business_profiles (parent — shared name, location, media, trustLevel)
        ├── product_business_profiles   (kind=PRODUCT child)
        └── inputs_business_profiles    (kind=INPUTS child)

inputs_business_profiles
  └── inputs_supplier_listings (catalog SKUs)

inputs_supply_requests
  ├── inputs_supply_bids
  │     └── inputs_supply_orders (contracts)
  └── conversation context: INPUTS_SUPPLY

Shared globally:
  wallets, wallet_holds, supplier_trust_verifications, platform_settings
```

**Rule:** Never mix PRODUCT and INPUTS rows in one request/bid/order. Stack is chosen at API mount (`/inputs-supply` vs `/product-supply`) and stored implicitly via table family.

---

## 5. Phase model

| Phase | INPUTS behavior | Product parity |
|-------|-----------------|----------------|
| **0 — Live now** | Apply → approve → catalog → RFP → bid → accept → chat (`CONTACT_ONLY`) | Same |
| **1 — Matching** | Coverage + category match, waves (when enabled), inbox sort | Same logic; **paid** promotion APIs product-only |
| **2a — Escrow** | **Skipped** — accept always contact-only | Product only |
| **2b — Inputs money** | Add `INPUTS` to escrow + Phase 1 money kinds; mount routes on `/inputs-supply` | Mirror product |
| **3 — کارشناس** | Shared dispute/inspection model | Both kinds |

**Default flags (safe):** `escrowEnabled=false`, `requestPromotion.enabled=false`, `bidLimits.enforceBidCaps=false`, `quota.enforceQuota=false`, `waves.enabled=false`.

---

## 6. Complete workflows

### 6.1 Normal user → inputs supplier application

```text
User signs up / logs in (OTP)
        │
        ▼
Opens /suppliers/apply?kind=INPUTS
        │
        ▼
Multi-step wizard (same shell as PRODUCT; different enums/copy)
        │
        ├─ Step 1 intro: displayName, description, location (province/city/map), address
        ├─ Step 2 activity: INPUTS roles, INPUTS activity categories, cooperationTypes,
        │                   paymentTerms, coverage provinces / nationwide / export,
        │                   yearsOfExperience, interestTags (برندها/محصولات)
        ├─ Step 3 contacts: phone, website, instagram, telegram, whatsapp
        ├─ Step 4 media: logo, gallery, video (Arvan channel)
        └─ Step 5 review: termsAccepted → submit
        │
        ▼
POST /api/v1/businesses/applications  (multipart)
  • kind = INPUTS
  • kindPayload = InputsKindPayloadSchema (roles, activityCategories, deal fields, coverage)
  • status → PENDING
        │
        ▼
User sees pending state; can edit if CHANGES_REQUESTED
```

**Statuses:** `DRAFT` → `PENDING` → `APPROVED` | `REJECTED` | `CHANGES_REQUESTED`

**Blocking rules:**
- User may have separate applications per kind (PRODUCT and INPUTS are independent child stacks).
- One active `inputs_business_profiles` child per approved parent (standard pattern).

**Server validation:** `InputsKindPayloadSchema` in `business-kind.registry.ts`  
**Client validation:** `createSupplierApplySchema("INPUTS")` in `create-supplier-application.schema.ts`

---

### 6.2 Admin review → business creation

```text
Admin opens business application queue (filter kind=INPUTS)
        │
        ├─ APPROVE ──► create/update business_profiles parent
        │              create inputs_business_profiles child (ACTIVE)
        │              copy kindPayload fields → child columns + JSON
        │              notify user
        │
        ├─ REJECT ──► reason stored; user may re-apply later
        │
        └─ REQUEST_CHANGES ──► user edits application → resubmit
```

**On approve, child receives:**
- `roles`, `activity_categories`, `transaction_types`, `cooperation_types`, `payment_terms`
- Coverage: `coverage_province_ids`, `coverage_nationwide`, `coverage_export`, `coverage_notes`
- Capacity / experience: `capacity_*`, `years_of_experience`, `interest_tags`
- Media paths from application

**Trust at birth:** `trustLevel = 1` (base — no badge)

---

### 6.3 Post-approval profile & edit

```text
User → /profile/business
        │
        ▼
Select INPUTS stack (if both PRODUCT + INPUTS exist, picker required)
        │
        ▼
/profile/business/{parentId}?kind=INPUTS&tab=…
        │
        ├─ Public page: /inputs/{slug}
        ├─ Edit: /profile/business/{parentId}/edit?kind=INPUTS
        │         PATCH /me/business (parent media, address)
        │         PATCH /me/business/inputs (child trade fields)
        └─ Manage tabs: requests | inquiries | contracts | catalog
```

**Edit form fields (parent):** logo, gallery, video, address, map, contact channels  
**Edit form fields (INPUTS child):** trade name override, roles, categories, cooperation/payment, coverage, capacity

---

### 6.4 Trust ladder (specialty → green → gold)

Same 3-level ladder as PRODUCT (`trustLevel` 1 / 2 / 3 on parent `business_profiles`):

| Level | Badge | How earned | Unlocks (target) |
|-------|-------|------------|------------------|
| 1 | None | Default on approve | Contact-only contracts; base inbox |
| 2 | سبز (verified) | Specialty verification approved | Escrow eligibility (Phase 2b); wave tier 2 |
| 3 | طلایی (featured) | Admin curated featured request | Wave tier 1; higher free RFP quota |

```text
Level 2 — Specialty verification
        │
        ▼
GET /me/business/{id}/trust  → returns specialtyForm blueprint
        │
        ▼
POST /me/business/{id}/specialty-verification  (multipart)
  • shared fields (about, mainProducts, facilityNotes, yearsOfExperience)
  • byRole fields — INPUTS roles use INPUTS_ROLE_FIELDS:
        MANUFACTURER / WHOLESALER / RETAILER / AGENT / IMPORTER / DISTRIBUTOR / OTHER
  • identity: nationalId, fatherName, optional referralCode
  • optional documents
        │
        ▼
Admin reviews → APPROVED sets trustLevel=2 (green)

Level 3 — Featured (optional, later)
        │
        ▼
POST /me/business/{id}/featured-request
        │
        ▼
Admin approves → trustLevel=3 (gold)
```

**INPUTS specialty role fields** (server `supplier-specialty-form.ts`):
- Shared tags: `productTypes`, `brands`, `activityYears`, `supplyCoverage`, `approxCapacity`
- `OTHER`: free-text activity description

**Important:** Trust is on the **parent** business; both PRODUCT and INPUTS children share one `trustLevel` today. If a user has both stacks, verification benefits both inboxes.

---

### 6.5 Catalog (listings)

```text
Supplier → manage tab «کاتالوگ»
        │
        ▼
GET  /me/business/inputs/listings
POST /me/business/inputs/listings  (multipart media)
        │
        ▼
Public: GET /inputs-supply/listings/:id
        linked from /inputs/{slug}
```

**INPUTS listing fields** (`CreateInputsListingSchema`):

| Field | Notes |
|-------|-------|
| `title`, `description` | Required title ≥3 chars |
| `activityCategory` | **Required** enum: FERTILIZER, SEED, … |
| `brand`, `packSize` | Optional text |
| `originType` | DOMESTIC \| IMPORT |
| `itemCondition` | NEW \| USED (machinery/spare parts) |
| `unit` | Default **KG** (product default TON) |
| `basePrice`, `minOrderQty`, capacity fields | Optional commerce hints |
| `specs` | JSON keyed by category — see `listing-specs.ts` |

**Per-category spec keys:**

| Category | Spec keys |
|----------|-----------|
| FERTILIZER | npk, type |
| SEED | crop, variety, seedClass |
| CROP_PROTECTION | activeIngredient, formulation, usageNotes |
| IRRIGATION | systemType, spec |
| GREENHOUSE | structureType, coverType, size |
| MACHINERY | model, year, hours |
| TOOLS | spec |
| SPARE_PARTS | partNumber, oemCompatible |

**Product listing extras (PRODUCT only):** `variety`, `grade`, `originRegion`, `moistureNotes`, `seasonalityNotes`, `packagingNotes`

---

### 6.6 Buyer creates supply request

```text
Buyer (any authenticated user)
        │
        ├─ OPEN RFP ──► /inputs/request
        │                 POST /inputs-supply/requests
        │                 visibility=OPEN → status PENDING_ADMIN
        │
        ├─ DIRECT ──► /inputs/{slug}/request?listingId=…
        │              visibility=DIRECT, targetBusinessId, optional listingId
        │              → status OPEN immediately + notify target
        │
        └─ PRICE_INQUIRY ──► from catalog card
                             POST /inputs-supply/price-inquiries
                             (no bid/accept contract path)
```

**OPEN RFP form** (`supply-request-form.shared.ts`, stack=INPUTS):

| Field | INPUTS-specific |
|-------|-----------------|
| `title` | «نهاده مورد نیاز» |
| `activityCategory` | **Required** — maps to `productType` + `activityCategories[]` |
| `brand`, `packSize` | Appended to description |
| `quantity`, `unit` | Default unit KG; units include UNIT |
| `description` | Min 10 chars; technical specs encouraged |
| `activeDays` | 1–90 days; clock shifts from admin approve |
| `referenceImage` | Optional — multipart on create |

**Admin approve OPEN:**

```text
PENDING_ADMIN ──admin APPROVE──► OPEN
  • set deadline from approval (shiftRequestDeadlineFromApproval)
  • compute waveGold/Green/BaseOpensAt (if waves enabled)
  • notify matched INPUTS suppliers only
```

---

### 6.7 Supplier inbox & matching

```text
Supplier → /profile/business/{id}?kind=INPUTS&tab=requests
        │
        ▼
GET /me/business/inputs/requests
  (same as GET /inputs-supply/requests/mine for owner inbox — owner path)
        │
        ▼
Server filters OPEN rows where:
  1. inputs child ACTIVE
  2. categoriesOverlap(request.activityCategories, supplier.activityCategories)
  3. coverageMatches(request city/province, supplier coverage)
  4. status = OPEN, not expired
  5. isWaveUnlockedForTrust (only if waves.enabled === true)
  6. RFP quota (only if quota.enforceQuota === true)
        │
        ▼
Sorted: Pin > Quick > wave tier > recency (when promo columns set)
```

**DIRECT requests:** Always visible to `targetBusinessId` — no wave, no quota consume.

**Empty inbox diagnostics:**
- Request still `PENDING_ADMIN`
- Category mismatch (buyer FERTILIZER vs supplier only MACHINERY)
- Coverage mismatch
- Waves enabled and trust level 1 before `waveBaseOpensAt`
- Wrong `kind` tab (viewing PRODUCT inbox)

---

### 6.8 Supplier bids

```text
Supplier opens request detail (stack=INPUTS in query)
        │
        ▼
POST /inputs-supply/requests/:id/bids  (multipart bid media)
  • price, unit, availableQty, deliveryDays, message
  • listingId (optional — link catalog SKU)
  • depositAmount (stored; escrow ignored until Phase 2b)
        │
        ▼
Bid status PENDING → buyer notified (INPUTS_SUPPLY_BID)
```

**Bid caps:** Enforced only when `bidLimits.enforceBidCaps` and product stack today; inputs inherits service but product gate on paid features.

**Update / withdraw:**
- `PATCH /inputs-supply/bids/:id`
- `POST /inputs-supply/bids/:id/withdraw`

---

### 6.9 Buyer accepts → contract → chat

**Phase 0 (current — INPUTS always contact-only):**

```text
Buyer compares bids on request detail
        │
        ▼
POST /inputs-supply/requests/:id/accept-bid  { bidId }
        │
        ▼
resolveContractMode → CONTACT_ONLY  (INPUTS forced)
        │
        ▼
Create inputs_supply_orders row (status ACCEPTED/ACTIVE)
Open conversation (context INPUTS_SUPPLY)
Notify supplier (INPUTS_SUPPLY_ORDER)
        │
        ▼
UI: «قرارداد ثبت شد. برای هماهنگی با تأمین‌کننده وارد گفتگو شوید.»
Redirect: /profile/orders/{id}?stack=INPUTS&role=buyer|supplier
```

**Phase 2b (future — when INPUTS added to `SUPPLY_ESCROW_KINDS`):**

```text
Same as product:
  trust ≥ 2 + deposit > 0 + collateral OK + escrowEnabled
    → PENDING_PAYMENT → pay-initial → ACTIVE (held funds) → …
  else → CONTACT_ONLY
```

**Multi-accept:** Multiple bids may be accepted until request quantity filled (schema supports multiple orders per request).

---

### 6.10 Price inquiry (no contract path)

```text
Buyer on catalog → «استعلام قیمت»
        │
        ▼
POST /inputs-supply/price-inquiries  { listingId, quantity, message, cityId? }
        │
        ▼
Supplier sees tab «استعلام‌ها» in manage page
        │
        ▼
Chat / quote only — NO accept-bid, NO order
Buyer may delete inquiry; supplier responds via messaging (future) or offline
```

---

### 6.11 Contracts list & lifecycle

```text
/profile/business/{id}?kind=INPUTS&tab=contracts   (supplier role)
/profile/orders?stack=INPUTS                      (buyer/supplier)
        │
        ▼
GET /inputs-supply/orders/mine?role=buyer|supplier
        │
        ▼
PATCH /inputs-supply/orders/:id  { status: COMPLETED | CANCELLED, cancelReason? }
  • Allowed for CONTACT_ONLY active contracts
  • ESCROW paid contracts → blocked (support path) — same as product
        │
        ▼
POST /inputs-supply/orders/:id/start-conversation  (if thread missing)
```

---

## 7. Forms & field differences (INPUTS vs PRODUCT)

### 7.1 Application wizard (shared steps, different enums)

| Step | Shared | INPUTS-only |
|------|--------|-------------|
| intro | name, bio, map, address | Copy: «تأمین‌کننده نهاده و تجهیزات» |
| activity | cooperationTypes, paymentTerms, coverage | **Roles:** MANUFACTURER, IMPORTER, DISTRIBUTOR, WHOLESALER, RETAILER, AGENT, OTHER (+ COOPERATIVE on client — see §16) |
| activity | | **Categories:** fixed 8 enums (FERTILIZER…SPARE_PARTS) — not product category tree |
| activity | | Product uses `PRODUCT_ACTIVITY_CATEGORIES` (FRUIT, GRAINS, …) + optional `specialtyProduct` |
| contacts | phone, socials | Same |
| media | logo, gallery, video | Same |
| review | terms | Same |

**Deal terms (both kinds):** `cooperationTypes` + `paymentTerms` required (replaces legacy `transactionTypes`).

### 7.2 Specialty verification (level 2)

| | PRODUCT | INPUTS |
|---|---------|--------|
| Role-specific steps | FARMER, COLD_STORAGE, EXPORTER, … (15+ roles) | MANUFACTURER, IMPORTER, … share `INPUTS_ROLE_FIELDS` |
| Document suggestions | Export license, cold storage license, … | Business license, commerce card, operating permit |
| Identity step | nationalId, fatherName | Same |

### 7.3 Catalog listing form

| | PRODUCT | INPUTS |
|---|---------|--------|
| Default unit | TON | KG |
| Category | `categoryId` (tree) optional | `activityCategory` **required** |
| Agriculture attrs | variety, grade, moisture, seasonality, packaging | brand, originType, itemCondition, packSize, specs JSON |
| Public label | «محصول» | «نهاده» |

### 7.4 Buyer supply request form

| | PRODUCT | INPUTS |
|---|---------|--------|
| Hub | `/suppliers/request` | `/inputs/request` |
| Category field | Optional `productType` (free text / variety) | **Required** `activityCategory` |
| Extra fields | variety emphasis | brand, packSize |
| Default unit | TON | KG |
| Quantity units | KG, TON, BOX, BASKET, CARTON | + UNIT |
| Copy | «درخواست تأمین» | «درخواست نهاده» |

### 7.5 Bid form

Same schema both kinds. **Deposit field** visible in UI when escrow ships; ignored server-side for INPUTS until Phase 2b.

---

## 8. Trust, matching & monetization

### 8.1 Matching rules (INPUTS)

Identical to product (`supply-matching.utils.ts`):

1. Kind stack match (implicit via API)
2. `categoriesOverlap` — request `activityCategories` vs supplier `activity_categories`
3. `coverageMatches` — city province in coverage set or nationwide/export
4. OPEN + not expired
5. Waves (optional)
6. Quota (optional)

### 8.2 Trust waves (when `waves.enabled=true`)

| Trust | Unlock after admin approve |
|-------|----------------------------|
| 3 Gold | T0 |
| 2 Green | T0 + greenDelayHours |
| 1 Base | T0 + baseDelayHours |

**Default today:** `waves.enabled=false` → all matched suppliers see OPEN immediately.

### 8.3 Monetization (INPUTS timeline)

| Feature | Phase | INPUTS status |
|---------|-------|---------------|
| Post OPEN RFP | 0 | Free |
| Submit bid | 0 | Free |
| Accept → chat | 0 | Free |
| Quick / Pin promotion | 1b | Product only → **2b for INPUTS** |
| RFP view packs | 1 | Product only → **2b** |
| Bid slot upgrades | 1 | Product only → **2b** |
| Accept fee + بیعانه | 2 | Product only → **2b** |
| Collateral lock | 2 | Product only → **2b** |
| کارشناس / penalties | 3 | Shared |

---

## 9. API surface (`inputs-supply`)

### Public / authenticated (mirror of product)

```text
GET  /inputs-supply/listings/:id

POST /inputs-supply/price-inquiries
GET  /inputs-supply/price-inquiries/unread-count
DELETE /inputs-supply/price-inquiries/:id

POST /inputs-supply/requests
GET  /inputs-supply/requests/mine
GET  /inputs-supply/requests/:id
POST /inputs-supply/requests/:id/cancel
POST /inputs-supply/requests/:id/bids
POST /inputs-supply/requests/:id/accept-bid
PATCH /inputs-supply/bids/:id
POST /inputs-supply/bids/:id/withdraw

GET  /inputs-supply/orders/mine
PATCH /inputs-supply/orders/:id
POST /inputs-supply/orders/:id/start-conversation
```

### Owner paths (under `/me/business`)

```text
GET/POST/PATCH/DELETE /me/business/inputs/listings
GET                   /me/business/inputs/requests   (inbox)
PATCH                 /me/business/inputs            (child profile)
```

### Business hub

```text
GET  /businesses/me
PATCH /businesses/me
GET  /businesses/inputs              (public directory)
GET  /businesses/inputs/:slug
```

### Admin

```text
GET  /admin/inputs-supply/requests
POST /admin/inputs-supply/requests/:id/review
```

### Not mounted for INPUTS yet (Phase 2b)

```text
GET  /inputs-supply/promotion/fees
POST /inputs-supply/requests/:id/promote
POST /inputs-supply/requests/:id/bid-slots
GET  /inputs-supply/rfp-credits
POST /inputs-supply/rfp-credits/packs
GET  /inputs-supply/orders/:id/payment-quote
POST /inputs-supply/orders/:id/pay-initial
POST /inputs-supply/orders/:id/pay-final
POST /inputs-supply/orders/:id/mark-delivered
POST /me/business/inputs/collateral/lock
```

---

## 10. Client routes & screens

| Screen | Route | Notes |
|--------|-------|-------|
| Inputs directory | `/inputs` | `SuppliersFeedView kind=INPUTS` |
| Public profile | `/inputs/{slug}` | `business-detail.view.tsx` |
| Apply | `/suppliers/apply?kind=INPUTS` | Shared wizard |
| Manage hub | `/profile/business/{id}?kind=INPUTS&tab=…` | tabs: requests, inquiries, contracts, catalog |
| Edit business | `/profile/business/{id}/edit?kind=INPUTS` | Parent + child edit |
| Buyer request | `/inputs/request` | OPEN RFP |
| Direct request | `/inputs/{slug}/request` | DIRECT |
| Request detail | `/profile/requests/{id}?stack=INPUTS` | bids, accept |
| Contract detail | `/profile/orders/{id}?stack=INPUTS&role=…` | no pay UI until 2b |
| My outgoing requests | `/profile/requests` | merged PRODUCT + INPUTS lists |
| Promote (buyer) | hidden for INPUTS | product only today |

**API hook stack param:** `use-marketplace.api.ts` → `stackPath("INPUTS")` = `/inputs-supply`

---

## 11. Database (INPUTS tables)

| Table | Purpose |
|-------|---------|
| `business_applications` | `kind=INPUTS`, `kind_payload` JSON |
| `business_profiles` | Parent; `trust_level`, collateral fields shared |
| `inputs_business_profiles` | Child: roles, categories, coverage, cooperation_types, payment_terms |
| `inputs_supplier_listings` | Catalog |
| `inputs_supply_requests` | RFP / derived from inquiries |
| `inputs_supply_bids` | Supplier offers |
| `inputs_supply_orders` | Contracts |
| `supplier_trust_verifications` | Shared verification queue |
| `supplier_rfp_credits` | Per-user credits (product spends first; inputs mirror later) |

**Migrations of note:** `0051_inputs_supplier_deal_terms`, `0058_supply_marketplace_foundation`, `0060_supply_bid_multi_per_business`, `0061_supplier_cooperation_types`

---

## 12. Notifications & conversations

| Event | Notification type | Conversation context |
|-------|-------------------|----------------------|
| OPEN request approved (matched) | `INPUTS_SUPPLY_REQUEST` | — |
| New bid | `INPUTS_SUPPLY_BID` | — |
| Bid accepted | `INPUTS_SUPPLY_ORDER` | `INPUTS_SUPPLY` thread opened |
| DIRECT request created | `INPUTS_SUPPLY_REQUEST` | — |

Deep links append `?stack=INPUTS` where applicable (`supply.utils.ts`).

---

## 13. Admin & ops

### Application review checklist (INPUTS)

- [ ] Roles match real activity (manufacturer vs retailer)
- [ ] Activity categories align with catalog intent
- [ ] Coverage realistic for claimed brands
- [ ] Media shows warehouse / products / license (not stock photos)
- [ ] Phone reaches decision-maker

### OPEN RFP review checklist

- [ ] Title/category consistent (e.g. SEED not MACHINERY)
- [ ] Quantity + unit sensible
- [ ] No prohibited goods
- [ ] Reference image appropriate

### Support playbooks (Phase 0)

- **Supplier can't see request:** §6.7 diagnostics
- **Accept succeeded but no chat:** `start-conversation` endpoint
- **Wrong stack order:** verify `stack=INPUTS` on order detail URL

---

## 14. Feature flags & rollout order

1. **Now:** Phase 0 INPUTS — full funnel without money (ensure migrations through `0061` on production)
2. **Product staging:** escrow + promotion E2E on `/product-supply`
3. **Phase 2b:** flip INPUTS money gates:
   - `SUPPLY_ESCROW_KINDS.push("INPUTS")`
   - `SUPPLY_PHASE1_MONEY_KINDS.push("INPUTS")`
   - Mount gated routes in `createSupplyKindRoutes` (remove `if (kind === "PRODUCT")` guard or duplicate for INPUTS)
   - Add `lockInputsCollateral` route
   - Enable client promote / RFP pack / pay UI for `stack=INPUTS`
4. **Phase 3:** shared inspection/dispute

---

## 15. Implementation checklist

### Phase 0 — INPUTS parity (contact-only marketplace)

- [x] `inputs_business_profiles` + application kind INPUTS
- [x] Apply wizard with INPUTS enums (client + server schemas)
- [x] `/inputs` public feed + `/inputs/{slug}`
- [x] Catalog CRUD `/me/business/inputs/listings`
- [x] `/inputs-supply` requests, bids, accept, orders, inquiries
- [x] Manage page tabs with `?kind=INPUTS`
- [x] Matching + inbox filters (shared service)
- [x] Conversations `INPUTS_SUPPLY`
- [x] Buyer request form with INPUTS copy + required category
- [x] Reference image on create request (multipart)
- [x] Deadline shift on admin approve
- [ ] Production migrate through `0061` + API restart
- [ ] Client: business edit multipart (logo/gallery) — shared with PRODUCT
- [ ] E2E smoke: apply → approve → listing → OPEN request → bid → accept → chat

### Phase 1 — Matching polish (both kinds, no new INPUTS money)

- [x] Waves + sort helpers (off by default)
- [ ] Ops metrics for INPUTS inbox (time-to-first-bid)
- [ ] Optional: INPUTS-specific empty states on `/inputs/request`

### Phase 2b — INPUTS money (mirror product)

- [ ] `SUPPLY_ESCROW_KINDS` includes INPUTS
- [ ] `SUPPLY_PHASE1_MONEY_KINDS` includes INPUTS
- [ ] Payment routes on `/inputs-supply`
- [ ] `POST /me/business/inputs/collateral/lock`
- [ ] Client: promote, RFP credits, contract pay for `stack=INPUTS`
- [ ] Staging SEP E2E inputs path
- [ ] Legal copy for نهاده escrow (licensed products disclaimer)

### Phase 3 — Shared enforcement

- [ ] Inspection queue supports INPUTS contracts
- [ ] Category-aware کارشناس checklists (e.g. seed certification)

### Data / enum hygiene

- [ ] Align `COOPERATIVE` role client vs server enum (§16)
- [ ] Document required licenses per `activityCategory` (future product registry)

---

## 16. Known gaps & sync items

| Item | Severity | Notes |
|------|----------|-------|
| Client `INPUTS_SUPPLIER_ROLES` includes `COOPERATIVE`; server `INPUTS_SUPPLIER_ROLES` does not | **High** | Apply submit may fail if user picks تعاونی — add `COOPERATIVE` to server enum or remove from client |
| Money UI hidden for INPUTS | Expected | Until Phase 2b |
| Trust shared across PRODUCT + INPUTS children | Medium | Product decision: split trust per kind later? |
| `categoryId` on inputs listings optional | Low | Activity category is primary facet |
| Licensed inputs (pesticide, seed class) | Future | No license matrix yet — plan registry before escrow |
| Featured / collateral UI on manage page | Low | Product collateral chip only today |

---

## 17. Appendix — glossary & enums

### Glossary

| Term | INPUTS meaning |
|------|----------------|
| نهاده | Inputs — fertilizer, seed, crop protection, etc. |
| Stack | `INPUTS` API/table family |
| قرارداد | Supply order / contract record |
| OPEN | Broadcast RFP after admin approval |
| DIRECT | Request to one supplier |
| استعلام | Price inquiry — quote only |

### `INPUTS_SUPPLIER_ROLES` (server)

`MANUFACTURER`, `IMPORTER`, `DISTRIBUTOR`, `WHOLESALER`, `RETAILER`, `AGENT`, `OTHER`

### `INPUTS_ACTIVITY_CATEGORIES`

| Code | Persian (UI) |
|------|----------------|
| FERTILIZER | کود |
| SEED | بذر |
| CROP_PROTECTION | سم و گیاه‌پزشکی |
| IRRIGATION | آبیاری |
| GREENHOUSE | گلخانه |
| MACHINERY | ماشین‌آلات |
| TOOLS | ابزار |
| SPARE_PARTS | قطعات یدکی |

### `INPUTS_ORIGIN_TYPES`

`DOMESTIC`, `IMPORT`

### `INPUTS_ITEM_CONDITIONS`

`NEW`, `USED`

### Shared deal enums (both kinds)

- `PRODUCT_SUPPLIER_COOPERATION_TYPES` / `PRODUCT_SUPPLIER_PAYMENT_TERMS` (used in inputs child too)
- `SUPPLY_ORDER_STATUSES`, `SUPPLY_CONTRACT_MODES`

---

## One-line status

> **INPUTS suppliers already share the full Phase 0 marketplace stack (apply → catalog → RFP → bid → contract → chat) mirrored from PRODUCT; paid promotion and escrow remain product-only until Phase 2b gates are opened.**
