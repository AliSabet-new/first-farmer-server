# نبض بازار (Market Pulse / Compare) — Deferred roadmap

> **Status:** Parked on purpose (2026-10-29).  
> **Code lives on:** `feature/market-pulse` (server + client).  
> **`master` restored to:** last state with **سفارش‌ها (orders)** on the bottom nav — *before* Compare replaced that tab.

This file is the single resume guide: product idea, what was built, hard rules, and what to do next when you pick the feature up again.

---

## 1. Why this feature exists

Farmers and buyers in اول کشاورز search for two very different things:

1. **میدان reference prices** for tracked commodities (سیب، گوجه، گندم، …) — official hub observations.
2. **Marketplace needs** that are *not* hub items — بذر، کود، سم، آبیاری، تراکتور، rental ads, supplier catalogs, etc.

**Problem we set out to solve:** one search box that does not dump the user into a multi-tab “explore everything” page, does not invent fake میدان prices for inputs/equipment, and still feels smart.

**One-sentence product:**

> User types **one** query. Either they land on **real میدان pulse**, or they are sent to **one native feed** with a short system judgment — never fake hub prices, never an explore dump.

| Role | Owns |
| --- | --- |
| **Compare / نبض بازار** | Router + judge (“where?” + “what’s best here?”) |
| **Native feeds** | Full browse (`/products`, `/ads`, suppliers, …) |

---

## 2. Product rules (do not break when resuming)

1. **Real hub items only** for the pulse page — no invented میدان min/max/avg for بذر/کود/equipment.
2. **One primary destination** after resolve (clarify asks at most once, then one feed).
3. **Feeds own browsing** — Compare owns routing + short judgment only.
4. **High-confidence routing stays one-tap** — no unnecessary confirmation.
5. **Deterministic hot path** — no LLM in Resolve by default.
6. **Honest recommendations** — fewer strong strip cards beat three weak padded ones.
7. Bottom-nav placement is a **product decision** (this pause restored **orders**; when shipping again, decide tab vs entry from home/search).

---

## 3. User journey (target UX)

```text
/compare  (home)
   │  type / submit q
   ▼
GET /api/v1/compare/resolve?q=…
   │
   ├─ pulse      → /compare/{trackedItemId}     (میدان overview)
   ├─ picker     → /compare/search?q=…          (pick which hub item)
   ├─ handoff    → /{feed}?search=q&from=compare
   ├─ clarify    → stay on home/search, 2 lane chips
   └─ empty      → hint + links to feeds
```

After **handoff**, the feed should show:

1. Search already filled (erasable; clear must not revive stale debounce / `from=compare`).
2. **پیشنهاد سیستم** strip — judgment + 0–3 strong picks + «رصد کن».
3. Normal feed below (primary).

Legacy `/compare/explore` should only re-resolve and redirect (no multi-bucket explore UI).

---

## 4. Surfaces that were built

| Surface | Path | Purpose |
| --- | --- | --- |
| Home | `/compare` | Search, hub suggestions, recent, نبض امروز movers, clarify chips |
| Pulse | `/compare/[trackedItemId]` | Hub prices + in-band product offers; hub watchlist |
| Picker | `/compare/search?q=` | Multiple hub commodities for same q |
| Clarify | home / search | Two lane chips when routing is unsure |
| Tray | `/compare/tray` | Multi-offer compare selection |
| Feeds + strip | products / ads / suppliers | `from=compare` → handoff strip |

**Nav note:** Original ship replaced bottom-nav **سفارش‌ها** with **نبض بازار**. That is reverted on `master`. When re-shipping, choose consciously (dedicated tab vs soft entry).

---

## 5. API map (server)

Base: `/api/v1/compare`

| Method | Path | Auth | Job |
| --- | --- | --- | --- |
| GET | `/home` | no | Movers + specials |
| GET | `/search?q=` | no | Hub commodity hits |
| GET | `/resolve?q=` | no | Decision brain → destination |
| GET | `/overview?trackedItemId=` | no | Pulse page payload |
| GET | `/marketplace?q=` | no | Single-lane marketplace guide |
| GET | `/handoff-insights?q=&lane=` | no | Strip judgment + ≤3 recs |
| CRUD | `/watchlist` | yes | Hub price alerts |
| CRUD | `/query-watchlist` | yes | Free-text query watch |

Related: migration `0113_market_pulse_query_watchlist.sql`, crons for hub alerts + query watch.

---

## 6. Resolve brain (what “smart” means)

### Hub first
- 1 hub hit → `pulse`
- >1 → `picker`
- 0 → marketplace scoring

### Shared normalization (`compare.normalize.ts`)
- ی/ي، ک/ك, half-space, punctuation, Arabic/Persian digits
- Narrow ag synonyms (بذری→بذر, سموم→سم, …)
- Keep original `q` for display/URLs; normalize for matching

