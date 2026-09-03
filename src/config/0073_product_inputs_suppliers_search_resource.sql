-- Align search analytics buckets with *-suppliers public routes.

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
    'product_suppliers',
    'inputs_suppliers',
    'equipment_suppliers'
  ) NOT NULL;
