# 0123 — Greenhouse nursery lot fields

Adds on `greenhouse_inventory_items`:

- `container_label` — tray/pot label (e.g. سینی ۷۲)
- `min_order_qty` — minimum order quantity
- `substrate` — growing media override per lot

Related specialty payload fields (JSON, no migration): `defaultSubstrate`, `orderNotes`, `contactHours`.

Full changelog (client + server): see `docs/greenhouse-forms-changes.md` on the client repo (`green-house` branch).

Apply SQL: [`0123_greenhouse_nursery_fields.sql`](./0123_greenhouse_nursery_fields.sql)