### Intent (boost only, not hard override)
- `inputs` / `equipment` / `general` from keywords
- Full boost only when lane also has relevance evidence

### Scorer v2 (`SCORER_VERSION = "v2"`)
Relevance-first order:

1. Exact / contains title match  
2. Priced / active quality  
3. Catalog specificity (suppliers)  
4. Freshness  
5. Trust  
6. Hit volume (supporting only)

Also: probe failures marked `unavailable` (≠ empty); soften confidence when probes fail; trust-only suppliers capped so they cannot beat exact priced products.

### Offline eval
- Fixture: `src/modules/compare/fixtures/resolve-eval.v1.json`
- Tests: `bun run test` / `bun run test:compare-eval`
- Metrics: route accuracy, clarify rate, false-handoff, hub false-positive (must stay 0 for non-hub)

---

## 7. Strip + price honesty

- Cap **3**, do **not** pad; 0–1 strong cards OK.
- Closest-to-avg only when fair unit avg is reliable (`MIN_PRICED_FOR_AVG`).
- Never promote unverified suppliers as verified.
- Reasons only with evidence.
- Fair unit avg: KG / PACK / COUNT, outlier-aware; omit weak avg claims rather than inventing benchmarks.

---

## 8. Watchlists (two kinds)

| Kind | Watches | Trigger idea |
| --- | --- | --- |
| Hub watchlist | Tracked میدان item | Meaningful reference-price change |
| Query watchlist | Free-text + lane | Fresher relevant match in that lane |

Deferred hardening (Phase D): relevance thresholds, cooldowns, pause/edit UX, dedupe, rate limits.

---

## 9. What was completed vs parked

### Done on `feature/market-pulse` (Phases A–C quality + earlier ship)

- Resolve destinations + client routing  
- Pulse / picker / handoff / clarify / empty  
- Scorer v2 + normalize + eval harness  
- Handoff strip quality bar  
- Hub + query watchlist APIs/crons (v1)  
- Explore removed as destination (redirect-only)  
- Docs drafts under local `docs/` (gitignored on server) + this file  

### Explicitly later (Phases D–E)

- Query-watch relevance thresholds, cooldowns, pause/edit UX  
- Full funnel analytics / dashboard  
- Price-history expansion, monetization, semantic retrieval  
- Optional LLM assist **off** the hot path only  
- Nav re-entry decision (orders vs Compare tab vs other)

---

## 10. How to resume development

### Checkout the parked work

```bash
# server repo
git fetch origin
git checkout feature/market-pulse

# client repo
git fetch origin
git checkout feature/market-pulse
```

### Re-read before coding

1. This file (`MARKET_PULSE_DEFERRED.md`)  
2. On the feature branch: `docs/COMPARE_HOW_IT_WORKS.md` (if present locally; often gitignored)  
3. Eval: `bun run test:compare-eval` on server  
4. Migration: ensure `0113_market_pulse_query_watchlist` applied in environments that need query watch  

### Suggested re-ship checklist

- [ ] Decide bottom-nav: keep **orders**, or replace again, or add Compare elsewhere  
- [ ] Merge `feature/market-pulse` → working branch; fix conflicts with post-pause `master`  
- [ ] Re-run eval; bump `SCORER_VERSION` if weights change  
- [ ] Smoke: hub pulse, picker, inputs handoff, clarify, empty, strip clear-search  
- [ ] Confirm no fake میدان prices for non-hub queries  
- [ ] Only then tackle Phase D (alerts UX) / E (history & monetization)

---

## 11. Branch / revert record (2026-10-29)

| Repo folder | Feature branch tip (parked) | `master` reset to (orders on nav) |
| --- | --- | --- |
| `server` | Market Pulse APIs + quality A–C (`7fda291` lineage) | `ae73332` — *expose capacity period labels…* (parent of first Compare API commit) |
| `client` | Compare UI + handoff strip (`97b10dc` lineage) | `ef6f940` — *clarify supplier listing meta…* (parent of “add نبض بازار compare tab”) |

First Compare commits that introduced the feature:

- Server: `b747204` — *add Market Pulse compare APIs…*  
- Client: `e1e7191` — *add نبض بازار compare tab…* (replaced orders tab)

---

## 12. Design intent (short)

You wanted نبض بازار to feel like a **trusted market guide**, not a second classifieds site:

- Hub truth for commodities that have میدان data.  
- Honest handoff for everything else.  
- Measurable routing (eval set) before more growth features.  
- Strip that **admits weakness** instead of faking confidence.  
- Watchlists that notify on **meaningful** change, not keyword noise.

When you return, protect that intent first; features second.

---

*Parked with love for later. Resume from `feature/market-pulse`.*
