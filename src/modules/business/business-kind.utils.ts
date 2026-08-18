import type { BUSINESS_KINDS } from "@/config/schema/enums";

export type BusinessKind = (typeof BUSINESS_KINDS)[number];

export const businessTypeSlugForKind = (kind: BusinessKind): "supplier" | "drone" | "combine" | "inputs" => {
  if (kind === "DRONE") return "drone";
  if (kind === "COMBINE") return "combine";
  if (kind === "INPUTS") return "inputs";
  return "supplier";
};

export const equipmentCapabilitiesForKind = (kind: BusinessKind): Array<"DRONE" | "COMBINE"> => {
  if (kind === "DRONE") return ["DRONE"];
  if (kind === "COMBINE") return ["COMBINE"];
  return [];
};
