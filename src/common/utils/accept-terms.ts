import { z } from "zod";

const ACCEPT_TERMS_MESSAGE = "پذیرش قوانین و مقررات الزامی است.";

const acceptTermsValue = z.union([
  z.literal(true),
  z.literal("true"),
  z.literal("1"),
  z.coerce.number().refine((value) => value === 1, ACCEPT_TERMS_MESSAGE),
]);

type AcceptTermsInput = {
  acceptTerms?: unknown;
  accept_terms?: unknown;
};

/** Validate acceptTerms / accept_terms on multipart or JSON bodies. */
export function refineAcceptTerms(data: AcceptTermsInput, ctx: z.RefinementCtx) {
  const raw = data.acceptTerms ?? data.accept_terms;
  if (raw === undefined || !acceptTermsValue.safeParse(raw).success) {
    ctx.addIssue({ code: "custom", message: ACCEPT_TERMS_MESSAGE, path: ["acceptTerms"] });
  }
}

/** Drop acceptTerms fields after validation (not stored in DB). */
export function stripAcceptTermsFields<T extends AcceptTermsInput>(data: T) {
  const { acceptTerms: _a, accept_terms: _b, ...rest } = data;
  return rest;
}

export const acceptTermsFieldShape = {
  acceptTerms: z.unknown().optional(),
  accept_terms: z.unknown().optional(),
};
