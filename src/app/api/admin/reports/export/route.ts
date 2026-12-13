import ExcelJS from "exceljs";
import { NextResponse, type NextRequest } from "next/server";
import { verifyAdminApi } from "@/lib/api-auth";
import {
  getTashkentDateString,
  getTashkentMonthStartString,
} from "@/lib/date-tz";
import { formatDateTimeUz } from "@/lib/format";
import { getReportData } from "@/lib/reports";
import type { MovementType } from "@/types/database";

const MOVEMENT_LABELS: Record<MovementType, string> = {
  intake: "Ombor kirimi",
  sale: "Sotuv",
  return: "Qaytarish",
  transfer_out: "Ko'chirish (chiqim)",
  transfer_in: "Ko'chirish (kirim)",
};

function styleHeaderRow(row: ExcelJS.Row) {
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };
  row.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF2563EB" },
  };
  row.alignment = { vertical: "middle" };
  row.height = 24;
}

function autoFitColumns(sheet: ExcelJS.Worksheet) {
  sheet.columns.forEach((col) => {
    let maxLen = 12;
    col.eachCell?.({ includeEmpty: true }, (cell) => {
      const val = cell.value?.toString() ?? "";
      if (val.length + 3 > maxLen) maxLen = Math.min(val.length + 3, 45);
    });
    col.width = maxLen;
  });
}

export async function GET(request: NextRequest) {
  const auth = await verifyAdminApi();
  if (!auth.ok) return auth.response;

  const sp = request.nextUrl.searchParams;
  const dateFrom = sp.get("dateFrom") ?? getTashkentMonthStartString();
  const dateTo = sp.get("dateTo") ?? getTashkentDateString();
  const branchId = sp.get("branchId") ?? "";
  const cashierId = sp.get("cashierId") ?? "";
  const productId = sp.get("productId") ?? "";

  const report = await getReportData(
    { dateFrom, dateTo, branchId, cashierId, productId },
    5000
  );

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "iComp POS";
  workbook.created = new Date();

  // 1-varaq: Umumiy va Savdo
  const salesSheet = workbook.addWorksheet("Savdo");
  salesSheet.addRow(["iComp — Savdo hisoboti"]);
  salesSheet.getRow(1).font = { bold: true, size: 14 };
  salesSheet.addRow([`Davr: ${dateFrom} — ${dateTo}`]);
  salesSheet.addRow(["Umumiy savdo (so'm)", Math.round(report.summary.grossSales)]);
  salesSheet.addRow(["Qaytarishlar (so'm)", Math.round(report.summary.returnsTotal)]);
  salesSheet.addRow(["Sof savdo (so'm)", Math.round(report.summary.netSales)]);
  salesSheet.addRow(["Tannarx (so'm)", Math.round(report.summary.netCost)]);
  salesSheet.addRow(["Sof foyda (so'm)", Math.round(report.summary.netProfit)]);
  salesSheet.addRow(["Cheklar soni", report.summary.receiptCount]);
  salesSheet.addRow([]);

  const salesHeader = salesSheet.addRow([
    "Chek №",
    "Sana va vaqt",
    "Filial",
    "Kassir",
    "To'lov turi",
    "Holat",
    "Miqdor (dona)",
    "Summa (so'm)",
    "Foyda (so'm)",
  ]);
  styleHeaderRow(salesHeader);

  for (const s of report.sales) {
    const row = salesSheet.addRow([
      s.receipt_number,
      formatDateTimeUz(s.created_at),
      s.branch_name,
      s.cashier_name,
      s.payment_method === "cash" ? "Naqd" : "Karta",
      s.status === "completed"
        ? "Sotilgan"
        : s.status === "partially_returned"
          ? "Qisman qaytgan"
          : "To'liq qaytgan",
      s.filtered_qty,
      Math.round(s.filtered_amount),
      Math.round(s.filtered_profit),
    ]);
    row.getCell(8).numFmt = "#,##0";
    row.getCell(9).numFmt = "#,##0";
  }
  autoFitColumns(salesSheet);

  // 2-varaq: Tovarlar bo'yicha savdo va foyda
  const prodSheet = workbook.addWorksheet("Tovarlar foydasi");
  const prodHeader = prodSheet.addRow([
    "Tovar nomi",
    "Shtrix-kod",
    "Kategoriya",
    "Sotildi",
    "Qaytdi",
    "Sof soni",
    "Sof savdo (so'm)",
    "Tannarx (so'm)",
    "Sof foyda (so'm)",
  ]);
  styleHeaderRow(prodHeader);

  for (const p of report.byProduct) {
    const row = prodSheet.addRow([
      p.name,
      p.barcode,
      p.category,
      p.sold_qty,
      p.returned_qty,
      p.net_qty,
      Math.round(p.net_revenue),
      Math.round(p.net_cost),
      Math.round(p.net_profit),
    ]);
    row.getCell(7).numFmt = "#,##0";
    row.getCell(8).numFmt = "#,##0";
    row.getCell(9).numFmt = "#,##0";
  }
  autoFitColumns(prodSheet);

  // 3-varaq: Ombor qoldig'i
  const stockSheet = workbook.addWorksheet("Ombor qoldig'i");
  const stockHeader = stockSheet.addRow([
    "Filial",
    "Tovar nomi",
    "Shtrix-kod",
    "Kategoriya",
    "Qoldiq (dona)",
    "Min. qoldiq",
    "Kelish narxi",
    "Sotish narxi",
    "Ombor qiymati (kelish)",
    "Ombor qiymati (sotish)",
  ]);
  styleHeaderRow(stockHeader);

  for (const st of report.stockBalance) {
    const row = stockSheet.addRow([
      st.branch_name,
      st.product_name,
      st.barcode,
      st.category,
      st.quantity,
      st.min_stock,
      Math.round(st.purchase_price),
      Math.round(st.selling_price),
      Math.round(st.cost_value),
      Math.round(st.retail_value),
    ]);
    [7, 8, 9, 10].forEach((c) => {
      row.getCell(c).numFmt = "#,##0";
    });
  }
  autoFitColumns(stockSheet);

  // 4-varaq: Qoldiq harakatlari
  const movSheet = workbook.addWorksheet("Harakatlar");
  const movHeader = movSheet.addRow([
    "Sana va vaqt",
    "Filial",
    "Tovar nomi",
    "Shtrix-kod",
    "Harakat turi",
    "O'zgarish",
    "Keyingi qoldiq",
    "Xodim",
    "Izoh",
  ]);
  styleHeaderRow(movHeader);

  for (const m of report.movements) {
    movSheet.addRow([
      formatDateTimeUz(m.created_at),
      m.branch_name,
      m.product_name,
      m.barcode,
      MOVEMENT_LABELS[m.movement_type],
      m.quantity_change,
      m.quantity_after,
      m.user_name,
      m.note ?? "",
    ]);
  }
  autoFitColumns(movSheet);

  const buffer = await workbook.xlsx.writeBuffer();
  const fileName = `iComp-hisobot-${dateFrom}_${dateTo}.xlsx`;

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileName}"`,
    },
  });
}
