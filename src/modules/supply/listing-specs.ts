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
