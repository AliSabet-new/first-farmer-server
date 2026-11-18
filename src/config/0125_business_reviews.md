# 0125 — Business storefront reviews

Adds `BUSINESS` to `listing_reviews.entity_type` so supplier storefront pages can list/create reviews against `business_profiles.id`.

Apply SQL: [`0125_business_reviews.sql`](./0125_business_reviews.sql)

Public API:

- `GET /api/v1/businesses/:businessId/reviews`
- `POST /api/v1/businesses/:businessId/reviews` (auth required; pending admin approval)
