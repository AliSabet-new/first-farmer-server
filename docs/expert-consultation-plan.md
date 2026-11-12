# Expert Consultation (پرسش از کارشناس) — Product & Database Plan

> **Status:** Design / planning  
> **Goal:** Let users **hire professionals** (کارشناس) to ask questions — user pays, expert earns  
> **Reuse:** Existing `wallets` / `wallet_holds` / `wallet_transactions` / `payments` / `invoices` / `conversations`  
> **Not the same as:** Field `service_providers` (drone/combine/labor jobs) or goods suppliers — this is **paid knowledge / advice**, mostly remote  
> **Last updated:** 2026-11-12

---

## 1. Vision

Farmers and buyers often need a **trusted person** (agronomist, vet-adjacent advisor, market analyst, equipment specialist) for a clear answer — not a full field job.

| Actor | Value |
|-------|--------|
| **User (asker)** | Pays a clear price → gets an answer / chat with a verified expert |
| **Expert** | Earns from answered questions / completed sessions (minus platform fee) |
| **Platform** | Takes a fee; holds user money in escrow until delivery |

**Primary product (Phase 1):** paid **async Q&A** (question → answer), with an optional private chat thread.  
**Phase 2:** timed live chat / scheduled call packs.  
**Phase 3:** subscriptions & packages.

---

## 2. How this relates to existing stacks

| Stack | Relation |
|-------|----------|
| `SERVICE_PROVIDER` + `CONSULTING` category | Field-service workflow (request → quote → job). **Do not overload** for per-question billing. |
| Supply escrow (`hold` / `release` / `forfeit` / `payout`) | **Reuse money mechanics**; new hold reason + reference type. |
| `conversations` | Reuse for Q&A chat; add context type `EXPERT_SESSION`. |
| Support `tickets` | Platform support only — not expert Q&A. |
| Admin `STAFF` permissions | New permission e.g. `expert-consultations`. |

**Recommendation:** New domain module `expert-consultation` with its own tables. Experts may later link to a `service_profiles` row, but identity + pricing live here.

---

## 3. Product rules (money)

### 3.1 Pricing models (Phase 1 = first two)

| Code | Meaning | User pays when | Expert earns when |
|------|---------|----------------|-------------------|
| `PER_QUESTION` | One question, one answer (optional follow-ups capped) | On submit (escrow hold) | After answer accepted / auto-complete |
| `CHAT_PACK` | N messages or T minutes of chat | On open session | On close / expiry with delivery |
| `LIVE_CALL` (later) | Scheduled call | On booking | After call completed |
| `PACKAGE` (later) | Bundle of questions | On purchase | Per consumed unit |

### 3.2 Escrow flow (align with supply)

```
User wallet ──hold(CONSULTATION)──► balanceHeld
                                      │
                    ┌─────────────────┼─────────────────┐
                    ▼                 ▼                 ▼
              Expert answers    User disputes     Timeout / no answer
              + accept/auto     → admin resolve   → refund user
                    │
                    ▼
         release hold → platform fee (purchase)
                      → payout remainder to expert wallet
```

- **Bonus / credit:** same rule as supply escrow — **cash only** for holds (no bonus spend on consultation escrow).
- **Platform fee:** % of session price (config in platform settings), deducted before expert payout.
- **Refunds:** release hold back to user (no payout) if unanswered / rejected / admin cancel.

### 3.3 Suggested fees (config, not hardcoded)

| Setting | Example default |
|---------|-----------------|
| `expert.platformFeePercent` | 15 |
| `expert.answerSlaHours` | 48 |
| `expert.autoCompleteHoursAfterAnswer` | 24 |
| `expert.maxFollowUpsPerQuestion` | 2 |
| `expert.minWithdrawable` | existing wallet rules |

---

## 4. Actors & lifecycle

### 4.1 Expert onboarding

1. User applies (`expert_applications`) — specialty, bio, credentials, suggested prices.  
2. Admin reviews (Shahkar / docs optional, trust level).  
3. On approve → `expert_profiles` ACTIVE + optional role flag / capability (keep `users.role` as-is or add `EXPERT` later; **capability via profile is enough for Phase 1**).  
4. Expert sets `expert_offerings` (products they sell: per-question price, chat pack, …).

### 4.2 Ask flow (PER_QUESTION)

1. User picks expert + offering → writes question (+ media).  
2. Server validates wallet balance → **hold** amount.  
3. Create `expert_sessions` (status `AWAITING_ANSWER`) + conversation.  
4. Expert answers within SLA.  
5. User accepts **or** auto-complete after N hours.  
6. Settle: fee → platform, rest → expert `payout`.  
7. Optional rating → `expert_reviews`.

