import type { BUSINESS_KINDS } from "@/config/schema/enums";

export type BusinessKind = (typeof BUSINESS_KINDS)[number];

export const businessTypeSlugForKind = (kind: BusinessKind): "supplier" | "drone" | "combine" => {
  if (kind === "DRONE") return "drone";
  if (kind === "COMBINE") return "combine";
  return "supplier";
};

export const equipmentCapabilitiesForKind = (kind: BusinessKind): Array<"DRONE" | "COMBINE"> => {
  if (kind === "DRONE") return ["DRONE"];
  if (kind === "COMBINE") return ["COMBINE"];
  return [];
};
