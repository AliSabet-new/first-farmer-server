# Supply Marketplace, Contracts & Escrow — Complete Plan

> **Status:** Design / planning document  
> **Scope:** Product + Inputs supply requests, bids, contracts (orders), trust ranking, monetization, escrow (بیعانه), expert verification (کارشناس), penalties  
> **Codebase baseline:** Existing `product_supply_*` / `inputs_supply_*` tables, wallet, SEP payments, supplier trust levels (1/2/3), conversation on accept  
> **Principle:** Build the full model; ship Phase 0 live (accept → chat). Escrow, holds, کارشناس, and penalties stay behind feature flags until ops and ledger are ready.

---

## Table of contents

1. [Vision](#1-vision)
2. [Goals & non-goals](#2-goals--non-goals)
3. [Current state (what exists today)](#3-current-state-what-exists-today)
4. [Actors & roles](#4-actors--roles)
5. [Product concepts](#5-product-concepts)
6. [Complete user flows](#6-complete-user-flows)
7. [Trust ranking & request matching](#7-trust-ranking--request-matching)
8. [Monetization layers](#8-monetization-layers)
9. [Contract & escrow model](#9-contract--escrow-model)
10. [Wallet & ledger design](#10-wallet--ledger-design)
11. [Database structure](#11-database-structure)
12. [State machines](#12-state-machines)
13. [API surface (target)](#13-api-surface-target)
14. [Feature flags & phased rollout](#14-feature-flags--phased-rollout)
15. [Dispute matrix](#15-dispute-matrix)
16. [Benefits](#16-benefits)
17. [Weak points, risks & mitigations](#17-weak-points-risks--mitigations)
18. [Open decisions (must decide before money goes live)](#18-open-decisions-must-decide-before-money-goes-live)
19. [Implementation checklist](#19-implementation-checklist)
20. [Appendix — glossary](#20-appendix--glossary)

---

## 1. Vision

Turn supply requests from “post → bid → chat and hope” into a **trust-ranked marketplace with optional escrow contracts**:

- Buyers post needs (general OPEN RFP or DIRECT to one supplier).
- Matched suppliers see requests by **coverage, category, and trust wave** (gold → green → base).
- Suppliers bid (price, qty, delivery, optional بیعانه).
- Buyer accepts → a **contract** opens.
- **Phase 0 (now):** parties contact via in-app chat; no platform money hold.
- **Later:** buyer pays accept fee + بیعانه; platform holds funds; کارشناس verifies quality/qty; buyer pays remainder; platform pays supplier; collateral + penalties protect against no-shows.

Trust badges stay **earned** (admin verification). Payment unlocks **access and protection**, not the badge itself.

---

## 2. Goals & non-goals

### Goals

| Goal | Why |
|------|-----|
| Reliable discovery | Right suppliers see the right OPEN RFPs |
| Ranked priority | Gold/green get earlier access (value of verification) |
| Safe accept path | Contract record + chat even before escrow |
| Escrow-ready architecture | Schema + states ready without charging yet |
| Supplier skin in the game | Collateral for verified suppliers who take بیعانه deals |
| Buyer commitment | Fee / deposit so spam accepts and ghost buyers drop |
| Monetization without killing funnel | Free top-of-funnel where needed; pay at value moments |
| Ops control | کارشناس + admin dispute tools before money is real |

### Non-goals (for first live version)

- Selling trust badges for cash without verification
- Full subscription billing engine (start with packs / one-shot fees)
- Charging to post every request on day one
- Charging suppliers to submit bids
- Automated quality AI as replacement for کارشناس (optional assist later)
- Multi-currency / international escrow

---

## 3. Current state (what exists today)

### Already in the codebase

| Area | Reality |
|------|---------|
| Request kinds | `RFP`, `PRICE_INQUIRY` |
| Visibility | `OPEN` (admin queue → then public), `DIRECT` (immediate to target business) |
| Request statuses | `PENDING_ADMIN`, `OPEN`, `ORDERED`, `CLOSED`, `CANCELLED`, `EXPIRED` |
| Bids | Price, unit, qty, delivery days, media, status |
| Multi-accept | Multiple bids can be accepted until quantity filled |
| Orders | Thin row: `agreedPrice`, `quantity`, `status` ∈ `ACCEPTED \| COMPLETED \| CANCELLED` |
| On accept | Order created + supply conversation + notification |
| Trust | `trustLevel` 1 base / 2 green / 3 gold; SPECIALTY & FEATURED verification flows |
| Wallet | `balance`, whole-wallet `isLocked`; types `DEPOSIT, WITHDRAW, PURCHASE, REFUND, ADJUSTMENT` |
| Gateway | SEP; purposes `WALLET_TOPUP`, `LISTING_PROMOTION` only |
| Matching | OPEN inbox ≈ visibility OPEN or target business — **no** coverage/category/wave yet |
| Escrow | **None** |

### Known schema tensions to fix later

1. `uk_pso_request` / `uk_iso_request` unique on `requestId` → **one order per request**, but multi-accept creates multiple accepted bids. Target: **one contract per accepted bid**.
2. No `depositAmount` on bids.
3. No available vs held balance.
4. Order statuses too thin for escrow lifecycle.

---

## 4. Actors & roles

| Actor | Persian (product) | Responsibilities |
|-------|-------------------|------------------|
| Buyer / requester | خریدار / صاحب درخواست | Create request, compare bids, accept, pay fees/deposits (later), confirm receipt |
| Supplier business | تأمین‌کننده | Bid, deliver, maintain trust + collateral |
| Platform admin | ادمین | Approve OPEN RFPs, trust reviews, disputes, bans |
| Expert inspector | کارشناس | Verify quantity & quality before payout (Phase 2+) |
| System | — | Matching, waves, holds, timeouts, notifications |

---

## 5. Product concepts

### 5.1 Request (درخواست تأمین)

- **OPEN RFP:** Broadcast (after admin approve). Matched by activity category + coverage geography + trust wave.
- **DIRECT RFP:** Targeted to one business (and optional listing). Live immediately. Free for that supplier to see.
- **PRICE_INQUIRY:** Quote-only; **no** accept / contract / order path.

### 5.2 Bid (پیشنهاد)

Supplier offer: unit price, available qty, delivery days, message, media, optional **بیعانه** (`depositAmount`) if escrow-eligible.

### 5.3 Contract (قرارداد)

Product name for today’s supply **order**, enriched:

- Links request + bid + buyer + business
- Money snapshot (fee, deposit, total, paid, held, payout)
- Lifecycle status
- Inspection outcome
- Chat thread (already created on accept)

> Naming: keep DB table as `*_supply_orders` or rename conceptually to contracts in API/UI. Prefer **one entity**, not request + separate contracts table + order table.

### 5.4 Escrow (امانی)

Platform holds بیعانه (and later final payment) until conditions met. Supplier sees “credited but held,” not withdrawable.

### 5.5 Collateral (وثیقه تأمین‌کننده)

Blocked wallet amount required for verified suppliers who want escrow/بیعانه deals. Forfeited on breach; repeat breach → ban.

### 5.6 Platform fee vs بیعانه

| Money | Who pays | Purpose |
|-------|----------|---------|
| Accept / platform fee | Buyer | Platform revenue |
| بیعانه (deposit) | Buyer | Skin in game; part of deal value held until verify |
| Final payment | Buyer | Remainder of contract total |
| Collateral | Supplier | Bond against no-show / fraud |
| Penalty | From supplier hold | Compensate buyer and/or platform |

**Recommended accounting rule:**  
`contractTotal = agreedUnitPrice × quantity` (or agreed line total)  
`بیعانه` ⊆ `contractTotal`  
`finalDue = contractTotal − depositHeld`  
Platform fee is **extra** (or % of total) — decide explicitly (see §18).

---

## 6. Complete user flows

### 6.1 Phase 0 — Live now (escrow OFF)

```
Buyer creates request
        │
        ├─ OPEN ──► PENDING_ADMIN ──► admin APPROVE ──► OPEN
        │                                              │
        └─ DIRECT ────────────────────────────────────► OPEN (notify target)
                                                       │
                         Matching / inbox (basic today; improved later)
                                                       │
                                              Suppliers bid
                                                       │
                                              Buyer accepts bid(s)
                                                       │
                                    Create contract (order) status=ACTIVE/ACCEPTED
                                                       │
                                    Open conversation + notify supplier
                                                       │
                                    Parties coordinate offline / chat
                                                       │
                         Manual COMPLETED or CANCELLED (optional)
```

**UI copy:** «قرارداد ثبت شد. برای هماهنگی با تأمین‌کننده وارد گفتگو شوید.»

No wallet debit. No کارشناس. No بیعانه.

---

### 6.2 Full target flow — Buyer (escrow ON)

```
1. Create RFP (OPEN or DIRECT)
2. (Optional later) Pay to publish OPEN — NOT required at start
3. Receive bids (teaser or full — see monetization)
4. Choose bid → Confirm accept screen shows:
      - Price × qty = total
      - بیعانه amount (from bid)
      - Platform fee
      - Final payment later
5. Pay fee + بیعانه (wallet and/or gateway top-up)
6. Contract → ACTIVE (funds held)
7. Chat + delivery coordination
8. Supplier marks delivered / uploads proof (optional)
9. کارشناس inspects → PASS / FAIL / PARTIAL
10. On PASS: buyer pays finalDue
11. Platform releases payout to supplier (deposit + final − fee if fee was from total)
12. Contract → COMPLETED
```

On FAIL / dispute → admin path (§15).

---

### 6.3 Full target flow — Supplier

```
1. Complete business profile + trust ladder
2. To take بیعانه contracts:
      - trustLevel ≥ VERIFIED (2)
      - wallet has min collateral → HOLD as VERIFICATION_COLLATERAL
3. See OPEN RFPs by match + trust wave + free quota / packs
4. Bid (price, qty, days, optional depositAmount if eligible)
5. On accept: notified; contract ACTIVE; chat opens
6. Deliver within deliveryDays / SLA
7. Wait for کارشناس + buyer final pay
8. Receive payout to available balance (or withdraw)
```

Breach (no delivery / fail inspection / abandon):

```
FORFEIT collateral (and/or deal stake)
→ compensate buyer / platform per policy
→ strike++
→ if strikes ≥ N → ban (status + block bidding)
```

---

### 6.4 DIRECT vs OPEN differences

| Step | OPEN | DIRECT |
|------|------|--------|
| Admin approve | Yes | No |
| Matching / waves | Yes | Target only |
| Supplier quota | Counts against OPEN views | Free to see |
| Escrow | Same if enabled | Same if enabled |
| Price inquiry | Separate; no contract | From listing often |

---

### 6.5 PRICE_INQUIRY

- No accept bid as order
- No contract
- Chat / quote only
- Always free (recommended)

---

## 7. Trust ranking & request matching

### 7.1 Trust levels (existing)

| Level | Code | Label | Escrow / بیعانه |
|-------|------|-------|-----------------|
| 1 | BASE | بدون نشان | Contact-only contracts; cannot require بیعانه |
| 2 | VERIFIED | سبز | Can require بیعانه if collateral OK |
| 3 | FEATURED | طلایی | Same + larger free RFP quota + wave priority |

Trust remains **admin-earned**. Optional **FEATURED application fee** (processing fee) is OK; buying the badge is not.

### 7.2 Matching (OPEN RFP) — target rules

A supplier sees an OPEN request if **all** hold:

1. Business ACTIVE and correct kind (PRODUCT / INPUTS)
2. Activity categories overlap request product/category
3. Coverage: request city/province ∈ supplier coverage **or** nationwide/export flags
4. Request status OPEN and not expired
5. Trust **wave** unlocked for this supplier’s level
6. Within free quota **or** paid RFP credit

### 7.3 Trust waves (timed reveal)

After admin approves OPEN RFP at `T0`:

| Wave | Who | Unlock time (example) |
|------|-----|------------------------|
| 1 | Gold (FEATURED) | `T0` immediate |
| 2 | Green (VERIFIED) | `T0 + 6–12h` |
| 3 | Base | `T0 + 24h` |

Configurable via platform settings. Goal: make gold worth earning without hiding inventory forever from smaller suppliers.

### 7.4 Benefits of waves

- Clear ROI for verification
- Better early bids from higher-trust suppliers
- Still eventually full market liquidity

### 7.5 Weak points of waves

- Gold cartel if gold pool is tiny (few bids)
- Base suppliers feel punished → churn
- Clock gaming (wait to bid at wave edge)
- Needs good matching first or waves amplify noise

**Mitigation:** Cap wave delays; guarantee minimum bidders before next wave; always notify DIRECT instantly.

---

## 8. Monetization layers

Think in four layers. Charge where value is clear; keep funnel alive.

### Layer A — Matching & visibility (supplier)

| Item | Recommendation |
|------|----------------|
| Free monthly OPEN RFP views | Base 5 / Green 15 / Gold 30 (tunable) |
| Extra access | Credit packs (20/50/100) via wallet |
| DIRECT / inquiry | Free |
| Submit bid | Free (do not tax participation) |

### Layer B — Ranking

| Item | Recommendation |
|------|----------------|
| Green / gold badge | Earned, not sold |
| FEATURED apply fee | Optional processing fee |
| Wave priority | Benefit of rank, not a separate SKU |

### Layer C — Buyer commitment

| Item | When | Recommendation |
|------|------|----------------|
| Post OPEN RFP | Later | Optional fee **after** admin approve, or free until traction |
| Unlock bid details | Optional mid phase | Teaser → pay once per request to see all bids |
| Accept fee | With escrow | Small fee on accept |
| بیعانه | With escrow | From bid; held |

**Do not** charge posting on day one if buyer supply is still scarce.

### Layer D — Contract settlement

| Item | Recommendation |
|------|----------------|
| Hold بیعانه | Escrow ON |
| Final payment through platform | Escrow ON |
| Platform take-rate | Fee on accept and/or % of contract |
| Penalties | From supplier collateral |

### Suggested price examples (illustrative only)

| Action | Example range (تومان) |
|--------|------------------------|
| Bid detail unlock (per request) | 50,000 – 150,000 |
| Accept platform fee | 30,000 – 100,000 or 1–3% |
| Supplier RFP pack | 50,000 – 200,000 |
| FEATURED apply fee | ~500,000 |
| Min supplier collateral | Product decision (e.g. 2–10M) |

---

## 9. Contract & escrow model

### 9.1 Design choice

**Extend supply orders into contracts** (recommended) instead of a parallel `contracts` table that duplicates orders.

Reasons:

- Accept already creates orders + chat
- One lifecycle, one id for conversation metadata
- Less dual-write risk

### 9.2 Escrow eligibility

Contract may use escrow if **all** true:

1. `SUPPLY_ESCROW_ENABLED = true`
2. Request kind = RFP (not inquiry)
3. Supplier `trustLevel ≥ VERIFIED`
4. Supplier collateral hold ≥ required minimum
5. Bid has `depositAmount ≥ 0` (0 = escrow optional / contact-only even for verified)
6. Buyer successfully pays fee + deposit

If escrow off or ineligible → Phase 0 path (ACTIVE + chat only).

### 9.3 Money timeline (happy path)

```
Buyer wallet ──fee──► Platform revenue
Buyer wallet ──deposit──► HOLD (escrow bucket, contract-scoped)
… delivery …
کارشناس PASS
Buyer wallet ──finalDue──► HOLD
HOLD ──payout──► Supplier available balance
```

### 9.4 What supplier “sees” for بیعانه

Do **not** increase supplier `available` balance on accept.  
Record: `held for contract X` in ledger. UI: «بیعانه در حساب امانی قرارداد — قابل برداشت پس از تأیید کارشناس و تسویه.»

### 9.5 کارشناس

- Admin/expert queue: contracts in `INSPECTION_PENDING`
- Inputs: qty delivered, quality grade, photos, notes, pass/fail/partial
- Partial: adjust payable qty; recalculate payout; remainder cancel/refund rules
- SLA timeout → escalate to dispute

---

## 10. Wallet & ledger design

### 10.1 Problem with current wallet

Single `balance` cannot express:

- Available to spend/withdraw
- Held for collateral
- Held for open contracts
- Safe concurrent accepts

### 10.2 Target wallet fields

```text
wallets
  balance_available   -- spendable / withdrawable
  balance_held        -- sum of all holds
  -- invariant: conceptually total = available + held (store both; enforce in service)
  is_locked           -- hard lock (fraud), existing
```

Migration: set `balance_available = balance`, `balance_held = 0`, then deprecate raw `balance` or keep as generated total.

### 10.3 New transaction types

Extend `TRANSACTION_TYPES`:

| Type | Meaning |
|------|---------|
| DEPOSIT | Top-up (existing) |
| WITHDRAW | Withdraw (existing) |
| PURCHASE | Fee spend (existing) |
| REFUND | Refund (existing) |
| ADJUSTMENT | Admin (existing) |
| HOLD | available → held |
| RELEASE | held → available |
| FORFEIT | held → platform/buyer (leave held to zero; credit counterpart) |
| PAYOUT | escrow → supplier available |
| TRANSFER | internal move with reference |

Each row should store:

- `referenceType` + `referenceId` (contract, collateral, pack, …)
- `amount`, `availableAfter`, `heldAfter`
- `status`, `description`

### 10.4 Hold records (recommended table)

`wallet_holds`:

- Who, amount, reason (`SUPPLIER_COLLATERAL`, `CONTRACT_DEPOSIT`, `CONTRACT_FINAL`, …)
- `status`: ACTIVE / RELEASED / FORFEITED
- `contractId` / `businessId` nullable FKs
- Prevents “lost” holds if transaction log alone is ambiguous

### 10.5 Gateway purposes to add (later)

```text
WALLET_TOPUP              (existing)
LISTING_PROMOTION         (existing)
SUPPLY_ACCEPT_FEE
SUPPLY_CONTRACT_DEPOSIT
SUPPLY_FINAL_PAYMENT
SUPPLIER_RFP_PACK
TRUST_FEATURED_FEE
BID_DETAIL_UNLOCK
```

Fulfillment hooks in `fulfillPaidPayment()` mirror listing promotion pattern: top up if needed, then apply domain action.

---

## 11. Database structure

> PRODUCT and INPUTS stay **mirrored** (as today). Below shows PRODUCT; INPUTS clones the same shape. Shared tables (wallet, holds, settings) are global.

### 11.1 Entity relationship (logical)

```text
users
  └── business_profiles (trustLevel, collateral…, strikeCount, escrowBannedAt)
        └── product/inputs child profiles (coverage, categories, roles)

users ──► product_supply_requests
              ├── product_supply_bids (+ depositAmount, media)
              │         └── product_supply_orders / contracts
              │                   ├── supply_contract_payments (optional lines)
              │                   ├── supply_inspections
              │                   └── conversation (existing context)
              └── (admin approval fields existing)

wallets ──► wallet_transactions
        └── wallet_holds

platform_settings (escrow flag, wave hours, quotas, fees, collateral min)
supplier_rfp_credits / usage counters
buyer_bid_unlocks (optional)
```

### 11.2 Changes to existing tables

#### `business_profiles` (add)

| Column | Type | Notes |
|--------|------|-------|
| `collateral_required` | decimal | Snapshot of policy min when last set |
| `collateral_held_amount` | decimal | Denormalized active collateral |
| `escrow_eligible` | boolean | Cached: trust + collateral OK |
| `strike_count` | int | Default 0 |
| `escrow_banned_at` | timestamp null | Soft ban from escrow/bidding |
| `rfp_views_used_period` | int | Or move to separate usage table |
| `rfp_views_period_start` | timestamp | Period boundary |

#### `product_supply_bids` / `inputs_supply_bids` (add)

| Column | Type | Notes |
|--------|------|-------|
| `deposit_amount` | decimal null | بیعانه proposed; null/0 = none |
| `deposit_currency` | char(3) | Default IRR |

#### `product_supply_orders` / `inputs_supply_orders` (evolve to contract)

**Drop or replace** unique `uk_pso_request` with unique on `bidId` only (keep), allow **many contracts per request**.

| Column | Type | Notes |
|--------|------|-------|
| `status` | enum | Expanded — see §12 |
| `mode` | enum | `CONTACT_ONLY` \| `ESCROW` |
| `platform_fee_amount` | decimal | |
| `deposit_amount` | decimal | Snapshot from bid at accept |
| `contract_total` | decimal | Snapshot |
| `final_due_amount` | decimal | total − deposit |
| `amount_paid_by_buyer` | decimal | Running |
| `amount_held` | decimal | Currently in escrow |
| `amount_paid_to_supplier` | decimal | |
| `delivery_due_at` | timestamp | From deliveryDays |
| `delivered_at` | timestamp null | |
| `inspection_id` | FK null | |
| `accepted_at` | timestamp | |
| `completed_at` | timestamp null | |
| `cancelled_at` | timestamp null | |
| `cancel_reason` | text null | |
| `penalty_amount` | decimal null | |
| `penalty_beneficiary` | enum null | `BUYER` \| `PLATFORM` \| `SPLIT` |

Keep existing: `requestId`, `bidId`, `businessId`, `requesterUserId`, `agreedPrice`, `quantity`, `unit`.

#### `wallets` (add)

| Column | Type |
|--------|------|
| `balance_available` | decimal |
| `balance_held` | decimal |

### 11.3 New tables

#### `wallet_holds`

```text
id
wallet_id → wallets
user_id → users
business_id → business_profiles null
contract_kind enum null  -- PRODUCT_SUPPLY | INPUTS_SUPPLY
contract_id bigint null
reason enum -- SUPPLIER_COLLATERAL | CONTRACT_DEPOSIT | CONTRACT_FINAL | OTHER
amount decimal
status enum -- ACTIVE | RELEASED | FORFEITED
released_at / forfeited_at
metadata json null
created_at / updated_at
```

#### `supply_inspections` (shared or per-kind)

Prefer **one shared table** with `kind` discriminator:

```text
id
kind enum -- PRODUCT | INPUTS
contract_id bigint  -- order id
request_id bigint
business_id bigint
inspector_admin_id bigint null
status enum -- PENDING | PASSED | FAILED | PARTIAL | CANCELLED
quantity_expected decimal
quantity_accepted decimal null
quality_score int null
quality_notes text
evidence_paths json  -- photos
decision_at timestamp null
created_at / updated_at
```

#### `supplier_rfp_credit_accounts` (optional clean design)

```text
id
business_id
credits_remaining
period_free_used
period_started_at
updated_at
```

#### `supplier_rfp_credit_ledger`

```text
id
business_id
delta  -- +pack / -view
reason -- PACK_PURCHASE | FREE_QUOTA | VIEW_CONSUME | ADMIN
request_id null
payment_ref null
created_at
```

#### `buyer_bid_unlocks` (optional monetization)

```text
id
user_id
kind -- PRODUCT | INPUTS
request_id
unlocked_at
payment_ref null
```

#### `supply_contract_events` (audit — strongly recommended)

```text
id
kind
contract_id
actor_user_id null
actor_role -- BUYER | SUPPLIER | ADMIN | SYSTEM | INSPECTOR
event_type -- ACCEPTED | FEE_PAID | DEPOSIT_HELD | DELIVERED | INSPECTION_* | PAYOUT | PENALTY | ...
payload json
created_at
```

### 11.4 Platform settings keys (registry)

```text
supply.escrowEnabled: boolean = false
supply.waves.goldDelayHours: 0
supply.waves.greenDelayHours: 8
supply.waves.baseDelayHours: 24
supply.quota.freeViewsBase: 5
supply.quota.freeViewsGreen: 15
supply.quota.freeViewsGold: 30
supply.fees.acceptFeeToman: number
supply.fees.acceptFeePercent: number
supply.collateral.minVerifiedToman: number
supply.collateral.minFeaturedToman: number  -- optional higher
supply.penalty.strikesBeforeBan: 3
supply.sla.deliveryGraceHours: 24
supply.sla.inspectionSlaHours: 72
```

### 11.5 Enum additions (target)

```text
SUPPLY_CONTRACT_STATUSES:
  ACCEPTED              -- legacy alias / contact-only active
  PENDING_PAYMENT       -- waiting buyer fee+deposit
  ACTIVE                -- live (contact or escrow funded)
  AWAITING_DELIVERY
  INSPECTION_PENDING
  INSPECTION_FAILED
  AWAITING_FINAL_PAYMENT
  PAYOUT_PENDING
  COMPLETED
  DISPUTED
  CANCELLED
  PENALIZED

SUPPLY_CONTRACT_MODES:
  CONTACT_ONLY
  ESCROW

TRANSACTION_TYPES: + HOLD, RELEASE, FORFEIT, PAYOUT
GATEWAY_PAYMENT_PURPOSES: + supply-related purposes above
```

### 11.6 Index notes

- Contracts: `(business_id, status)`, `(requester_user_id, status)`, `(status, delivery_due_at)` for SLA jobs
- Holds: `(wallet_id, status)`, `(contract_id, reason)`
- Inspections: `(status, created_at)` for کارشناس queue
- RFP credits: unique `business_id`

---

## 12. State machines

### 12.1 Request

```text
OPEN create ──► PENDING_ADMIN ──approve──► OPEN ──► ORDERED (qty filled)
                      │                     │
                   reject                expire/cancel
                      ▼                     ▼
                  CANCELLED              EXPIRED / CANCELLED / CLOSED
DIRECT create ──► OPEN (skip admin)
```

`ORDERED` when Σ accepted quantities ≥ request quantity (existing behavior).

### 12.2 Bid

```text
PENDING ──accept──► ACCEPTED
       ──reject / auto-reject on full──► REJECTED
       ──supplier──► WITHDRAWN
```

### 12.3 Contract (Phase 0)

```text
accept ──► ACTIVE (or ACCEPTED) ──► COMPLETED
                              └──► CANCELLED
```

### 12.4 Contract (Escrow ON)

```text
accept intent
    ──► PENDING_PAYMENT
           ──pay ok──► ACTIVE
           ──timeout/cancel──► CANCELLED
ACTIVE ──► AWAITING_DELIVERY
       ──► DISPUTED (anytime serious conflict)
AWAITING_DELIVERY ──supplier/buyer mark──► INSPECTION_PENDING
INSPECTION_PENDING ──PASS──► AWAITING_FINAL_PAYMENT
                  ──FAIL──► INSPECTION_FAILED / DISPUTED / PENALIZED
                  ──PARTIAL──► adjust then AWAITING_FINAL_PAYMENT or DISPUTED
AWAITING_FINAL_PAYMENT ──pay──► PAYOUT_PENDING ──► COMPLETED
Any breach path ──► PENALIZED / CANCELLED with forfeits
```

### 12.5 Hold

```text
ACTIVE ──RELEASE──► RELEASED
      ──FORFEIT──► FORFEITED
```

---

## 13. API surface (target)

### Existing (keep)

- Create / list / get requests
- Create / update / withdraw bids
- Accept bid
- Patch order status
- Admin review OPEN requests
- Trust specialty / featured

### Add (phased)

| Endpoint (sketch) | Phase |
|-------------------|-------|
| `GET` supplier inbox with match + wave + quota remaining | 1 |
| `POST` purchase RFP credit pack | 1 |
| `POST` unlock bid details | 1 optional |
| `POST` accept → returns `paymentRequired` if escrow | 2 |
| `POST` contracts/:id/pay-deposit | 2 |
| `POST` contracts/:id/mark-delivered | 2 |
| `POST` admin/inspections/:id/decide | 3 |
| `POST` contracts/:id/pay-final | 2 |
| `POST` supplier/collateral/lock | 2 |
| `POST` admin/contracts/:id/dispute-resolve | 3 |
| `POST` admin/businesses/:id/ban-escrow | 3 |

Accept response when escrow off:

```json
{ "orderId": 1, "mode": "CONTACT_ONLY", "conversationReady": true }
```

When escrow on:

```json
{ "orderId": 1, "mode": "ESCROW", "status": "PENDING_PAYMENT", "amounts": { ... } }
```

---

## 14. Feature flags & phased rollout

| Phase | Name | Live behavior | Build |
|-------|------|---------------|-------|
| **0** | Contact contract | Accept → order → chat | Done / polish UI as قرارداد |
| **1** | Matching + waves + quotas | Better inbox; packs optional | Schema + services; packs can wait |
| **2** | Wallet holds + escrow payments | Flag default **false**; enable per env | Full money paths tested in staging |
| **3** | کارشناس + penalties + ban | Ops tools | Only after Phase 2 staging burn-in |

**Single master flag:** `supply.escrowEnabled = false` until:

1. Hold ledger audited
2. Dispute matrix written in T&Cs
3. At least one کارشناس process staffed
4. Refund path tested end-to-end

**Rule:** Schema and enums for later phases may land early; **code paths that move money must be dead** when flag is off.

---

## 15. Dispute matrix

| Scenario | Deposit (بیعانه) | Supplier collateral | Contract end |
|----------|------------------|---------------------|--------------|
| Happy path | Released in payout | Unchanged | COMPLETED |
| Supplier no-show after ACTIVE | Refund buyer | Partial/full FORFEIT → buyer and/or platform | PENALIZED |
| Quality FAIL by کارشناس | Refund buyer (or partial) | FORFEIT per policy | CANCELLED / PENALIZED |
| Buyer refuses after PASS | Forfeit to supplier / count as paid | Release deal holds | COMPLETED or buyer penalty |
| Partial delivery PASS | Pro-rate payout; refund rest | Usually keep | COMPLETED partial |
| Both dispute facts | Hold all; admin decides | Admin | DISPUTED → terminal |
| Inspector SLA miss | Stay held; escalate | — | Admin boost priority |
| Buyer never pays final after PASS | Reminder → cancel policy; deposit may go to supplier as liquidated damages | — | Define in §18 |

**Strikes:** +1 on supplier fault terminal states; ban at N (setting).

---

## 16. Benefits

### For buyers

- More relevant supplier responses (matching)
- Higher chance early bids from trusted suppliers (waves)
- Clear contract record (not only chat)
- Later: money protection via escrow + کارشناس
- Multi-supplier fill for large qty (already)

### For suppliers

- Qualified leads instead of random noise
- Rank has economic meaning (quota + wave)
- Verified suppliers can win bigger deals with بیعانه
- Payout certainty after inspection (when escrow on)
- DIRECT leads stay free and immediate

### For platform

- Multiple revenue moments without only taxing posts
- Trust ladder drives verification applications
- Escrow creates switching cost and seriousness
- Audit trail reduces he-said-she-said
- Feature flags allow learning Phase 0 before legal/ops load

### For product/engineering

- Extends existing order + wallet + payment patterns
- Clear phases reduce big-bang risk
- CONTACT_ONLY mode means marketplace works before fintech maturity

---

## 17. Weak points, risks & mitigations

| # | Weak point | Severity | Mitigation |
|---|------------|----------|------------|
| 1 | **Escrow is operationally heavy** (کارشناس bottleneck) | High | Flag off until staffed; SLA + capacity planning; start only in limited provinces |
| 2 | **Holding user funds** — legal/compliance risk | High | Legal review; clear T&Cs; accounting; short hold SLAs |
| 3 | **Wallet redesign** — migration bugs = lost money | High | Double-entry style holds table; staging money tests; idempotent payments |
| 4 | **Unique order-per-request** vs multi-accept | Medium | Migrate unique key before escrow; one contract per bid |
| 5 | **Charging buyers too early** kills funnel | High | Phase 0 free accept; delay publish fees |
| 6 | **Charging suppliers to bid** kills liquidity | High | Never do this; charge views/packs instead |
| 7 | **Waves starve base suppliers** | Medium | Tune delays; ensure matching quality; monitor bid rates |
| 8 | **Gold pool too small** → empty early wave | Medium | Short gold-only window; auto-advance if &lt; N views |
| 9 | **Collateral locks working capital** | Medium | Fair minimum; release on rank downgrade / exit flow |
| 10 | **Buyer ghost after PASS** | Medium | Deadlines + auto rules; deposit as liquidated damages |
| 11 | **Supplier gaming inspection** | Medium | Evidence standards; random recheck; strike system |
| 12 | **Admin approve OPEN becomes paywall pain** | Medium | If charging publish, charge **after** approve or auto-refund on reject |
| 13 | **Partial qty + multi-contract math errors** | Medium | Snapshot amounts on accept; fulfillment utils already track accepted qty |
| 14 | **Chat-only Phase 0 feels “incomplete”** | Low | Honest UI; roadmap badge «به‌زودی پرداخت امن» |
| 15 | **Dual PRODUCT/INPUTS schema duplication** | Medium | Shared services + mirrored tables (status quo); avoid third copy |
| 16 | **Penalty to platform looks extractive** | Medium | Prefer buyer compensation first; platform cut transparent |
| 17 | **Ban appeals** | Low | Admin unban + cool-down |
| 18 | **Gateway fulfillment complexity** | Medium | Copy listing-promotion pattern; always top-up then domain fulfill |
| 19 | **Notification spam from waves** | Low | Digest / mute; notify only unlocked wave |
| 20 | **Building full schema “inactive” still costs time** | Medium | Prefer additive columns + flag; don’t build کارشناس UI until Phase 3 |

### Architectural smell to avoid

- Parallel “contracts” **and** “orders” with divergent statuses  
- Crediting supplier available balance on بیعانه before inspection  
- Using whole-wallet `isLocked` as substitute for per-hold accounting  
- Selling trustLevel directly

---

## 18. Open decisions (must decide before money goes live)

1. **Is بیعانه part of contract total or on top?** (Recommend: part of total.)
2. **Platform fee:** flat, %, or both? Taken from where?
3. **Forfeit split** on supplier breach: % buyer vs platform
4. **Min collateral** amounts per trust level
5. **Strikes before ban** and ban duration (permanent vs 90 days)
6. **Final payment timeout** after PASS
7. **Who can be کارشناس** — only admins or field agents with accounts?
8. **Multi-accept + escrow:** allow multiple escrow contracts on one request? (Recommend: yes)
9. **Refund on admin reject** if publish fee exists
10. **Withdraw rules** while collateral held (available only)
11. **Currency display** — تومان UI vs IRR storage (keep current convention)
12. **Whether bid unlock paywall** ships before or after escrow

Document answers in platform settings + public help center before enabling `escrowEnabled`.

---

## 19. Implementation checklist

### Phase 0 — Now

- [x] Request / bid / accept / order / chat (exists)
- [ ] Product language: order → قرارداد in UI where useful
- [ ] Fix mental model: contact-only after accept
- [ ] Remove confusion (e.g. canceled requests show details only — done in client work)
- [ ] Decide: keep status `ACCEPTED` as Phase 0 synonym of `ACTIVE`

### Phase 1 — Matching & monetization (non-escrow)

- [ ] Coverage + category match in supplier inbox
- [ ] Wave unlock timestamps on request approve
- [ ] Free quota by trust level
- [ ] RFP credit pack tables + purchase via wallet
- [ ] Optional bid-detail unlock
- [ ] Platform settings for quotas / waves

### Phase 2 — Ledger + escrow (flag off in prod first)

- [ ] Migrate wallet available/held
- [ ] `wallet_holds` + new transaction types
- [ ] Bid `deposit_amount`
- [ ] Expand contract columns + statuses + `mode`
- [ ] Fix unique constraint: many contracts per request
- [ ] Accept branch: CONTACT_ONLY vs PENDING_PAYMENT
- [ ] Pay deposit/fee/final endpoints
- [ ] Collateral lock for verified suppliers
- [ ] Gateway purposes + fulfillment
- [ ] Staging E2E with real SEP test

### Phase 3 — کارشناس & enforcement

- [ ] Inspections table + admin queue UI
- [ ] Dispute resolve admin tools
- [ ] Forfeit + strikes + ban
- [ ] SLA cron jobs (delivery / inspection / final pay)
- [ ] `supply_contract_events` audit
- [ ] Enable `escrowEnabled` in production for pilot cohort

### Parallel (any time)

- [ ] Legal T&Cs for escrow
- [ ] Support playbooks
- [ ] Metrics: bid rate by wave, accept rate, dispute rate, time-to-inspect

---

## 20. Appendix — glossary

| Term | Meaning |
|------|---------|
| RFP | Request for proposal / supply request |
| OPEN | Broadcast request after admin approve |
| DIRECT | Request to one supplier |
| Bid / پیشنهاد | Supplier offer |
| Contract / قرارداد | Binding accept record (supply order) |
| بیعانه | Buyer deposit held in escrow |
| وثیقه / collateral | Supplier blocked wallet stake |
| کارشناس | Human quality/qty inspector |
| Wave | Timed reveal by trust level |
| CONTACT_ONLY | Accept → chat; no platform money |
| ESCROW | Accept → pay → hold → inspect → settle |
| Strike | Supplier fault counter toward ban |

---

## Document history

| Date | Note |
|------|------|
| 2026-08-24 | Initial complete plan: flows, DB, monetization, escrow, phases, risks |

---

## One-line summary

> **Ship contracts as chat-backed accepts now; design matching, quotas, and escrow ledger next; turn on بیعانه + کارشناس + penalties only when holds, disputes, and ops are real — keep trust badges earned, not sold.**
