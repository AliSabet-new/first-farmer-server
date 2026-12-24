import { z } from "zod";

export const EntryChannelBody = z.object({
  channel: z.enum(["app", "web"]),
  path: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .refine((value) => value.startsWith("/"), "مسیر باید با / شروع شود"),
});

export type EntryChannelBodyType = z.infer<typeof EntryChannelBody>;
