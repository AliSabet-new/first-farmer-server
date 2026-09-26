import type { REPORT_STATUSES } from "@/config/schema/enums";
import { notificationServiceInstance } from "@modules/notification/notification.service";

type ReportStatus = (typeof REPORT_STATUSES)[number];

const STATUS_LABEL: Record<ReportStatus, string> = {
  OPEN: "باز",
  IN_PROGRESS: "در حال بررسی",
  RESOLVED: "رسیدگی شد",
  DISMISSED: "بسته شد",
};

function titleForStatus(status: ReportStatus) {
  if (status === "RESOLVED") return "گزارش شما رسیدگی شد";
  if (status === "DISMISSED") return "گزارش شما بسته شد";
  if (status === "IN_PROGRESS") return "گزارش شما در حال بررسی است";
  return "وضعیت گزارش شما به‌روز شد";
}

function messageForStatus(reportId: number, status: ReportStatus) {
  if (status === "RESOLVED") {
    return `گزارش شما (#${reportId}) بررسی و رسیدگی شد. از همکاری شما سپاسگزاریم.`;
  }
  if (status === "DISMISSED") {
    return `گزارش شما (#${reportId}) پس از بررسی بسته شد.`;
  }
  if (status === "IN_PROGRESS") {
    return `گزارش شما (#${reportId}) در حال بررسی توسط پشتیبانی است.`;
  }
  return `وضعیت گزارش شما (#${reportId}) به «${STATUS_LABEL[status]}» تغییر کرد.`;
}

/** In-app alert when admin changes a report’s status. */
export function notifyReporterReportStatusChanged(input: {
  userId: number;
  reportId: number;
  status: ReportStatus;
  entityType?: string | null;
  entityId?: number | null;
}) {
  void notificationServiceInstance
    .createForUser(input.userId, {
      type: "SYSTEM",
      title: titleForStatus(input.status),
      message: messageForStatus(input.reportId, input.status),
      actionUrl: `/profile/notifications`,
      metadata: {
        reportId: input.reportId,
        status: input.status,
        entityType: input.entityType ?? null,
        entityId: input.entityId ?? null,
      },
    })
    .catch(() => {});
}
