# Supply Marketplace — Progress & Next Steps

> **Updated:** 2026-08-26  
> **Scope:** Product suppliers first; Inputs later (Phase 2b)  
> **Repos:** `server/` + `client/` under `new-first-farmer`

---

## 1. Goal (short)

Turn supply requests into a trust-ranked marketplace with optional escrow contracts:

1. Matching + waves + optional paid boosts (Phase 1)
2. Wallet holds + escrow payments (Phase 2) — **product only** for now
3. Expert inspection + penalties (Phase 3) — **not started**

Core flow stays free; money features stay behind platform flags (`escrowEnabled`, `requestPromotion.enabled`, `enforceBidCaps`, `enforceQuota`).

---

## 2. What we changed

### 2.1 Server — Phase 1 (matching & monetization)

| Area            | What landed                                                                               |
| --------------- | ----------------------------------------------------------------------------------------- |
| Matching utils  | Coverage + category match, trust waves, Pin > Quick > recency inbox sort, bid caps helper |
| Admin approve   | Sets `waveGold/Green/BaseOpensAt`; notifies **matched** suppliers only                    |
| Supplier inbox  | Filters by match + wave; returns `quota` summary                                          |
| Bid caps        | Enforced at `createBid` when `bidLimits.enforceBidCaps`                                   |
| RFP credits     | Free quota by trust + consume on OPEN view when `quota.enforceQuota`                      |
| RFP packs       | `GET/POST /product-supply/rfp-credits` (+ packs) — wallet / SEP                           |
| Quick / Pin     | `GET /promotion/fees`, `POST /requests/:id/promote`                                       |
| Bid slots       | `POST /requests/:id/bid-slots` (`PLUS_5` / `UNLIMITED`)                                   |
| Payment fulfill | Purposes `SUPPLY_REQUEST_PROMOTION`, `SUPPLIER_RFP_PACK`                                  |

**Product-only money gate:** `SUPPLY_PHASE1_MONEY_KINDS = ["PRODUCT"]` (same idea as escrow).

**Flags default off:** promotion, bid caps, quota enforcement.

### 2.2 Server — Phase 2a (escrow, product only)

| Area             | What landed                                                                             |
| ---------------- | --------------------------------------------------------------------------------------- |
| Contract service | Mode resolution, payment quote, pay-initial, pay-final, mark-delivered, collateral lock |
| Accept bid       | `CONTACT_ONLY` + chat **or** `ESCROW` + `PENDING_PAYMENT` + amounts                     |
| Routes (product) | `payment-quote`, `pay-initial`, `pay-final`, `mark-delivered`                           |
| Collateral       | `POST /me/business/product/collateral/lock`                                             |
| Payment fulfill  | `SUPPLY_CONTRACT_DEPOSIT`, `SUPPLY_FINAL_PAYMENT`                                       |
| Inputs           | Forced contact-only; escrow routes **not mounted**                                      |

**Master flag:** `supply_marketplace.escrowEnabled = false` until staging burn-in.

**Escrow gates:** flag ON + RFP + trust ≥ 2 + deposit > 0 + collateral ≥ min + not escrow-banned.

### 2.3 Server — schema / settings (already foundation)

- Migration `0058_supply_marketplace_foundation` (waves, promo columns, contract columns, RFP credits, collateral fields, gateway purposes)
- Platform settings key `supply_marketplace`
- Hybrid wallet + holds (`0057`) used by escrow / collateral

### 2.4 Client — Phase 1 + 2 UI (reuse existing UI)

Built to match current marketplace / listing-upgrade patterns (RTL `max-w-md`, cards, `StatusPill`, wallet-first → `GATEWAY_REDIRECT`).

| Screen / change               | Path / location                                                                             |
| ----------------------------- | ------------------------------------------------------------------------------------------- |
| Promote Quick/Pin + bid slots | `/profile/requests/[id]/promote`                                                            |
| Promote CTA on request detail | Product OPEN requests (buyer)                                                               |
| Inbox badges فوری / پین       | `MarketplaceRequestCard`                                                                    |
| Inbox sort Pin > Quick        | Business incoming section                                                                   |
| RFP packs + quota             | Business manage → requests tab (product); **UI hidden while `quota.enforceQuota` is false** |
| Collateral lock chip          | Business manage (verified product)                                                          |
| Accept → قرارداد              | Redirect to `/profile/orders/[id]` if payment needed                                        |
| Contract pay / deliver        | `/profile/orders/[id]?role=buyer\|supplier`                                                 |
| Types + API hooks             | `use-marketplace.api.ts`, `businesses/types.ts`                                             |
| Labels                        | User-facing marketplace copy uses «سفارش» (not قرارداد) for supply orders |

### 2.5 Docs

- `docs/supply-marketplace-contract-plan.md` — master product + shared escrow model
- `docs/inputs-suppliers-workflow-plan.md` — INPUTS (consumables) stack
- `docs/equipment-suppliers-workflow-plan.md` — EQUIPMENT stack (planned third kind)

---

## 3. What we did **not** change / still open

### Must do before turning money on in production

