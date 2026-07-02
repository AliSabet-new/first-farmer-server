import { z } from "zod";

export const AdminIntIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});
