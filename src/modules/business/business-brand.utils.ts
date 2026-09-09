import { sql } from "drizzle-orm";

import {
  equipmentBusinessProfiles,
  inputsBusinessProfiles,
  productBusinessProfiles,
} from "@/config";

/** Display name from goods supplier child stacks. */
export const coalesceChildBusinessName = sql<string | null>`COALESCE(
  NULLIF(${productBusinessProfiles.name}, ''),
  NULLIF(${inputsBusinessProfiles.name}, ''),
  NULLIF(${equipmentBusinessProfiles.name}, '')
)`;

/** Logo path from goods supplier child stacks. */
export const coalesceChildBusinessLogoPath = sql<string | null>`COALESCE(
  NULLIF(${productBusinessProfiles.logoPath}, ''),
  NULLIF(${inputsBusinessProfiles.logoPath}, ''),
  NULLIF(${equipmentBusinessProfiles.logoPath}, '')
)`;

export const pickChildBrand = <
  T extends { name?: string | null; logoPath?: string | null; description?: string | null },
>(
  children: { product?: T | null; inputs?: T | null; equipment?: T | null; service?: T | null },
  preferred?: "PRODUCT" | "INPUTS" | "EQUIPMENT" | "SERVICE",
) => {
  const ordered =
    preferred === "INPUTS"
      ? [children.inputs, children.product, children.equipment, children.service]
      : preferred === "EQUIPMENT"
        ? [children.equipment, children.product, children.inputs, children.service]
        : preferred === "SERVICE"
          ? [children.service, children.product, children.inputs, children.equipment]
          : [children.product, children.inputs, children.equipment, children.service];

  for (const child of ordered) {
    if (!child) continue;
    const name = child.name?.trim();
    if (name) {
      return {
        name,
        logoPath: child.logoPath ?? null,
        description: child.description ?? null,
      };
    }
  }

  const fallback = ordered.find(Boolean) ?? null;
  return {
    name: fallback?.name?.trim() || null,
    logoPath: fallback?.logoPath ?? null,
    description: fallback?.description ?? null,
  };
};
