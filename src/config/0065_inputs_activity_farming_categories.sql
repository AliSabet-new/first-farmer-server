-- Farming inputs activity categories for apply + listings.
ALTER TABLE `inputs_supplier_listings`
  MODIFY COLUMN `activity_category` enum(
    'CROP_PROTECTION',
    'FERTILIZER',
    'SEED',
    'SEEDLING',
    'SUBSTRATE',
    'GROWTH_REGULATOR',
    'SPECIALTY',
    'IRRIGATION',
    'GREENHOUSE',
    'MACHINERY',
    'TOOLS',
    'SPARE_PARTS'
  ) NOT NULL DEFAULT 'FERTILIZER';
