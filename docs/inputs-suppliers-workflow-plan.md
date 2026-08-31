# Inputs Suppliers — Complete Workflow Plan

> **Status:** Design / planning document (expanded)  
> **Scope:** End-to-end lifecycle for **INPUTS** (نهاده — مصرفی) suppliers — onboarding, trust, catalog, marketplace requests, bids, orders (سفارش), monetization, ops, and QA  
> **Excludes:** Machinery, tools, and spare parts → see **`docs/equipment-suppliers-workflow-plan.md`** (third `EQUIPMENT` stack)  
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
18. [State machines](#18-state-machines)
19. [Authorization & permissions](#19-authorization--permissions)
20. [Screen-by-screen UX specification](#20-screen-by-screen-ux-specification)
21. [Application form — complete field reference](#21-application-form--complete-field-reference)
22. [API payloads & response shapes](#22-api-payloads--response-shapes)
23. [Public directory & profile behavior](#23-public-directory--profile-behavior)
24. [Media, gallery & video pipeline](#24-media-gallery--video-pipeline)
25. [Matching algorithm — worked examples](#25-matching-algorithm--worked-examples)
26. [Category playbooks (INPUTS)](#26-category-playbooks-inputs)
27. [Sequence diagrams](#27-sequence-diagrams)
28. [Error catalog & user-facing copy](#28-error-catalog--user-facing-copy)
29. [Platform settings reference](#29-platform-settings-reference)
30. [QA & E2E test scenarios](#30-qa--e2e-test-scenarios)
31. [Metrics & success criteria](#31-metrics--success-criteria)
32. [Phase 2b — INPUTS escrow deep dive](#32-phase-2b--inputs-escrow-deep-dive)
33. [Dispute matrix (INPUTS)](#33-dispute-matrix-inputs)
34. [Regulatory & license roadmap](#34-regulatory--license-roadmap)

---

## 1. Vision

Give **inputs suppliers** (کود، بذر، سم، آبیاری، گلخانه — **مصرفی**) the **same trustworthy marketplace** as agricultural product suppliers:

> **تجهیزات** (ماشین‌آلات، ابزار، قطعات، اجاره و خدمات) are covered in a **separate EQUIPMENT stack** — see `docs/equipment-suppliers-workflow-plan.md`.

- Discoverable public profile + catalog
- Receive **matched OPEN RFPs** and **DIRECT** requests
- Bid with price, quantity, delivery, optional media
- Accept → **قرارداد** + in-app chat (Phase 0: contact-only)
- Later: escrow (بیعانه), collateral, کارشناس — same model as product, gated to Phase 2b

**Principle:** One parent `business_profiles` row per user hub; **INPUTS** is a **child stack** alongside **PRODUCT**, not a separate app. A user may hold both stacks under one business parent.

**Non-goals (Phase 0):**
- Selling trust badges for cash without verification
- Charging to post OPEN نهاده requests
- Charging suppliers to submit bids
- Automated pesticide/seed license verification (planned registry — §34)
- International multi-currency escrow

---

## 2. How this relates to product suppliers

| Topic | PRODUCT | INPUTS | EQUIPMENT |
|-------|---------|--------|-----------|
| Business kind | `PRODUCT` | `INPUTS` | `EQUIPMENT` (planned) |
| Child profile table | `product_business_profiles` | `inputs_business_profiles` | `equipment_business_profiles` |
| Supply API prefix | `/product-supply` | `/inputs-supply` | `/equipment-supply` |
| Public directory | `/suppliers`, `/suppliers/{slug}` | `/inputs`, `/inputs/{slug}` | `/equipment`, `/equipment/{slug}` |
| Apply URL | `/suppliers/apply?kind=PRODUCT` | `/suppliers/apply?kind=INPUTS` | `/suppliers/apply?kind=EQUIPMENT` |
| Manage URL | `/profile/business/{id}?kind=PRODUCT&tab=…` | `/profile/business/{id}?kind=INPUTS&tab=…` | `…?kind=EQUIPMENT&tab=…` |
| Matching / inbox / bids | ✅ | ✅ `createSupplyKindRoutes("INPUTS")` | Planned |
| Phase 1 money | ✅ `/product-supply` | ❌ `SUPPLY_PHASE1_MONEY_KINDS` | ❌ |
| Phase 2 escrow | ✅ `SUPPLY_ESCROW_KINDS = ["PRODUCT"]` | ❌ Phase 2b | ❌ Phase 2c |
| Collateral lock | `POST /me/business/product/collateral/lock` | Planned: `…/inputs/collateral/lock` | Planned: `…/equipment/collateral/lock` |
| Default listing unit | TON | KG | UNIT |
| Activity taxonomy | 6 produce categories + category tree | **5 consumable enums** (target) | 10+ equipment enums |
| Buyer request category | Optional free-text `productType` | **Required** `activityCategory` enum | **Required** + `fulfillmentMode` |

**Shared services:** `supply-request.service.ts`, `supply-matching.utils.ts`, `supply-contract.service.ts`, `supply-promotion.service.ts`, wallet, `platform_settings.supply_marketplace`.

**Reference docs:**
- `docs/supply-marketplace-contract-plan.md`
- `docs/supply-marketplace-progress.md`
- `docs/equipment-suppliers-workflow-plan.md` — machinery, tools, spare parts, service/rental

---

## 3. Actors & entry points

| Actor | Role | INPUTS-specific entry |
|-------|------|------------------------|
| Visitor | Discovers inputs suppliers | `/inputs` feed |
| Buyer (any user) | Posts نهاده request | `/inputs/request` or listing/profile CTA |
| Inputs supplier owner | Manages business | `/profile/business` → `?kind=INPUTS` |
| Applicant | Applies before approval | `/suppliers/apply?kind=INPUTS` |
| Admin | Reviews applications & OPEN RFPs | Admin applications + `/admin/inputs-supply/requests` |
| کارشناس (Phase 3) | Inspects delivery | Admin inspection queue (shared) |
| Platform | Matching, waves, flags | `supply_marketplace` settings |

### Entry funnel map

```text
Marketing / SEO
    ├── /inputs ........................ directory browse
    ├── /inputs/{slug} ................ supplier profile + catalog
    └── /inputs/request ............... buyer OPEN RFP

Onboarding
    ├── /profile → کسب‌وکارهای من → apply INPUTS
    └── /suppliers/apply?kind=INPUTS

Supplier operations
    └── /profile/business/{id}?kind=INPUTS&tab={requests|inquiries|contracts|catalog}

Buyer operations
    ├── /profile/requests ............ outgoing (merged stacks)
    └── /profile/orders?stack=INPUTS ... contracts
```

---

## 4. Stack overview (mirrored architecture)

```text
users
  └── business_profiles (parent — shared name, location, media, trustLevel)
        ├── product_business_profiles   (kind=PRODUCT child)
        ├── inputs_business_profiles    (kind=INPUTS child — consumables)
        └── equipment_business_profiles (kind=EQUIPMENT child — planned)

inputs_business_profiles
  └── inputs_supplier_listings (+ inputs_supplier_listing_media)

inputs_supply_requests
  ├── inputs_supply_bids (+ inputs_supply_bid_media)
  │     └── inputs_supply_orders (contracts — uk_iso_bid per bid)
  └── conversation context: INPUTS_SUPPLY

Shared globally:
  business_applications, supplier_trust_verifications,
  wallets, wallet_holds, supplier_rfp_credit_accounts,
  platform_settings (supply_marketplace)
```

**Hard rules:**
1. Never mix PRODUCT and INPUTS in one request/bid/order row.
2. `businessId` on supply rows always references **parent** `business_profiles.id`.
3. Child `inputs_business_profiles.status` must be `ACTIVE` for bidding.
4. Parent `business_profiles.status` must be `ACTIVE` for public listing.
5. One **active owner** per parent (`uk_business_profiles_active_owner`) — re-apply extends same hub.

---

## 5. Phase model

| Phase | INPUTS behavior | Product parity |
|-------|-----------------|----------------|
| **0 — Live now** | Apply → approve → catalog → RFP → bid → accept → chat | Same |
| **1 — Matching** | Coverage + category + waves (optional) + inbox sort | Paid APIs product-only |
| **2a — Escrow** | Skipped — always contact-only | Product only |
| **2b — Inputs money** | Mirror escrow + promotion + RFP packs | After product E2E |
| **3 — کارشناس** | Category-aware inspection checklists | Shared |

**Default flags:** `escrowEnabled=false`, `requestPromotion.enabled=false`, `bidLimits.enforceBidCaps=false`, `quota.enforceQuota=false`, `waves.enabled=false`.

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
Multi-step wizard (5 steps — see §21)
        │
        ▼
POST /api/v1/businesses/applications  (multipart/form-data)
  • kind = INPUTS
  • kindPayload = JSON string in FormData (coerced server-side)
  • logo, gallery[], videoPublicId
        │
        ▼
POST /api/v1/businesses/applications/:id/submit  { termsAccepted: true }
  • status → PENDING
        │
        ▼
User: pending screen; edit if CHANGES_REQUESTED
```

**Application statuses:**

| Status | User can | UI |
|--------|----------|-----|
| `DRAFT` | Save, continue wizard | Resume apply |
| `PENDING` | View only | «در انتظار بررسی» |
| `CHANGES_REQUESTED` | Edit + resubmit | Admin reason shown |
| `REJECTED` | New application later | Reason + re-apply CTA |
| `APPROVED` | Manage business | Redirect to hub |

**Pre-checks before apply:**
- User authenticated (OTP verified phone)
- No conflicting pending INPUTS application (same user + kind)
- If INPUTS child already ACTIVE → redirect to manage, not apply

**Multipart fields** (`business-application-upload.ts`):
- `logo` — single image
- `gallery` — up to 12 images
- `kindPayload` — JSON (must be object after `coerceKindPayloadRaw`)
- `videoPublicId` — UUID from Arvan init upload

**Server validation:** `InputsKindPayloadSchema` (`business-kind.registry.ts`)  
**Client validation:** `createSupplierApplySchema("INPUTS")`

---

### 6.2 Admin review → business creation

```text
Admin → business applications queue (filter kind=INPUTS, status=PENDING)
        │
        ├─ APPROVE
        │     ├─ Upsert business_profiles (parent) if first approval for user
        │     ├─ Upsert inputs_business_profiles (child ACTIVE)
        │     ├─ Copy application → parent + child columns
        │     ├─ Link application.businessId
        │     ├─ trustLevel = 1, escrowEligible = false
        │     ├─ Generate slug (unique)
        │     └─ Notify user (push/in-app)
        │
        ├─ REJECT ──► rejectReason; status REJECTED
        │
        └─ REQUEST_CHANGES ──► correction notes; status CHANGES_REQUESTED
```

**Field mapping (application → runtime):**

| Application field | Parent `business_profiles` | Child `inputs_business_profiles` |
|-------------------|---------------------------|----------------------------------|
| displayName | name | name (trade name copy) |
| description | description | description |
| contactPhone, socials | contact_* columns | — |
| cityId, map, address | location columns | — |
| logo, gallery, video | media columns | — |
| kindPayload.roles | — | roles |
| kindPayload.activityCategories | — | activity_categories |
| kindPayload.cooperationTypes | — | cooperation_types |
| kindPayload.paymentTerms | — | payment_terms |
| kindPayload.coverage* | — | coverage_* |
| kindPayload.capacity* | — | capacity_* |
| kindPayload.interestTags | — | interest_tags |

**Post-approve visibility:** Parent `ACTIVE` + child `ACTIVE` → appears on `GET /businesses/inputs` feed.

---

### 6.3 Post-approval profile & edit

```text
/profile/business
        │
        ├─ Only INPUTS active → auto ?kind=INPUTS
        ├─ Only PRODUCT active → auto ?kind=PRODUCT
        └─ Both → user picks stack (no default tab)
        │
        ▼
/profile/business/{id}?kind=INPUTS&tab=…
        │
        ├─ View public: /inputs/{slug}
        ├─ Edit: /profile/business/{id}/edit?kind=INPUTS
        │     PATCH /businesses/me (multipart: logo, gallery, video)
        │     PATCH /businesses/me/inputs (JSON: trade fields)
        └─ Manage tabs (see §20)
```

**Manage page header shows:**
- Trust badge + completion panel (`SupplierProfileCompletionPanel`)
- Quick actions: public profile, edit, featured request (if eligible)
- Collateral chip — **product only today**; hide for INPUTS until 2b

**Profile completion checklist (INPUTS):**
- [ ] Logo uploaded
- [ ] ≥3 gallery images
- [ ] ≥1 catalog listing
- [ ] Coverage provinces set
- [ ] Specialty verification submitted (optional, for green badge)

---

### 6.4 Trust ladder (specialty → green → gold)

| Level | Code | Badge | How earned | Unlocks |
|-------|------|-------|------------|---------|
| 1 | BASE | — | On approve | Inbox, bid, contact contracts |
| 2 | VERIFIED | سبز | Specialty verification APPROVED | Escrow eligibility (2b); wave tier 2 |
| 3 | FEATURED | طلایی | Featured request APPROVED | Wave tier 1; higher RFP quota |

```text
GET /businesses/me/{id}/trust
  → trustLevel, specialtyForm blueprint, pending verification status

POST /businesses/me/{id}/specialty-verification  (multipart)
  → supplier_trust_verifications row (kind=SPECIALTY, targetLevel=2)

Admin approve → business_profiles.trustLevel = 2

POST /businesses/me/{id}/featured-request
  → kind=FEATURED, targetLevel=3 (admin curated)
```

**INPUTS specialty `byRole` fields** (`INPUTS_ROLE_FIELDS`):
- `productTypes` (tags) — کود، بذر، سم…
- `brands` (tags)
- `activityYears` (number)
- `supplyCoverage` (text)
- `approxCapacity` (text)

**Shared specialty fields:** `about`, `mainProducts`, `facilityNotes`, `yearsOfExperience`

**Identity (required for L2):** `nationalId` (10 digits), `fatherName`

**Documents (optional):** BUSINESS_LICENSE, TRADE_LICENSE, OPERATING_PERMIT, OTHER

**Trust scope note:** `trustLevel` lives on **parent**. One verification upgrades both PRODUCT and INPUTS inboxes if user has both children. **Open product decision:** split per-kind trust later if needed.

---

### 6.5 Catalog (listings)

```text
Manage → tab «کاتالوگ»
        │
        ├─ List: GET /me/business/inputs/listings
        ├─ Create: POST (multipart — listing images)
        ├─ Edit: PATCH /me/business/inputs/listings/:id
        └─ Delete: soft delete (status INACTIVE / deletedAt)
        │
        ▼
Public card on /inputs/{slug}
Detail: GET /inputs-supply/listings/:id
CTAs: «استعلام قیمت» | «درخواست مستقیم»
```

**Listing lifecycle:**

| status | Public visible | In catalog tab |
|--------|----------------|----------------|
| ACTIVE | Yes | Yes |
| INACTIVE | No | Yes (greyed) |

**Create flow (supplier):**
1. Pick `activityCategory` → dynamic spec fields from `INPUTS_LISTING_SPEC_KEYS`
2. Title, description, brand, packSize, origin, condition
3. Optional price hint (`basePrice`) — **not binding**; deals via bid/chat
4. Upload 1–8 images
5. Publish → `publishedAt` set

**Listing ↔ request linkage:**
- DIRECT request may include `listingId` → pre-fills title/category on buyer form
- Bid may include `listingId` → shows which SKU supplier quoted from

---

### 6.6 Buyer creates supply request

**Three request kinds:**

| Kind | API `requestKind` | Contract path | Admin approve |
|------|-------------------|---------------|---------------|
| OPEN RFP | `RFP` | Yes | Yes |
| DIRECT RFP | `RFP` | Yes | No |
| Price inquiry | `PRICE_INQUIRY` | **No** | N/A |

```text
OPEN:
  /inputs/request → POST /inputs-supply/requests
  visibility=OPEN → status PENDING_ADMIN, approvalStatus=PENDING

DIRECT:
  /inputs/{slug}/request → visibility=DIRECT, targetBusinessId, listingId?
  → status OPEN immediately → notify target supplier

PRICE_INQUIRY:
  Catalog CTA → POST /inputs-supply/price-inquiries
  → separate lightweight row; supplier tab «استعلام‌ها»
```

**OPEN RFP — server mapping (INPUTS):**

| Form field | DB column | Notes |
|------------|-----------|-------|
| title | title | ≥3 chars |
| activityCategory | productType + activityCategories[0] | Enum string |
| brand, packSize | description append | Not separate columns |
| quantity, unit | quantity, unit | Default KG |
| description | description | ≥10 chars client-side |
| activeDays | deadlineAt / expiresAt | Computed; shifted on approve |
| cityId | cityId, provinceId | From city lookup |
| referenceImage | referenceImagePath | Multipart `referenceImage` |
| — | requestKind | `RFP` |
| — | visibility | `OPEN` |

**Admin approve OPEN:**

```text
PENDING_ADMIN + approval PENDING
        │
        ▼ admin APPROVE
OPEN + approval APPROVED
  • shiftRequestDeadlineFromApproval(activeDays)
  • computeWaveOpensAt (if waves.enabled)
  • notifyMatchedSuppliers (INPUTS only, category+coverage)
  • set requester notification
```

**Buyer cancel:** `POST /inputs-supply/requests/:id/cancel` — only if no accepted bids / policy allows.

---

### 6.7 Supplier inbox & matching

```text
GET /me/business/inputs/requests?status=OPEN&page=0
        │
        ▼
supply-request.service listInbox("INPUTS")
  filter: matchesSupplierProfile(supplier, request)
  sort: compareInboxPriority (pin > quick > wave > createdAt)
  enrich: cityName, provinceName, promotion badges
  quota: { remaining, used } if enforceQuota
        │
        ▼
Supplier taps card → /profile/requests/{id}?stack=INPUTS&fromTab=requests
```

**Matching predicate (all must pass for OPEN):**

```typescript
// Pseudocode — supply-matching.utils.ts
matchesSupplier(supplier, request):
  if request.visibility === 'DIRECT':
    return request.targetBusinessId === supplier.businessId
  if request.status !== 'OPEN': return false
  if request.expired: return false
  if !categoriesOverlap(request.activityCategories, supplier.activityCategories): return false
  if !coverageMatches(request.cityId, request.provinceId, supplier): return false
  if !isWaveUnlockedForTrust(request, supplier.trustLevel, now, { enabled: waves.enabled }): return false
  if enforceQuota && !hasCredits(supplier.businessId): return false
  return true
```

**Inbox card badges (when applicable):**
- «فوری» — `promotionTier=QUICK` or `quickUntil > now`
- «ویژه» / pin — `pinUntil > now`
- Kind chip «نهاده» on merged buyer outgoing list only

---

### 6.8 Supplier bids

```text
Request detail (supplier view, stack=INPUTS)
        │
        ▼
POST /inputs-supply/requests/:id/bids  (multipart)
  price* (required, positive)
  unit, availableQty, deliveryDays, message
  listingId? (catalog link)
  depositAmount? (stored; escrow ignored Phase 0)
  bidMedia[] (optional images)
        │
        ▼
Bid PENDING; request.bidCount++; buyer notified INPUTS_SUPPLY_BID
```

**Business rules:**
- Supplier cannot bid on own request (if buyer is same user — blocked)
- One **pending** bid per business per request (update existing vs new — service enforces)
- Cannot bid if request not OPEN or expired
- Cannot bid if `inputs_business_profiles.status !== ACTIVE`
- Bid cap: when `enforceBidCaps` and at `maxBidCount` → 403 with upgrade hint (product promote path today)

**Bid update / withdraw:**
- `PATCH /inputs-supply/bids/:id` — owner only, status must be PENDING
- `POST /inputs-supply/bids/:id/withdraw` → status WITHDRAWN

---

### 6.9 Buyer accepts → contract → chat

**Phase 0 (INPUTS — always contact-only):**

```text
POST /inputs-supply/requests/:id/accept-bid  { bidId }
        │
        ▼
assertRequester(user) && bid.status === PENDING && request OPEN
        │
        ▼
resolveContractMode("INPUTS", …) → CONTACT_ONLY  (forced)
        │
        ▼
INSERT inputs_supply_orders
  contractRef = generated (uk_iso_contract_ref)
  mode = CONTACT_ONLY
  status = ACCEPTED (alias ACTIVE)
  agreedPrice, quantity, unit from bid
  financial columns = 0
        │
        ▼
bid.status = ACCEPTED; other bids may stay PENDING (multi-accept)
request status → ORDERED when filled qty threshold met
        │
        ▼
conversationService.openSupplyThread(INPUTS_SUPPLY, orderId)
notification INPUTS_SUPPLY_ORDER → supplier
        │
        ▼
Response: { orderId, conversationId?, paymentRequired: false }
UI toast + redirect /profile/orders/{id}?stack=INPUTS
```

**UI copy:** «قرارداد ثبت شد. برای هماهنگی با تأمین‌کننده وارد گفتگو شوید.»

**Multi-accept:** Buyer may accept multiple bids until cumulative `availableQty` ≥ request `quantity` → request `ORDERED`.

---

### 6.10 Price inquiry (no contract path)

```text
Buyer on listing → PriceInquirySheet
POST /inputs-supply/price-inquiries
  { listingId, quantity, message?, cityId? }
        │
        ▼
Supplier: tab «استعلام‌ها» — BusinessIncomingInquiriesSection
        │
        ▼
No accept-bid; no order; optional future in-app quote reply
Buyer: DELETE /inputs-supply/price-inquiries/:id
```

**Unread badge:** `GET /inputs-supply/price-inquiries/unread-count` on manage header.

---

### 6.11 Contracts list & lifecycle

```text
Supplier: /profile/business/{id}?kind=INPUTS&tab=contracts
Buyer:    /profile/orders?stack=INPUTS
        │
        ▼
GET /inputs-supply/orders/mine?role=buyer|supplier
        │
        ▼
Detail: /profile/orders/{id}?stack=INPUTS&role=…
  • Chat CTA → conversation
  • Complete / Cancel (Phase 0 soft actions)
        │
        ▼
PATCH /inputs-supply/orders/:id  { status: COMPLETED | CANCELLED, cancelReason? }
```

**Cancel policy (Phase 0):**

| mode | status | Self-serve cancel |
|------|--------|-------------------|
| CONTACT_ONLY | ACCEPTED/ACTIVE | ✅ Both parties via PATCH |
| ESCROW | PENDING_PAYMENT (unpaid) | ✅ Cancel only |
| ESCROW | after payment | ❌ Support only (Phase 3) |

---

## 7. Forms & field differences (INPUTS vs PRODUCT)

### 7.1 Application wizard

| Step | id | INPUTS-specific |
|------|-----|-----------------|
| 1 | intro | Title: «ثبت‌نام تأمین‌کننده نهاده» |
| 2 | activity | INPUTS roles + **5 consumable categories**; `interestTags` = brands/products |
| 3 | contacts | Same |
| 4 | media | Same; video channel `products` (not `general`) |
| 5 | review | Same terms checkbox |

**PRODUCT-only on step 2:** `specialtyProduct` (رقم/محصول شاخص), product category tree slugs

### 7.2–7.5

(See prior sections — catalog, request, bid forms unchanged in structure.)

### 7.6 Cooperation & payment labels (shared)

| cooperationTypes | Label |
|------------------|-------|
| SPOT_SALE | فروش موردی |
| CONTINUOUS_SUPPLY | تأمین مستمر |
| LONG_TERM_COOPERATION | همکاری بلندمدت |
| CUSTOM_SUPPLY | تأمین سفارشی |
| SUPPLY_CONTRACT | قرارداد تأمین |

| paymentTerms | Label |
|--------------|-------|
| FULL_AT_TRADE | پرداخت کامل هنگام معامله |
| ADVANCE_AND_SETTLEMENT | پیش‌پرداخت + تسویه |
| ON_DELIVERY | پرداخت هنگام تحویل |
| DEFERRED | پرداخت مدت‌دار |
| NEGOTIABLE | توافقی |

---

## 8. Trust, matching & monetization

### 8.1–8.3

(See original §8 — matching rules, waves, monetization timeline.)

### 8.4 Inbox sort order (full)

```text
1. PINNED   (pinUntil > now) — soonest expiry first among pinned
2. QUICK    (quickUntil > now)
3. Trust wave eligible (gold sees before green before base) — when waves.enabled
4. createdAt DESC (newest first)
```

DIRECT requests bypass sort competition — injected at top of supplier inbox.

---

## 9. API surface (`inputs-supply`)

### 9.1 Mounted today

(See original §9 list.)

### 9.2 Auth requirements

| Endpoint group | Auth | Role |
|----------------|------|------|
| Public listing GET | Optional | — |
| Public directory GET /businesses/inputs | Optional | — |
| Create request/bid/inquiry | Required | Any user / supplier owner |
| Inbox / my requests | Required | Business owner |
| Accept bid | Required | Request owner |
| Admin review | Required | Admin |

### 9.3 Phase 2b (not mounted)

(See original §9 — promotion, escrow, collateral.)

---

## 10. Client routes & screens

(See original §10 table.)

### 10.1 Query params convention

| Param | Values | Used on |
|-------|--------|---------|
| `kind` | PRODUCT \| INPUTS | business manage, edit, apply |
| `stack` | PRODUCT \| INPUTS | requests, orders, marketplace API |
| `tab` | requests \| inquiries \| contracts \| catalog | manage page |
| `role` | buyer \| supplier | order detail |
| `fromTab` | manage tab back-nav | request detail |

### 10.2 Key client modules

| Module | Path |
|--------|------|
| Apply wizard | `client/src/features/suppliers/apply/supplier-apply-page.view.tsx` |
| Apply constants | `client/src/features/suppliers/apply/supplier-apply.constants.ts` |
| Manage page | `client/src/features/businesses/profile-business-manage-page.view.tsx` |
| Marketplace API | `client/src/features/marketplace/api/use-marketplace.api.ts` |
| Request form copy | `client/src/features/marketplace/components/supply-request-form.shared.ts` |
| Request cards | `client/src/features/marketplace/components/marketplace-request-card.view.tsx` |

---

## 11. Database (INPUTS tables)

### 11.1 Table list

(See original §11.)

### 11.2 Key columns — `inputs_supply_requests`

| Column | Type | Purpose |
|--------|------|---------|
| requesterUserId | FK users | Buyer |
| visibility | OPEN \| DIRECT | |
| requestKind | RFP \| PRICE_INQUIRY | |
| targetBusinessId | FK business | DIRECT only |
| listingId | FK inputs_supplier_listings | Optional anchor |
| productType | varchar | Stores activity category code for INPUTS |
| activityCategories | JSON array | Matching facet |
| referenceImagePath | varchar | Buyer reference photo |
| wave*OpensAt | timestamps | Trust waves |
| promotionTier, pinUntil, quickUntil | promo | Phase 1 columns (unused money on INPUTS) |
| maxBidCount, bidCount | int | Bid caps |
| status | supply request enum | |
| approvalStatus | PENDING \| APPROVED \| REJECTED | |

### 11.3 Key columns — `inputs_supply_orders`

| Column | Notes |
|--------|-------|
| contractRef | Human-readable ref (unique) |
| mode | CONTACT_ONLY (INPUTS today) |
| status | ACCEPTED → COMPLETED \| CANCELLED |
| uk_iso_bid | One contract per bid |

### 11.4 Indexes (performance)

- Inbox: `ix_isr_inbox_promo`, `ix_isr_inbox_waves`, `ix_isr_admin`
- Orders: `ix_iso_business`, `ix_iso_requester`
- Listings: `ix_inputs_listings_activity`

---

## 12. Notifications & conversations

| Event | Type | Deep link |
|-------|------|-----------|
| OPEN approved (matched) | INPUTS_SUPPLY_REQUEST | `/profile/requests/{id}?stack=INPUTS` |
| DIRECT created | INPUTS_SUPPLY_REQUEST | same |
| New bid | INPUTS_SUPPLY_BID | request detail (buyer) |
| Bid accepted | INPUTS_SUPPLY_ORDER | `/profile/orders/{id}?stack=INPUTS` |

**Conversation:**
- Context: `INPUTS_SUPPLY`
- Created on accept (or `start-conversation` fallback)
- Participants: buyer `requesterUserId` + supplier `ownerUserId`

---

## 13. Admin & ops

### 13.1 Application review checklist

- [ ] Roles match activity (manufacturer vs retailer)
- [ ] Categories align with photos/description
- [ ] Coverage realistic
- [ ] License hints in gallery (optional note to request L2 docs)
- [ ] Phone verified / callable
- [ ] Not duplicate of existing approved business

### 13.2 OPEN RFP review

- [ ] Category matches title (SEED vs FERTILIZER)
- [ ] Quantity realistic (not 0.001 ton typo)
- [ ] No banned substances / off-platform contact in description
- [ ] Image appropriate

### 13.3 Support playbooks

| Symptom | Check |
|---------|-------|
| Supplier inbox empty | Request approved? Category overlap? Coverage? waves.enabled? Wrong kind tab? |
| Accept 500 | Migrations 0058–0061? Child profile exists? |
| Image broken on edit | `public/` URL prefix; multipart PATCH deployed? |
| kindPayload string error | `coerceKindPayloadRaw` on server |
| Chat missing | `start-conversation` endpoint; conversation service logs |

### 13.4 Production deploy checklist

1. `bun db:migrate` through latest (`0061+`)
2. Deploy server + client together (RFP image, marketplace UI)
3. Restart API
4. Smoke: `GET /businesses/inputs` 200
5. Smoke: approved INPUTS supplier visible on `/inputs`

---

## 14. Feature flags & rollout order

(See original §14.)

---

## 15. Implementation checklist

(See original §15 — expanded in §30 for QA.)

---

## 16. Known gaps & sync items

| Item | Severity | Action |
|------|----------|--------|
| Client `COOPERATIVE` role not on server enum | **High** | Add to `INPUTS_SUPPLIER_ROLES` in `enums.ts` + migration or remove from client |
| Money UI for INPUTS | Expected | Phase 2b |
| Shared parent trustLevel | Medium | Document; split later if needed |
| Business edit multipart client | **High** | `use-update-business.api.ts` → FormData |
| License matrix | Future | §34 before escrow for CROP_PROTECTION/SEED |
| `specialtyProduct` on INPUTS apply step | Low | Field shown but optional; PRODUCT-focused |

---

## 17. Appendix — glossary & enums

(See original §17.)

---

## 18. State machines

### 18.1 Business application

```text
        create
DRAFT ────────► PENDING ──approve──► APPROVED (terminal)
  │                │
  │                ├──reject──► REJECTED
  │                └──changes──► CHANGES_REQUESTED ──resubmit──► PENDING
  │
  └──submit──► PENDING
```

### 18.2 Business profile (parent)

```text
ACTIVE ◄──approve── (normal)
INACTIVE ──admin──► SUSPENDED (bidding blocked)
```

### 18.3 Inputs child profile

```text
ACTIVE ──admin deactivate──► INACTIVE (hidden from matching)
```

### 18.4 Supply request

```text
OPEN create ──► PENDING_ADMIN ──approve──► OPEN ──qty filled──► ORDERED
                      │                     │
                   reject                 expire / cancel
                      ▼                     ▼
                  CANCELLED            EXPIRED / CANCELLED / CLOSED

DIRECT create ──► OPEN (skip admin)
PRICE_INQUIRY ──► (separate table / flow)
```

### 18.5 Bid

```text
PENDING ──accept──► ACCEPTED
       ──reject──► REJECTED
       ──withdraw──► WITHDRAWN
```

### 18.6 Contract (INPUTS Phase 0)

```text
accept ──► ACCEPTED/ACTIVE ──► COMPLETED
                          └──► CANCELLED
```

### 18.7 Contract (INPUTS Phase 2b — escrow ON)

```text
accept ──► PENDING_PAYMENT ──pay──► ACTIVE ──► AWAITING_DELIVERY
                                              ──► INSPECTION_PENDING
                                              ──► AWAITING_FINAL_PAYMENT
                                              ──► PAYOUT_PENDING ──► COMPLETED
Any dispute ──► DISPUTED / PENALIZED / CANCELLED
```

### 18.8 Trust verification

```text
(none) ──submit specialty──► PENDING ──approve──► trustLevel=2
                             └──reject──► CHANGES_REQUESTED / REJECTED

trustLevel=2 ──featured request──► PENDING ──approve──► trustLevel=3
```

---

## 19. Authorization & permissions

| Action | Who | Server check |
|--------|-----|--------------|
| Create INPUTS application | Authenticated user | userId match |
| Submit application | Applicant owner | application.userId |
| Approve application | Admin | admin middleware |
| PATCH parent business | Owner | `ownerUserId` |
| PATCH inputs child | Owner | same |
| CRUD inputs listings | Owner | businessId match |
| Create OPEN request | Any authenticated user | — |
| Create DIRECT to supplier X | Any user | target exists ACTIVE |
| View supplier inbox | Owner of business | child ACTIVE |
| Create bid on request R | Supplier owner | businessId, not self-deal |
| Accept bid | Requester | `requesterUserId` |
| PATCH order complete/cancel | Buyer or supplier party | order participant |
| Admin review request | Admin | admin routes |

**Not implemented yet:** Coworker/delegate access — only `ownerUserId` may manage INPUTS stack today.

---

## 20. Screen-by-screen UX specification

### 20.1 `/inputs` — directory feed

**Purpose:** Discover INPUTS suppliers.  
**Data:** `GET /businesses/inputs?page&limit&cityId&provinceId&search`  
**Card shows:** logo, name, city, trust badge, category chips from `activity_categories`, snippet  
**CTA:** tap → `/inputs/{slug}`  
**FAB / banner:** «ثبت درخواست نهاده» → `/inputs/request`  
**Empty state:** «هنوز تأمین‌کننده نهاده ثبت نشده» + supplier apply CTA

### 20.2 `/inputs/{slug}` — public profile

**Sections:**
1. Hero — logo, cover, gallery, video player if ready
2. Trust badge + years of experience
3. Activity categories + cooperation/payment chips
4. Coverage map / provinces list
5. Catalog grid — active listings
6. CTAs: تماس | درخواست مستقیم | follow (if enabled)

**Per listing card:** title, activity category label, brand, spec line, price hint or «قیمت توافقی»

### 20.3 `/suppliers/apply?kind=INPUTS`

**States:** wizard | pending | changes requested | rejected | already approved  
**Step indicator:** ۵ مرحله  
**Exit:** back to `/profile`  
**Submit disabled until:** all step validators pass + terms on review step

### 20.4 `/profile/business/{id}?kind=INPUTS`

**Header:** business name, status badge, trust, edit link  
**Tabs:**

| Tab | Content | Empty state |
|-----|---------|-------------|
| درخواست‌ها | `BusinessIncomingRequestsSection` stack=INPUTS | «درخواست بازی برای نمایش نیست» + tips (complete categories/coverage) |
| استعلام‌ها | `BusinessIncomingInquiriesSection` | «استعلامی نیست» |
| قراردادها | `BusinessIncomingOrdersSection` | «قراردادی نیست» |
| کاتالوگ | listing cards + add | «اولین نهاده را ثبت کنید» |

### 20.5 `/inputs/request` — buyer OPEN form

**Fields:** see §21.4  
**Success:** redirect `/profile/requests` with pending badge until admin approves  
**Sign-in gate:** redirect login with `signinBacklink=/inputs/request`

### 20.6 `/profile/requests/{id}?stack=INPUTS`

**Buyer view:** bids list, accept buttons, cancel request, promote CTA hidden  
**Supplier view:** bid form / edit own bid, no accept  
**Meta:** category label, city, deadline countdown, reference image

### 20.7 `/profile/orders/{id}?stack=INPUTS`

**Shows:** contract ref, parties, agreed price × qty, status pill  
**Actions:** open chat, mark complete, cancel (Phase 0)  
**Hidden until 2b:** payment quote, pay deposit, mark delivered

---

## 21. Application form — complete field reference

### 21.1 Step `intro`

| Field | Key | Required | Validation | Server field |
|-------|-----|----------|------------|--------------|
| نام کسب‌وکار | displayName | ✅ | 3–200 chars | displayName / name |
| معرفی | description | — | max 2000 | description |
| استان | provinceId | ✅ | positive int | provinceId |
| شهر | cityId | ✅ | positive int | cityId |
| آدرس | addressLine | — | max 500 | address |
| موقعیت روی نقشه | latitude, longitude | pair | both or neither | latitude, longitude |
| تلفن | contactPhone | ✅ | Iran mobile | contactPhone |

### 21.2 Step `activity`

| Field | Key | Required | INPUTS notes |
|-------|-----|----------|--------------|
| نقش‌ها | supplierRoles | ✅ | max 2; INPUTS role enum |
| دسته‌های فعالیت | activityCategories | ✅ | exactly from 8 enums |
| نوع همکاری | cooperationTypes | ✅ | ≥1 |
| شرایط پرداخت | paymentTerms | ✅ | ≥1 |
| برندها/محصولات | interestTags | — | tags, max 20 |
| پوشش جغرافیایی | coverageProvinceIds | ✅* | *or nationwide or export |
| سراسر کشور | coverageNationwide | — | boolean |
| صادرات | coverageExport | — | boolean |
| سابقه | yearsOfExperience | — | 0–80 |

**kindPayload JSON shape:**

```json
{
  "schemaVersion": 1,
  "roles": ["MANUFACTURER", "DISTRIBUTOR"],
  "activityCategories": ["FERTILIZER", "SEED"],
  "cooperationTypes": ["SPOT_SALE", "CONTINUOUS_SUPPLY"],
  "paymentTerms": ["ON_DELIVERY", "NEGOTIABLE"],
  "transactionTypes": [],
  "coverageProvinceIds": [8, 17],
  "coverageNationwide": false,
  "coverageExport": false,
  "coverageNotes": null,
  "capacityAmount": null,
  "capacityUnit": null,
  "capacityPeriod": null,
  "yearsOfExperience": 12,
  "interestTags": ["پارس", "بوعلی"]
}
```

### 21.3 Step `contacts`

| Field | Key | Required |
|-------|-----|----------|
| اینستاگرام | instagramUrl | — |
| تلگرام | telegramUrl | — |
| واتساپ | whatsappPhone | — |
| وب‌سایت | websiteUrl | — |

### 21.4 Step `media`

| Field | Required | Limits |
|-------|----------|--------|
| logo | recommended | 1 image |
| gallery | recommended | up to 12 |
| video | optional | Arvan `products` channel |

### 21.5 Buyer OPEN request form (INPUTS)

| Field | Required | Default |
|-------|----------|---------|
| activityCategory | ✅ | — |
| title | ✅ | — |
| brand | — | — |
| packSize | — | — |
| quantity | ✅ | — |
| unit | ✅ | KG |
| description | ✅ | min 10 chars |
| activeDays | ✅ | 7 (presets 3/7/15/30 or custom 1–90) |
| referenceImage | — | max 8MB |

---

## 22. API payloads & response shapes

### 22.1 Create application (multipart excerpt)

```http
POST /api/v1/businesses/applications
Content-Type: multipart/form-data

kind=INPUTS
displayName=کود و بذر پارس
contactPhone=09121234567
cityId=123
kindPayload={"schemaVersion":1,"roles":["DISTRIBUTOR"],...}
logo=<file>
gallery=<file>
gallery=<file>
videoPublicId=uuid-if-any
```

### 22.2 Create OPEN request (with image)

```http
POST /api/v1/inputs-supply/requests
Content-Type: multipart/form-data

title=کود اوره 46%
visibility=OPEN
quantity=10
unit=TON
activityCategories=["FERTILIZER"]
productType=FERTILIZER
description=تحویل در محل فارس...
activeDays=15
cityId=456
referenceImage=<file>
```

### 22.3 Create bid

```http
POST /api/v1/inputs-supply/requests/42/bids
Content-Type: multipart/form-data

price=2500000
unit=TON
availableQty=10
deliveryDays=5
message=تحویل رایگان تا 50 کیلومتر
listingId=7
```

### 22.4 Accept bid response (Phase 0)

```json
{
  "success": true,
  "data": {
    "orderId": 99,
    "conversationId": 555,
    "mode": "CONTACT_ONLY",
    "paymentRequired": false
  },
  "message": "قرارداد ثبت شد"
}
```

### 22.5 Inbox row (enriched)

```json
{
  "id": 42,
  "title": "کود اوره 46%",
  "productType": "FERTILIZER",
  "activityCategories": ["FERTILIZER"],
  "cityName": "شیراز",
  "provinceName": "فارس",
  "promotionTier": "NORMAL",
  "status": "OPEN",
  "deadlineAt": "2026-09-10T00:00:00.000Z",
  "businessKind": "INPUTS"
}
```

---

## 23. Public directory & profile behavior

### 23.1 Feed query filters

| Param | Effect |
|-------|--------|
| cityId | Suppliers in city or covering province |
| provinceId | Coverage includes province or nationwide |
| search | name, description, interest_tags (implementation-dependent) |

### 23.2 Visibility rules

Supplier appears on `/inputs` when:
- `business_profiles.status = ACTIVE`
- `inputs_business_profiles.status = ACTIVE`
- Not soft-deleted
- Admin has not suspended

### 23.3 Slug & SEO

- Slug from `displayName` transliteration + uniqueness suffix
- Public URL stable across edits
- `buildBusinessPublicHref(slug, "INPUTS")` → `/inputs/{slug}`

### 23.4 Trust display on public profile

| trustLevel | UI |
|------------|-----|
| 1 | No badge (or «تأمین‌کننده» neutral) |
| 2 | Green verified chip |
| 3 | Gold featured chip |

---

## 24. Media, gallery & video pipeline

### 24.1 Application & profile images

**Upload:** multipart → stored under `public/uploads/...`  
**Serve:** URLs must include `public/` prefix (`toPublicUrl` in business.service)  
**Gallery on edit:** send `keptGalleryPaths` JSON + new `gallery` files; server merges

### 24.2 Listing images

**Upload:** `supplierListingMediaUpload` on create/patch listing  
**Table:** `inputs_supplier_listing_media` ordered by `sortOrder`

### 24.3 Bid images

**Table:** `inputs_supply_bid_media`  
**Use case:** product label photo, certificate snapshot

### 24.4 Video (business profile)

```text
Client: ListingVideoUploader channel="products"
        │
        ▼
POST video init → Arvan channel products (not general — avoids user-upload gate)
        │
        ▼
videoPublicId stored on business_profiles / application
        │
        ▼
GET business → video entity resolved via getForEntity(BUSINESS)
```

**Ready state:** `video.status === ready` before player shown on public profile.

### 24.5 Reference image (buyer request)

**Field:** `referenceImage` on `POST /inputs-supply/requests`  
**Storage:** `referenceImagePath` on `inputs_supply_requests`  
**Display:** request detail hero for suppliers evaluating bid

---

## 25. Matching algorithm — worked examples

### Example A — match ✅

| | Supplier | Request |
|---|----------|---------|
| Categories | FERTILIZER, SEED | FERTILIZER |
| Coverage | provinces [8,17] nationwide=false | city in province 8 |
| Trust | 1 | OPEN, waves disabled |

**Result:** Supplier sees request in inbox.

### Example B — category miss ❌

| | Supplier | Request |
|---|----------|---------|
| Categories | MACHINERY only | SEED |

**Result:** Filtered out.

### Example C — coverage miss ❌

| | Supplier | Request |
|---|----------|---------|
| Coverage | province [1] only | city in province 8 |

**Result:** Filtered out unless supplier adds province 8.

### Example D — empty supplier categories ✅ (free phase)

| | Supplier | Request |
|---|----------|---------|
| Categories | `[]` (legacy/incomplete) | FERTILIZER |

**Result:** Shown (`categoriesOverlap` returns true when supplier list empty).

### Example E — DIRECT ✅

| | |
|---|---|
| targetBusinessId | 42 |
| Supplier businessId | 42 |

**Result:** Always visible regardless of category (still must be OPEN).

### Example F — waves ⏳

| | |
|---|---|
| waves.enabled | true |
| Supplier trust | 1 (base) |
| waveBaseOpensAt | tomorrow |

**Result:** Hidden until tomorrow (unless DIRECT).

---

## 26. Category playbooks (INPUTS)

Operational guidance for forms, catalog, and future کارشناس checklists.

### FERTILIZER (کود)

**Typical units:** TON, KG  
**Specs:** NPK, type (granular, liquid, …)  
**Listing hints:** brand, pack size (50kg bag)  
**Request hints:** analysis target, quantity for season  
**Future license:** fertilizer distribution permit (§34)

### SEED (بذر)

**Specs:** crop, variety, seedClass (certified class)  
**Request hints:** certification required?, treatment  
**Future license:** seed import/sale certificate

### CROP_PROTECTION (سم)

**Specs:** activeIngredient, formulation, PHI  
**Request hints:** pest/disease target, organic/conventional  
**Future license:** **mandatory** before escrow — pesticide license matrix

### IRRIGATION (آبیاری)

**Specs:** systemType (drip, sprinkler), spec  
**Units:** often UNIT or set  
**Condition:** usually NEW

### GREENHOUSE (گلخانه)

**Specs:** structureType, coverType, dimensions  
**High ticket:** escrow valuable in 2b

### MACHINERY / TOOLS / SPARE_PARTS — moved to EQUIPMENT

These categories are **no longer in INPUTS scope**. See `docs/equipment-suppliers-workflow-plan.md` §19 for playbooks.

**Target `INPUTS_ACTIVITY_CATEGORIES` (consumables only):**

| Code | Label (FA) |
|------|------------|
| FERTILIZER | کود |
| SEED | بذر |
| CROP_PROTECTION | سم و کود زیستی |
| IRRIGATION | آبیاری (مصرفی — لوله، قطره‌چکان، …) |
| GREENHOUSE | گلخانه (مصرفی — پوشش، بست، …) |

> **Note:** Code today still includes `MACHINERY`, `TOOLS`, `SPARE_PARTS` in `enums.ts` — remove at EQUIPMENT stack launch (migration §17 in equipment plan).

---

## 27. Sequence diagrams

### 27.1 Happy path — OPEN RFP to chat

```mermaid
sequenceDiagram
  participant B as Buyer
  participant API as inputs-supply API
  participant A as Admin
  participant S as Supplier
  participant C as Chat

  B->>API: POST /requests (OPEN)
  API-->>B: PENDING_ADMIN
  A->>API: POST /admin/.../review APPROVE
  API-->>S: notify INPUTS_SUPPLY_REQUEST
  S->>API: GET inbox (matched)
  S->>API: POST /requests/:id/bids
  API-->>B: notify INPUTS_SUPPLY_BID
  B->>API: POST /requests/:id/accept-bid
  API->>C: open INPUTS_SUPPLY thread
  API-->>S: notify INPUTS_SUPPLY_ORDER
```

### 27.2 DIRECT from catalog

```mermaid
sequenceDiagram
  participant B as Buyer
  participant API as inputs-supply API
  participant S as Supplier

  B->>API: POST /requests (DIRECT, listingId)
  API-->>S: notify immediately (OPEN)
  S->>API: POST bid
  B->>API: accept-bid
```

### 27.3 Apply to live profile

```mermaid
sequenceDiagram
  participant U as User
  participant API as businesses API
  participant A as Admin

  U->>API: POST /applications (INPUTS)
  U->>API: POST /applications/:id/submit
  A->>API: approve application
  API-->>U: business_profiles + inputs child
  U->>API: POST /inputs/listings
```

---

## 28. Error catalog & user-facing copy

| HTTP | Message (FA) | Cause |
|------|--------------|-------|
| 400 | اطلاعات فعالیت نامعتبر است | kindPayload Zod fail |
| 400 | حداقل یک نوع همکاری انتخاب کنید | cooperationTypes empty |
| 400 | برای درخواست مستقیم، کسب‌وکار یا محصول را مشخص کنید | DIRECT without target |
| 403 | دسترسی ندارید | not owner |
| 404 | درخواست یافت نشد | wrong id/stack |
| 409 | پیشنهاد قبلی ثبت شده | duplicate bid |
| 422 | درخواست منقضی شده | expired OPEN |
| 501 | پرداخت امن فعلاً فقط برای تأمین‌کنندگان محصول فعال است | escrow on INPUTS before 2b |

**Client validation messages:** see `create-supplier-application.schema.ts`, `supply-request-form.shared.ts`

---

## 29. Platform settings reference

**Key:** `platform_settings.supply_marketplace`

| Path | Default | INPUTS impact |
|------|---------|---------------|
| escrowEnabled | false | CONTACT_ONLY accept |
| waves.enabled | false | No delay |
| waves.greenDelayHours | 8 | When enabled |
| waves.baseDelayHours | 24 | When enabled |
| quota.enforceQuota | false | Unlimited inbox views |
| quota.freeViewsBase/Green/Gold | 5/15/30 | Per period when enforced |
| bidLimits.enforceBidCaps | false | Unlimited bids |
| requestPromotion.enabled | false | No Quick/Pin |
| fees.acceptFeeToman | configurable | Phase 2b |
| collateral.minVerifiedToman | configurable | Phase 2b |

**Change procedure:** update via admin platform settings UI → cache invalidation → monitor inbox behavior.

---

## 30. QA & E2E test scenarios

### 30.1 Onboarding

| # | Steps | Expected |
|---|-------|----------|
| T1 | Apply INPUTS full wizard → submit | PENDING application |
| T2 | Admin approve | `/inputs` shows supplier |
| T3 | Apply with COOPERATIVE role | Pass after enum sync (§16) |
| T4 | CHANGES_REQUESTED → edit → resubmit | PENDING again |

### 30.2 Catalog

| # | Steps | Expected |
|---|-------|----------|
| T5 | Create FERTILIZER listing with specs | Public on profile |
| T6 | INACTIVE listing | Hidden public, visible manage |

### 30.3 Marketplace

| # | Steps | Expected |
|---|-------|----------|
| T7 | Buyer OPEN request + image | PENDING_ADMIN; image on detail after approve |
| T8 | Admin approve | Matched supplier inbox only |
| T9 | Supplier bid | Buyer notification |
| T10 | Accept bid | Order + chat; stack=INPUTS URL works |
| T11 | DIRECT to supplier B | Only B sees request |
| T12 | Category mismatch | Supplier A does not see |
| T13 | Price inquiry | No order on accept attempt |

### 30.4 Contracts

| # | Steps | Expected |
|---|-------|----------|
| T14 | Complete contract | status COMPLETED |
| T15 | Cancel with reason | status CANCELLED |

### 30.5 Regression

| # | Steps | Expected |
|---|-------|----------|
| T16 | PRODUCT stack unaffected | Separate tables |
| T17 | User with both kinds | Correct tab per `kind` param |
| T18 | Edit logo gallery save | Images load (public URL) |

---

## 31. Metrics & success criteria

### 31.1 Funnel metrics

| Metric | Definition | Target (initial) |
|--------|------------|------------------|
| Apply → approve rate | approved / submitted | >60% |
| Time to approve | submit → approve | <48h |
| Listing attach rate | suppliers with ≥1 SKU / approved | >70% |
| Inbox match rate | OPEN requests with ≥1 matched supplier | >90% |
| Bid rate | requests with ≥1 bid / OPEN approved | >30% |
| Accept rate | accepted bids / total bids | track |
| Chat open rate | conversations / accepts | >95% |

### 31.2 Health metrics

| Metric | Alert if |
|--------|----------|
| PENDING_ADMIN queue age | >24h avg |
| Zero-bid OPEN requests | >50% after 72h |
| Inbox empty for verified suppliers | spike week-over-week |
| 500 on GET /businesses/me | migration drift |

### 31.3 Phase 2b gates (before enabling INPUTS money)

- [ ] Product escrow E2E green on staging SEP
- [ ] Dispute playbook signed off
- [ ] CROP_PROTECTION license policy published
- [ ] Collateral min amounts configured
- [ ] Client pay UI tested for `stack=INPUTS`

---

## 32. Phase 2b — INPUTS escrow deep dive

### 32.1 Code changes

```typescript
// supply-contract.service.ts
export const SUPPLY_ESCROW_KINDS = ["PRODUCT", "INPUTS"];

// supply-promotion.service.ts
export const SUPPLY_PHASE1_MONEY_KINDS = ["PRODUCT", "INPUTS"];

// supply.routes.ts — remove kind===PRODUCT guard OR duplicate routes for INPUTS
```

### 32.2 Accept flow (escrow eligible)

```text
POST accept-bid
        │
        ▼
resolveContractMode(INPUTS):
  escrowEnabled &&
  requestKind === RFP &&
  trustLevel >= 2 &&
  bid.depositAmount > 0 &&
  collateralHeld >= min &&
  !escrowBanned
        │
        ├─ true  → mode ESCROW, status PENDING_PAYMENT, paymentRequired true
        └─ false → CONTACT_ONLY (current)
```

### 32.3 Payment sequence

```text
GET  /inputs-supply/orders/:id/payment-quote
POST /inputs-supply/orders/:id/pay-initial   (wallet / SEP)
POST /inputs-supply/orders/:id/mark-delivered
POST /inputs-supply/orders/:id/pay-final
```

### 32.4 Collateral

```text
POST /me/business/inputs/collateral/lock { amount }
  → wallet HOLD reason SUPPLIER_COLLATERAL
  → business_profiles.collateralHeldAmount updated
  → escrowEligible cached true when >= min
```

### 32.5 INPUTS-specific escrow risks

| Risk | Mitigation |
|------|------------|
| Unlicensed pesticide sale | Block escrow for CROP_PROTECTION until license verified (§34) |
| Used machinery misrepresentation | کارشناس checklist includes hours/condition photos |
| Bulk fertilizer quantity dispute | Partial inspection outcome (Phase 3) |

---

## 33. Dispute matrix (INPUTS)

| Scenario | Phase 0 | Phase 3 target |
|----------|---------|----------------|
| Supplier no-show | Chat + manual cancel | Forfeit collateral |
| Wrong quantity delivered | Offline negotiation | Inspector measures; partial payout |
| Counterfeit seed | — | FAIL inspection; strike + ban |
| Expired pesticide | — | FAIL; regulatory report flag |
| Buyer ghost after accept | Supplier marks note | No platform fee yet |
| Price disagreement pre-accept | Withdraw/rebid | — |

**Beneficiary defaults:** penalty → BUYER or SPLIT per platform policy (`SUPPLY_PENALTY_BENEFICIARIES`).

---

## 34. Regulatory & license roadmap

**Not enforced in Phase 0** — plan before Phase 2b escrow for sensitive categories.

| Category | Future requirement | Storage (proposed) |
|----------|-------------------|---------------------|
| CROP_PROTECTION | Pesticide sale license | `inputs_listing_licenses` or verification payload |
| SEED | Certified seed class docs | specialty docs + SKU verify badge |
| FERTILIZER | Distribution registration | optional L2 document |
| IMPORT origin | Import permit for regulated SKUs | listing `originType=IMPORT` + doc |

**Product concept:** «محصول تأییدشده» badge per **listing** (not business) — separate from «تأمین‌کننده تأییدشده».

**Registry config (future):**

```text
INPUTS_LICENSE_RULES[activityCategory] = {
  requiredForEscrow: boolean,
  documentKinds: string[],
  expiryField: boolean,
}
```

---

## One-line status

> **INPUTS suppliers have full Phase 0 parity (apply → catalog → RFP → bid → contract → chat) on mirrored server/client stacks; this document is the operational source of truth until Phase 2b money and Phase 3 enforcement ship.**
