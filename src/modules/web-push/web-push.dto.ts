import { z } from "zod";

const subscriptionKeys = z.object({
  p256dh: z.string().trim().min(1).max(255),
  auth: z.string().trim().min(1).max(255),
});

const endpoint = z
  .string()
  .trim()
  .max(512)
  .refine((value) => value.startsWith("https://"), "آدرس اشتراک نامعتبر است.");

export const SaveWebPushSubscriptionSchema = z.object({
  endpoint,
  keys: subscriptionKeys,
});

export const RemoveWebPushSubscriptionSchema = z.object({
  endpoint,
});

export type SaveWebPushSubscriptionSchemaType = z.infer<typeof SaveWebPushSubscriptionSchema>;
export type RemoveWebPushSubscriptionSchemaType = z.infer<typeof RemoveWebPushSubscriptionSchema>;
