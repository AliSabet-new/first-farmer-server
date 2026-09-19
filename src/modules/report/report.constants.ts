import { reports } from "@/config";

export const REPORT_LIST_SELECT = {
  id: reports.id,
  reporterUserId: reports.reporterUserId,
  entityType: reports.entityType,
  entityId: reports.entityId,
  entityKind: reports.entityKind,
  description: reports.description,
  status: reports.status,
  createdAt: reports.createdAt,
  updatedAt: reports.updatedAt,
};

export const REPORT_DETAIL_SELECT = { ...REPORT_LIST_SELECT };