### 4.3 Status machine (`expert_sessions`)

```
DRAFT → PENDING_PAYMENT → AWAITING_ANSWER → ANSWERED
                              │                │
                              │                ├─→ COMPLETED (settled)
                              │                └─→ DISPUTED → COMPLETED | REFUNDED
                              ├─→ EXPIRED (SLA) → REFUNDED
                              └─→ CANCELLED → REFUNDED
```

---

## 5. Database

### 5.1 Enums (new)

```ts
EXPERT_APPLICATION_STATUSES = PENDING | APPROVED | REJECTED | WITHDRAWN
EXPERT_PROFILE_STATUSES = ACTIVE | INACTIVE | SUSPENDED
EXPERT_OFFERING_KINDS = PER_QUESTION | CHAT_PACK | LIVE_CALL | PACKAGE
EXPERT_SESSION_STATUSES =
  DRAFT | PENDING_PAYMENT | AWAITING_ANSWER | ANSWERED |
  COMPLETED | DISPUTED | EXPIRED | CANCELLED | REFUNDED
EXPERT_SETTLEMENT_STATUSES = NONE | HELD | SETTLED | REFUNDED | FAILED
EXPERT_MEDIA_KINDS = IMAGE | DOCUMENT | AUDIO | VIDEO

// Extend existing:
WALLET_HOLD_REASONS += CONSULTATION
GATEWAY_PAYMENT_PURPOSES += EXPERT_SESSION_TOPUP  // optional: pay + hold in one gateway flow
CONVERSATION_CONTEXT_TYPES += EXPERT_SESSION
WALLET_HOLD / tx referenceType += EXPERT_SESSION
```

### 5.2 ER overview

```mermaid
erDiagram
  users ||--o{ expert_applications : applies
  users ||--o| expert_profiles : owns
  expert_profiles ||--o{ expert_offerings : sells
  expert_profiles ||--o{ expert_specialty_links : tagged
  expert_specialties ||--o{ expert_specialty_links : category
  users ||--o{ expert_sessions : asks
  expert_profiles ||--o{ expert_sessions : answers
  expert_offerings ||--o{ expert_sessions : priced_by
  expert_sessions ||--o{ expert_session_messages : thread_mirror_optional
  expert_sessions ||--o{ expert_session_media : attachments
  expert_sessions ||--o| expert_reviews : rated
  expert_sessions }o--|| wallet_holds : escrow
  expert_profiles ||--o{ expert_payout_ledgers : earnings
```

### 5.3 Tables

#### `expert_specialties` (catalog)

| Column | Type | Notes |
|--------|------|--------|
| id | bigint PK | |
| slug | varchar(64) UK | e.g. `agronomy`, `greenhouse`, `livestock`, `market` |
| label_fa | varchar(120) | |
| sort_order | int | |
| is_active | bool | |
| timestamps + deleted_at | | |

#### `expert_applications`

| Column | Type | Notes |
|--------|------|--------|
| id | bigint PK | |
| user_id | FK → users | applicant |
| status | enum | |
| display_name | varchar | public name |
| bio | text | |
| credentials_json | json | education, licenses |
| national_id | varchar nullable | if verification required |
| proposed_per_question_price | decimal(14,2) | |
| admin_note | text | |
| reviewed_by_user_id | FK users nullable | |
| reviewed_at | timestamp | |
| timestamps + deleted_at | | |

Indexes: `(status, created_at)`, `(user_id, deleted_at)`.

#### `expert_profiles`

| Column | Type | Notes |
|--------|------|--------|
| id | bigint PK | |
| user_id | FK → users UK | one active expert identity per user |
| status | enum | |
| slug | varchar UK | public URL |
| display_name | varchar | |
| headline | varchar | short pitch |
| bio | text | |
| avatar_path | varchar | |
| trust_level | tinyint | 0–2 lite trust |
| rating_avg | decimal(3,2) | denormalized |
| rating_count | int | |
| answered_count | int | |
| response_minutes_avg | int nullable | |
| is_accepting_questions | bool | expert toggle |
| platform_fee_percent_override | decimal(5,2) nullable | rare VIP deals |
| timestamps + deleted_at | | |

#### `expert_specialty_links`

| Column | Type | Notes |
|--------|------|--------|
| expert_id | FK → expert_profiles | |
| specialty_id | FK → expert_specialties | |
| PK (expert_id, specialty_id) | | |

#### `expert_offerings` (what the expert sells)

