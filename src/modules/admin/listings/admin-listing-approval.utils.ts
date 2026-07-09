import type { APPROVAL_STATUSES } from "@/config/schema/enums";

type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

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
