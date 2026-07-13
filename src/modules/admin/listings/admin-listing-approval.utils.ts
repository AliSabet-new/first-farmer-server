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
