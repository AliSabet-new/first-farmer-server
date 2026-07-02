# Meydan Server

Backend API for **Meydan (میدان)** — a Persian-language B2B agricultural / fresh-produce
marketplace. The platform connects produce **owners/buyers** with **vendors** (میدان stall
holders) through several negotiation flows: a public offer catalog, load announcements with
vendor bidding, buyer preorders with vendor quotes, and out-of-market ("خارج از میدان") product
registrations.

All user-facing strings (errors, labels) are in **Persian**.

---

## Tech stack

| Concern            | Choice                                                |
| ------------------ | ----------------------------------------------------- |
| Runtime / package  | [Bun](https://bun.sh/)                                |
| Language           | TypeScript (ESNext, strict)                           |
| HTTP framework     | Express 5                                             |
| Database           | MySQL 8 (via `mysql2` pool)                           |
| ORM / migrations   | [Drizzle ORM](https://orm.drizzle.team/) + drizzle-kit |
| Validation         | [Zod](https://zod.dev/) v4                            |
| Auth               | JWT (`jose`), phone + OTP login, refresh tokens       |
| Realtime           | Socket.IO 4 (notifications)                           |
| Image processing   | `sharp` (uploads converted to WebP)                   |
| File uploads       | `multer`                                              |
| SMS                | Faraz SMS (pattern OTP) via `axios`                   |
| Serialization      | `superjson` (preserves Dates/BigInt in responses)     |
| Security           | `helmet`, `cors`, `express-rate-limit`                |
| Spreadsheets       | `xlsx` (price-rule import/export)                     |

---

## Quick start

```sh
# 1. Install dependencies
bun install

# 2. Create .env (see "Environment variables" below)
cp .env.example .env   # if present, otherwise create manually

# 3. Apply database migrations
bun run db:migrate
#   or, for incremental/pending application:
bun run db:migrate:pending

# 4. Seed reference data (provinces, cities, etc.) and catalog
bun run db:seed
bun run db:seed:catalog

# 5. Start the dev server (watch mode)
bun run dev
```

The API listens on `PORT` (default `4000`) and is served under the `/api/v1` prefix.
Static uploads are served from `/public`.

---

## npm/bun scripts

| Script                         | Purpose                                                      |
| ------------------------------ | ------------------------------------------------------------ |
| `bun run dev`                  | Start server with file watching (`src/server.ts`)            |
| `bun run start`                | Start server (no watch)                                      |
| `bun run db:generate`          | Generate a Drizzle migration from schema changes             |
| `bun run db:migrate`           | Apply migrations with drizzle-kit                            |
| `bun run db:migrate:pending`   | Apply only not-yet-applied migrations (`scripts/apply-pending-migrations.mjs`) |
| `bun run db:reset`             | Drop & recreate schema (destructive)                         |
| `bun run db:seed`              | Seed reference data (provinces/cities/units/...)             |
| `bun run db:seed:catalog`      | Seed categories / base products                              |
| `bun run db:extract:catalog`   | Extract legacy catalog into JSON                             |
| `bun run db:migrate:truck-types` / `db:ensure-truck-types` | Truck-type schema helpers        |
| `bun run templates:market-prices` | Generate the market-price spreadsheet template           |
| `bun run test`                 | Run Bun tests under `src`                                    |

---

## Environment variables

Defined/consumed in `src/common/constants/index.ts` and typed in
`src/common/types/environment.d.ts`.

| Variable | Default | Notes |
| -------- | ------- | ----- |
| `PORT` | `4000` | HTTP port |
| `NODE_ENV` | `development` | `development` \| `production` \| `test` |
| `DATABASE_HOST` / `DATABASE_PORT` / `DATABASE_USERNAME` / `DATABASE_PASSWORD` / `DATABASE_NAME` | — / `3306` / — / — / — | MySQL pool connection |
| `DATABASE_CONNECTION_LIMIT` | `20` | Pool size |
| `DATABASE_URL` | — | Used by drizzle-kit migrations |
| `JWT_SECRET` | — | Base secret (also used for access/OTP if no dedicated secret) **and required for the WebSocket gateway** |
| `JWT_ACCESS_TOKEN_SECRET` / `JWT_ACCESS_TOKEN_EXPIRES_IN` | falls back to `JWT_SECRET` / `15m` | Access token |
| `JWT_REFRESH_TOKEN_SECRET` / `JWT_REFRESH_TOKEN_EXPIRES_IN` | falls back to `JWT_SECRET` / `30d` | Refresh token |
| `JWT_OTP_SECRET` / `JWT_OTP_EXPIRES_IN` | falls back to `JWT_SECRET` / `15m` | OTP session token |
| `JWT_ALGORITHM` | `HS256` | JWT signing algorithm |
| `CLIENT_URL` | `http://localhost:3000` | Comma-separated allowed browser origins (CORS) |
| `DOMAIN` | — | Cookie domain in production |
| `FARAZ_SMS_BASE_URL` / `FARAZ_SMS_API_KEY` / `FARAZ_SMS_OTP_PATTERN_ID` / `FARAZ_SMS_NUMBER1` / `FARAZ_SMS_NUMBER2` | — | Faraz SMS OTP delivery |
| `RATE_LIMIT_WINDOW_MS` / `RATE_LIMIT_MAX` / `RATE_LIMIT_MESSAGE` | `15m` / `100` / Persian message | Global rate limiting |
| `UPLOAD_FILE_PREFIX` | `upload` | Prefix included in uploaded file names |
| `DEFAULT_CITY_ID` | `18` | Fallback city for market lookups |

> Note: OTP verification uses a max of **3** wrong attempts in the auth service; `MAX_OTP_TRY`
> (5) and `OTP_EXPIRY_MS` (2 min) are also defined as constants.

---

## Documentation map

Detailed docs live under [`docs/`](./docs):

| Document | Contents |
| -------- | -------- |
| [`docs/architecture.md`](./docs/architecture.md) | Project structure, request lifecycle, core infrastructure, auth, errors, uploads, realtime gateway, conventions |
| [`docs/data-model.md`](./docs/data-model.md) | Full database schema — every table, column, relationship, and enum |
| [`docs/api-reference.md`](./docs/api-reference.md) | Every HTTP endpoint (public, vendor, admin) and the Socket.IO events |
| [`docs/domain-workflows.md`](./docs/domain-workflows.md) | Business flows and state machines (offers, load-announcement bidding, preorder quoting, owner products, orders) |
| [`docs/orders-api.md`](./docs/orders-api.md) | Focused notes on the orders / owner endpoints |
| [`docs/load-announcement-bids-api.md`](./docs/load-announcement-bids-api.md) | Focused notes on load-announcement bidding |
| [`project-standards.md`](./project-standards.md) | Import & module conventions (note: predates the Drizzle migration; see architecture doc for current truth) |

---

## High-level architecture

```
HTTP request
  → Express app (helmet/cors/json/cookies/morgan)
  → /api/v1 + global rate limit
  → rootRouter (src/routes.ts) → module router
  → validate(zod) middleware → authenticate/authorization (where required)
  → controller (catchAsync) → service (business logic, Drizzle queries)
  → ApiResponse.success(...) (superjson-serialized envelope)
  → globalErrorHandler (last middleware) on throw
```

The codebase is **modular**: each feature under `src/modules/<name>/` is self-contained with
`*.routes.ts`, `*.controller.ts`, `*.service.ts`, `*.dto.ts`, and `index.ts`. Shared
infrastructure lives in `src/core/` (auth, errors, middlewares, JWT, DB service, event emitter)
and `src/common/` (constants, error catalog, utilities). The database schema and migrations live
in `src/config/`.

See [`docs/architecture.md`](./docs/architecture.md) for the full breakdown.

---

## License

Released under the **MIT License**. This repository originated from a Bun/TypeScript/Express
base template; attribution to the original template author is retained per the MIT terms.
