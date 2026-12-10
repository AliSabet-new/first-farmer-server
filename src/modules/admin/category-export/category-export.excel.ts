import ExcelJS from "exceljs";

import { formatExportDate, type ExportRow } from "@modules/admin/category-export/category-export.rules";

export const EXPORT_SHEET_NAME = "شماره‌ها";

export const EXPORT_COLUMNS = [
  { header: "ردیف", key: "rowNumber", width: 10 },
  { header: "عنوان", key: "title", width: 42 },
  { header: "شماره تماس", key: "phone", width: 20 },
  { header: "نوع رکورد", key: "recordType", width: 14 },
  { header: "دسته‌بندی", key: "categoryName", width: 28 },
  { header: "وضعیت", key: "statusLabel", width: 36 },
  { header: "تاریخ ثبت", key: "createdAt", width: 22 },
  { header: "شناسه کاربر", key: "userId", width: 16 },
  { header: "شناسه رکورد", key: "recordId", width: 16 },
] as const;

const HEADER_FILL = "FF1B5E45";
const HEADER_FONT = "FFFFFFFF";

const RECORD_TYPE_LABEL: Record<ExportRow["recordType"], string> = {
  AD: "آگهی",
  PRODUCT: "محصول",
};

/** Spreadsheet formulas must not run from a title or category name. */
export function excelSafeText(value: string): string {
  const visible = value.trimStart();
  if (visible.length > 0 && /^[=+\-@]/.test(visible)) return `'${value}`;
  return value;
}

export async function buildCategoryExportWorkbook(rows: readonly ExportRow[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "First Farmer";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(EXPORT_SHEET_NAME, {
    views: [
      {
        state: "frozen",
        ySplit: 1,
        topLeftCell: "A2",
        rightToLeft: true,
        activeCell: "A2",
        showRuler: false,
      },
    ],
  });

  sheet.columns = EXPORT_COLUMNS.map((column) => ({
    header: column.header,
    key: column.key,
    width: column.width,
  }));

  const phoneColumn = sheet.getColumn("phone");
  phoneColumn.numFmt = "@";

  rows.forEach((row, index) => {
    const added = sheet.addRow({
      rowNumber: index + 1,
      title: excelSafeText(row.title),
      phone: row.phone ?? "",
      recordType: RECORD_TYPE_LABEL[row.recordType],
      categoryName: excelSafeText(row.categoryName),
      statusLabel: row.statusLabel,
      createdAt: formatExportDate(row.createdAt),
      userId: row.userId,
      recordId: row.recordId,
    });

    const phoneCell = added.getCell("phone");
    phoneCell.value = row.phone ?? "";
    phoneCell.numFmt = "@";

    added.alignment = { vertical: "middle", horizontal: "right", wrapText: true };
    added.getCell("rowNumber").alignment = { vertical: "middle", horizontal: "center" };
    added.getCell("userId").alignment = { vertical: "middle", horizontal: "center" };
    added.getCell("recordId").alignment = { vertical: "middle", horizontal: "center" };
    phoneCell.alignment = { vertical: "middle", horizontal: "center" };
  });

  const header = sheet.getRow(1);
  header.height = 24;
  for (let column = 1; column <= EXPORT_COLUMNS.length; column += 1) {
    const cell = header.getCell(column);
    cell.font = { bold: true, color: { argb: HEADER_FONT }, size: 12, name: "Calibri" };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: HEADER_FILL },
    };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  }

  const lastRow = Math.max(sheet.rowCount, 1);
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: lastRow, column: EXPORT_COLUMNS.length },
  };

  const raw = await workbook.xlsx.writeBuffer();
  return Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
}
