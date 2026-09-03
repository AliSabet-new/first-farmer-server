import type { APPROVAL_STATUSES, STATUSES } from "@/config/schema/enums";

type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];
type ListingStatus = (typeof STATUSES)[number];

export function resolveApprovalRejectReasonPatch(
  approvalStatus: ApprovalStatus | undefined,
  approvalRejectReason: string | null | undefined,
): string | null | undefined {
  if (approvalStatus === "REJECTED") {
    return approvalRejectReason?.trim() || null;
  }
  if (approvalStatus === "APPROVED" || approvalStatus === "PENDING") {
    return null;
  }
  return undefined;
}

/**
 * Public /ads and /products feeds require status=ACTIVE.
 * On admin approve, default to ACTIVE unless the request sets status explicitly.
 */
export function resolveApprovalStatusPatch(
  approvalStatus: ApprovalStatus | undefined,
  status: ListingStatus | undefined,
): ListingStatus | undefined {
  if (status !== undefined) return status;
  if (approvalStatus === "APPROVED") return "ACTIVE";
  return undefined;
}

/**
 * Admin edit form sends `publishedAt: null` when the datetime field is empty.
 * That used to skip auto-stamp (`=== undefined` only) and wipe the column, so
 * approved listings never passed `listingVisibilityWhere` (NULL >= date is false).
 *
 * - First approve (no prior publishedAt) without an explicit date → stamp `now`
 * - Re-approve after edit → keep existing publishedAt (do not bump feed rank / expiry)
 * - Empty/null from the form when a date already exists → leave untouched
 * - Explicit Date → use as-is (supports scheduled publish)
 */
export function resolvePublishedAtOnApprove(input: {
  approvalStatus?: ApprovalStatus;
  publishedAt?: Date | null;
  before?: { approvalStatus: ApprovalStatus | null; publishedAt: Date | null } | null;
}): Date | null | undefined {
  const { approvalStatus, publishedAt, before } = input;

  if (publishedAt instanceof Date && !Number.isNaN(publishedAt.getTime())) {
    return publishedAt;
  }

  const approving = approvalStatus === "APPROVED";
  const missingBefore = !before?.publishedAt;

  // Only auto-stamp on true first publish — not on every PENDING → APPROVED cycle.
  if (approving && (publishedAt === undefined || publishedAt === null) && missingBefore) {
    return new Date();
  }

  // Form cleared the field — do not wipe an existing publishedAt.
  if (publishedAt === null && before?.publishedAt) {
    return undefined;
  }

  return publishedAt;
}