| Column | Type | Notes |
|--------|------|--------|
| id | bigint PK | |
| expert_id | FK → expert_profiles | |
| kind | enum | PER_QUESTION, CHAT_PACK, … |
| title | varchar | |
| description | text | |
| price | decimal(14,2) | toman |
| currency | char(3) | `IRR` |
| included_follow_ups | int | default 0–2 for PER_QUESTION |
| chat_message_limit | int nullable | for CHAT_PACK |
| chat_duration_minutes | int nullable | for CHAT_PACK / LIVE |
| sla_hours | int | answer deadline |
| is_active | bool | |
| sort_order | int | |
| timestamps + deleted_at | | |

Index: `(expert_id, is_active, kind)`.

#### `expert_sessions` (one paid engagement)

| Column | Type | Notes |
|--------|------|--------|
| id | bigint PK | |
| public_id | char(26) UK | ULID/UUID for URLs |
| asker_user_id | FK → users | |
| expert_id | FK → expert_profiles | |
| offering_id | FK → expert_offerings | snapshot source |
| status | enum | |
| settlement_status | enum | |
| kind | enum | copy of offering.kind at purchase |
| title | varchar | short subject |
| question_body | text | |
| answer_body | text nullable | Phase 1 primary answer |
| answered_at | timestamp nullable | |
| price_amount | decimal(14,2) | locked at purchase |
| platform_fee_amount | decimal(14,2) | computed at settle |
| expert_earn_amount | decimal(14,2) | price − fee |
| currency | char(3) | |
| follow_ups_remaining | int | |
| sla_deadline_at | timestamp | |
| auto_complete_at | timestamp nullable | |
| wallet_hold_id | FK → wallet_holds nullable | |
| conversation_id | FK → conversations nullable | |
| cancelled_by_user_id | FK users nullable | |
| cancel_reason | varchar | |
| dispute_reason | text | |
| completed_at | timestamp | |
| timestamps + deleted_at | | |

Indexes:  
`(asker_user_id, created_at)`, `(expert_id, status, created_at)`, `(status, sla_deadline_at)`, `(wallet_hold_id)`.

#### `expert_session_media`

| Column | Type | Notes |
|--------|------|--------|
| id | bigint PK | |
| session_id | FK → expert_sessions CASCADE | |
| uploader_user_id | FK → users | |
| kind | enum | |
| path | varchar | |
| sort_order | int | |
| created_at | | |

#### `expert_session_events` (audit / timeline)

| Column | Type | Notes |
|--------|------|--------|
| id | bigint PK | |
| session_id | FK | |
| actor_user_id | FK nullable | |
| event_type | varchar | CREATED, HELD, ANSWERED, ACCEPTED, REFUNDED, … |
| payload_json | json | |
| created_at | | |

#### `expert_reviews`

| Column | Type | Notes |
|--------|------|--------|
| id | bigint PK | |
| session_id | FK UK | one review per session |
| expert_id | FK | |
| asker_user_id | FK | |
| rating | tinyint 1–5 | |
| body | text | |
| is_public | bool | |
| timestamps + deleted_at | | |

#### `expert_payout_ledgers` (expert earnings history)

| Column | Type | Notes |
|--------|------|--------|
| id | bigint PK | |
| expert_id | FK | |
| session_id | FK UK | |
| gross_amount | decimal | session price |
| fee_amount | decimal | |
| net_amount | decimal | credited to wallet |
| wallet_transaction_id | FK nullable | PAYOUT tx |
| created_at | | |

> Expert withdraws to bank later via existing wallet withdraw flows (if any) or admin payout — out of scope for Phase 1 beyond wallet credit.

### 5.4 Optional: message mirror

Prefer **`conversations` + `conversation_messages`** with `contextType = EXPERT_SESSION`, `contextId = expert_sessions.id`.  
Only add `expert_session_messages` if you need consultation-specific message kinds (structured answer cards) that do not fit chat.

---

## 6. Wallet / payment integration

### 6.1 Hold

```ts
wallet.hold({
  userId: askerId,
  amount: session.price_amount,
  reason: "CONSULTATION",
  referenceType: "EXPERT_SESSION",
  referenceId: session.id,
});
```

### 6.2 Settle (happy path)

1. `releaseHold(holdId)` → cash returns to asker spendable balance briefly, **or** preferred: atomic `forfeitHold` to platform then `payout` expert — **pick one pattern and stick to it**.  
2. **Recommended (clear books):**  
   - `forfeitHold` → platform receives full held amount into platform accounting (or system wallet), **then**  
   - `payout(net)` to expert user wallet,  
   - record `invoice` / `expert_payout_ledgers`,  
   - platform fee remains as platform revenue (admin billing report).  

