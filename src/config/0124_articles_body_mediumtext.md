# 0124 — Articles body MEDIUMTEXT

Raises `articles.body` from `TEXT` (~64KB) to `MEDIUMTEXT` (~16MB) so long magazine HTML can save.

API validation max is now 1,000,000 characters; Express JSON/urlencoded limit is 5MB.

Apply SQL: [`0124_articles_body_mediumtext.sql`](./0124_articles_body_mediumtext.sql)
