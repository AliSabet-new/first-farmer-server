import type { EquipmentActivityCategory } from "@/config/schema/enums";
import type { InputsActivityCategory } from "@/config/schema/enums";

export const INPUTS_LISTING_SPEC_KEYS: Record<InputsActivityCategory, readonly string[]> = {
  CROP_PROTECTION: ["activeIngredient", "formulation", "usageNotes"],
  FERTILIZER: ["npk", "type"],
  SEED: ["crop", "variety", "seedClass"],
  SEEDLING: ["crop", "variety"],
  SUBSTRATE: ["type", "spec"],
  GROWTH_REGULATOR: ["type", "usageNotes"],
  SPECIALTY: ["type", "spec"],
  IRRIGATION: ["systemType", "spec"],
  GREENHOUSE: ["structureType", "coverType", "size"],
  MACHINERY: ["model", "year", "hours"],
  TOOLS: ["spec"],
  SPARE_PARTS: ["partNumber", "oemCompatible"],
};

export const EQUIPMENT_LISTING_SPEC_KEYS: Record<EquipmentActivityCategory, readonly string[]> = {
  PLASTIC_PIPES: ["diameterMm", "pressureClass", "material", "lengthM"],
  IRRIGATION_PUMPS: ["flowRate", "headM", "powerHp", "phase"],
  VALVES_FITTINGS: ["type", "size", "material", "connectionType"],
  DRIP_SPRINKLER: ["emitterType", "flowLph", "spacing", "lineDiameter"],
  IRRIGATION_CONTROL: ["controlType", "zones", "automationLevel"],
  TRACTOR: ["model", "horsepower", "driveType", "year"],
  TRACTOR_IMPLEMENTS: ["implementType", "workingWidth", "compatibility", "spec"],
  SPRAYER: ["tankCapacity", "boomWidth", "nozzleType", "powerSource"],
  HARVESTER: ["model", "cropType", "capacity", "year"],
  PROCESSING_LINE: ["lineType", "capacity", "powerRequirement"],
  GREENHOUSE_STRUCTURE: ["structureType", "spanWidth", "bayLength", "coverType"],
  GREENHOUSE_EQUIPMENT: ["equipmentType", "capacity", "spec"],
  NET_SHADE: ["shadePercent", "widthM", "material", "uvRating"],
  GREENHOUSE_NYLON: ["thicknessMicron", "widthM", "lengthM", "material", "uvRating"],
  COVERING_FILM: ["thicknessMicron", "widthM", "lengthM", "material", "uvRating"],
  MULCH_FILM: ["thicknessMicron", "widthM", "lengthM", "material", "color"],
  HAND_TOOLS: ["toolType", "material", "spec"],
  SPARE_PARTS: ["partNumber", "oemCompatible", "modelFit"],
  TIRES_TRACKS: ["size", "plyRating", "treadType", "loadIndex"],
  STORAGE_SILO: ["capacityTon", "material", "diameterM", "heightM"],
  SPECIALTY: ["type", "spec"],
};

export function pickInputsListingSpecs(
  activity: InputsActivityCategory,
  specs: Record<string, unknown> | null | undefined,
): Record<string, string> {
  const keys = INPUTS_LISTING_SPEC_KEYS[activity] ?? [];
  const out: Record<string, string> = {};
  if (!specs) return out;
  for (const key of keys) {
    const value = specs[key];
    if (value == null) continue;
    const text = String(value).trim();
    if (!text) continue;
    out[key] = text.slice(0, 500);
  }
  return out;
}

export function pickEquipmentListingSpecs(
  activity: EquipmentActivityCategory,
  specs: Record<string, unknown> | null | undefined,
): Record<string, string> {
  const keys = EQUIPMENT_LISTING_SPEC_KEYS[activity] ?? [];
  const out: Record<string, string> = {};
  if (!specs) return out;
  for (const key of keys) {
    const value = specs[key];
    if (value == null) continue;
    const text = String(value).trim();
    if (!text) continue;
    out[key] = text.slice(0, 500);
  }
  return out;
}
