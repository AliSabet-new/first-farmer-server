# Legacy ensure-* scripts (archived)

These scripts were one-off DDL/data patches used before schema changes
were always shipped as numbered migrations in `src/config/` + `_journal.json`.

**Do not use these for new work.** They caused production schema drift
(code deployed without columns → 502 / `ER_BAD_FIELD_ERROR`).

## Replacement

| Old ensure script | Journal migration |
|-------------------|-------------------|
| `ensure-supply-request-side-delete.ts` | `0054_supply_request_side_delete.sql` |
| `ensure-supply-bid-unit.ts` | `0055_supply_bid_unit.sql` |
| `ensure-supply-bid-media.ts` | `0056_supply_bid_media.sql` |
| `ensure-tag-display-style.ts` | `0021_tag_display_style.sql` (already) |
| `ensure-video-mp4-column.ts` | in `0000_*` / videos setup |
| `ensure-user-ban-columns.ts` | in `0000_*` |
| `ensure-listing-reject-reason.ts` | in `0000_*` |

Data-only scripts in this folder (auto-approve articles, unify kind, etc.)
are historical; prefer a one-shot SQL migration if you need them again.

## Deploy rule

```bash
bun db:migrate
pm2 restart meydan-api
```

Never ship app code that references new columns without a journal migration
in the same release.
