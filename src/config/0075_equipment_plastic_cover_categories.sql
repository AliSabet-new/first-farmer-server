-- Rename semantics for PLASTIC_PIPES stays on same enum value; add plastic cover categories.
ALTER TABLE `equipment_supplier_listings`
  MODIFY COLUMN `activity_category` enum(
    'PLASTIC_PIPES',
    'IRRIGATION_PUMPS',
    'VALVES_FITTINGS',
    'DRIP_SPRINKLER',
    'IRRIGATION_CONTROL',
    'TRACTOR',
    'TRACTOR_IMPLEMENTS',
    'SPRAYER',
    'HARVESTER',
    'PROCESSING_LINE',
    'GREENHOUSE_STRUCTURE',
    'GREENHOUSE_EQUIPMENT',
    'NET_SHADE',
    'GREENHOUSE_NYLON',
    'COVERING_FILM',
    'MULCH_FILM',
    'HAND_TOOLS',
    'SPARE_PARTS',
    'TIRES_TRACKS',
    'STORAGE_SILO',
    'SPECIALTY'
  ) NOT NULL DEFAULT 'SPECIALTY';
