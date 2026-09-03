-- Add equipment_suppliers search analytics bucket (replaces unused tajhizat label).

ALTER TABLE `search_events`
  MODIFY `resource` enum(
    'listings',
    'classified',
    'owner_product',
    'feed',
    'articles',
    'market_prices',
    'suppliers',
    'inputs',
    'equipment_suppliers'
  ) NOT NULL;
