import { z } from "zod";

const parseKeptMediaIds = (value: unknown) => {
  if (value === undefined || value === null || value === "") return undefined;
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : undefined;
    } catch {
      return undefined;
    }
  }
  return undefined;
};

export const keptMediaIdsField = z.preprocess(
  parseKeptMediaIds,
  z.array(z.coerce.number().int().positive()).optional(),
);