Alternative (simpler if no system wallet):  
- release hold to user → immediate `purchase(fee)` + `purchase`/`payout` net to expert in one DB transaction (same style as supply final settlement).

### 6.3 Gateway (optional)

If asker balance is insufficient: create `payments` with purpose `EXPERT_SESSION_TOPUP` (or generic `WALLET_TOPUP` then retry hold). Prefer **top-up wallet first**, then hold — fewer fulfillment edge cases.

---

## 7. API surface (draft)

| Method | Path | Who |
|--------|------|-----|
| GET | `/experts` | public browse (filters: specialty, price, rating) |
| GET | `/experts/:slug` | public profile + offerings |
| POST | `/experts/apply` | user |
| GET/PATCH | `/experts/me` | expert |
| POST | `/experts/me/offerings` | expert |
| POST | `/expert-sessions` | asker — create + hold |
| GET | `/expert-sessions/mine` | asker |
| GET | `/expert-sessions/inbox` | expert |
| GET | `/expert-sessions/:id` | party |
| POST | `/expert-sessions/:id/answer` | expert |
| POST | `/expert-sessions/:id/accept` | asker — settle |
| POST | `/expert-sessions/:id/dispute` | asker |
| POST | `/expert-sessions/:id/cancel` | rules-based |
| POST | `/expert-sessions/:id/review` | asker |
| Admin | `/admin/expert-applications` | STAFF permission |
| Admin | `/admin/expert-sessions` | disputes / force refund |

Cron: expire SLA → refund; auto-complete answered sessions → settle.

---

## 8. Client screens (draft)

| Route | Purpose |
|-------|---------|
| `/experts` | Directory |
| `/experts/[slug]` | Profile + buy CTA |
| `/experts/apply` | Onboarding |
| `/experts/me` | Expert dashboard (inbox, earnings, offerings) |
| `/expert-sessions/[id]` | Question thread / answer UI |
| Admin | Applications, sessions, disputes |

---

## 9. Phased rollout

### Phase A — MVP (ship first)

- Tables above (minus LIVE_CALL/PACKAGE usage)  
- Apply → approve → profile + `PER_QUESTION` offering  
- Create session + wallet hold  
- Answer → accept / auto-complete → settle + ledger  
- Browse + ratings  
- Admin approve applications + force refund  
- Conversation thread linked  

### Phase B

- `CHAT_PACK`  
- Follow-up messages counting  
- Push / SMS on new question & answer  
- Expert analytics (response time, earnings chart)  

### Phase C

- Live call booking + calendar  
- Packages / subscriptions  
- Featured experts (paid boost)  
- Link to `service_profiles` for hybrid field+advice pros  

---

## 10. Admin permission

Add catalog permission slug: `expert-consultations`  
Department: e.g. **پشتیبانی و نظارت** or new **کارشناسان**.  
Gates: applications, sessions, disputes.

---

## 11. Risks & decisions (locked defaults)

| Topic | Default decision |
|-------|------------------|
| Separate from service_providers? | **Yes** — new tables |
| Role `EXPERT` on users? | **No in Phase A** — `expert_profiles` is the gate |
| Who can ask? | Any logged-in non-banned user with wallet cash |
| Unanswered SLA | Auto **REFUNDED** |
| Answer quality dispute | Admin-only resolve → refund or force complete |
| Media | Images + PDF in Phase A |
| Multi-expert marketplace bid | **Out of scope** — user picks expert |

---

## 12. Implementation checklist

- [ ] Migration: enums + tables in §5  
- [ ] Extend wallet hold reason `CONSULTATION` + reference type  
- [ ] Module `src/modules/expert-consultation/` (dto, service, routes)  
- [ ] Settlement service (transactional hold → fee → payout)  
- [ ] Cron jobs: SLA expire, auto-complete  
- [ ] Conversation context `EXPERT_SESSION`  
- [ ] Client directory + session UI  
- [ ] Admin applications + disputes  
- [ ] Permission seed `expert-consultations`  
- [ ] Metrics: GMV, take rate, answer SLA %, expert earnings  

---

## 13. Success metrics

| Metric | Target (first 90 days) |
|--------|-------------------------|
| Paid sessions / week | Growing WoW |
| Answered within SLA | ≥ 85% |
| Refund rate | &lt; 10% |
| Repeat ask rate | ≥ 20% |
| Expert payout latency | Instant to wallet on complete |

---

## 14. Glossary

| Term | Meaning |
|------|---------|
| Expert | Verified professional selling advice |
| Offering | Priced product (per question, pack, …) |
| Session | One paid engagement instance |
| Hold | Escrowed user cash until settle/refund |
| Platform fee | Platform take from session price |
| Payout | Net credit to expert wallet |
