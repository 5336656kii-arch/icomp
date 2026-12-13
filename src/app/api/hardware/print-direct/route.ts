import { NextResponse, type NextRequest } from "next/server";
import { verifyAnyActiveApi } from "@/lib/api-auth";
import { printReceiptDirectWindows } from "@/lib/windows-printers";
import type { ReceiptData } from "@/components/receipt-80mm";

export async function POST(request: NextRequest) {
  const auth = await verifyAnyActiveApi();
  if (!auth.ok) return auth.response;

  let body: { printerName?: string | null; receipt?: ReceiptData };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "So'rov ma'lumotlari noto'g'ri" },
      { status: 400 }
    );
  }

  if (!body.receipt || !Array.isArray(body.receipt.items)) {
    return NextResponse.json(
      { error: "Chek ma'lumotlari to'liq emas" },
      { status: 400 }
    );
  }

  try {
    const res = await printReceiptDirectWindows(
      body.printerName ?? null,
      body.receipt
    );
    return NextResponse.json({ ok: true, printerName: res.printerName });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Printerga yuborishda xatolik",
      },
      { status: 400 }
    );
  }
}