| Item                                           | Why                                                           |
| ---------------------------------------------- | ------------------------------------------------------------- |
| Staging E2E with real SEP                      | Phase 2 checklist; prove wallet + gateway + holds             |
| Phase 3 (کارشناس / dispute / forfeit / payout) | Escrow stops at `INSPECTION_PENDING` / `PAYOUT_PENDING` today |
| Legal T&Cs + support playbooks                 | Ops / legal                                                   |
| Fix market-price `ensureBaseline` bug          | Separate production data issue (not part of this feature)     |

### Server follow-ups

| Item                                             | Notes                                                                  |
| ------------------------------------------------ | ---------------------------------------------------------------------- |
| `GET` orders list for buyer/supplier             | Done — `orders/mine` + client list                                     |
| Phase 2b — Inputs escrow + packs + promote       | Add `INPUTS` to money kinds + mount routes                             |
| Phase 3 tables                                   | `supply_inspections`, `supply_contract_events`, admin tools, SLA crons |
| Enable flags carefully                           | Only after staging; start with limited cohort                          |
| Soft cancel / complete (contact + unpaid escrow) | Done — hardened `patchOrder`                                           |

### Client follow-ups

| Item                    | Notes                                                    |
| ----------------------- | -------------------------------------------------------- |
| Inputs money UI         | Hide until Phase 2b                                      |
| Inspection / dispute UI | Phase 3                                                  |
| Metrics dashboards      | Phase 1b ops (time-to-first-bid, Quick conversion, etc.) |

### Cancel policy (this phase)

| Mode / status                         | Self-serve                                    | Notes                                  |
| ------------------------------------- | --------------------------------------------- | -------------------------------------- |
| `CONTACT_ONLY` + `ACCEPTED`/`ACTIVE`  | Cancel or Complete via `PATCH .../orders/:id` | Soft; no money                         |
| `ESCROW` + `PENDING_PAYMENT` (unpaid) | Cancel only                                   | No holds yet                           |
| `ESCROW` after pay                    | **Blocked**                                   | Message → support; forfeits in Phase 3 |

UI: actions live on `/profile/orders/[id]` only (not list cards).

---

## 4. Feature flags (safe defaults)

| Setting                    | Default | Effect when off                         |
| -------------------------- | ------- | --------------------------------------- |
| `escrowEnabled`            | `false` | Accept → contact-only + chat            |
| `requestPromotion.enabled` | `false` | Promote API rejects / UI shows inactive |
| `bidLimits.enforceBidCaps` | `false` | Unlimited bids                          |
| `quota.enforceQuota`       | `false` | Unlimited OPEN views                    |

---

## 5. Suggested next order of work

1. **Staging checklist (product)**  
   Matching inbox → optional Quick → RFP pack → collateral → accept escrow → pay-initial → mark-delivered (stop before payout).

2. **Server: `GET .../orders/mine`**  
   So client contracts list is real.

3. **Phase 3 foundation**  
   Inspection decide + release/forfeit + supplier payout — required before prod `escrowEnabled`.

4. **Phase 2b Inputs**  
   Mirror product money APIs after product burn-in.

5. **Phase 2b Inputs**  
   Mirror product money APIs after product burn-in.

6. **Phase 0 EQUIPMENT**  
   Third `BusinessKind`, split machinery/tools/parts from INPUTS — see `docs/equipment-suppliers-workflow-plan.md`.

7. **Phase 2c Equipment money**  
   High-ticket escrow after INPUTS burn-in.

8. **Client polish**  
   Orders list, empty states, any copy/QA from staging.

---

## 6. Quick API map (product)

```
Phase 1
  GET  /product-supply/promotion/fees
  POST /product-supply/requests/:id/promote
  POST /product-supply/requests/:id/bid-slots
  GET  /product-supply/rfp-credits
  POST /product-supply/rfp-credits/packs

Phase 2
  GET  /product-supply/orders/:id/payment-quote
  POST /product-supply/orders/:id/pay-initial
  POST /product-supply/orders/:id/pay-final
  POST /product-supply/orders/:id/mark-delivered
  POST /me/business/product/collateral/lock
```

---

## 7. One-line status

> **Phase 1 + Phase 2a (product) are implemented on server and wired in client with existing UI; flags stay off; Phase 3 + orders list + inputs money + staging SEP are the remaining path to production escrow.**

---

## 8. Three-stack roadmap

| Stack | Kind | Scope | Plan doc | Money phase |
|-------|------|-------|----------|-------------|
| Product suppliers | `PRODUCT` | Agricultural produce | `supply-marketplace-contract-plan.md` | 2a (implemented, gated) |
| Inputs suppliers | `INPUTS` | Consumables (کود، بذر، سم، …) | `inputs-suppliers-workflow-plan.md` | 2b |
| Equipment suppliers | `EQUIPMENT` | Machinery, tools, parts, rental, service | `equipment-suppliers-workflow-plan.md` | 2c |

All three share: parent `business_profiles`, supply request/bid/order pattern, trust levels, conversations on accept, Phase 0 contact-only default.
