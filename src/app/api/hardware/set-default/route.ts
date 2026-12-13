import { NextResponse, type NextRequest } from "next/server";
import { verifyAnyActiveApi } from "@/lib/api-auth";
import { setDefaultWindowsPrinter } from "@/lib/windows-printers";

export async function POST(request: NextRequest) {
  const auth = await verifyAnyActiveApi();
  if (!auth.ok) return auth.response;

  let body: { printerName?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "So'rov ma'lumotlari noto'g'ri" },
      { status: 400 }
    );
  }

  const printerName = String(body.printerName ?? "").trim();
  if (!printerName) {
    return NextResponse.json(
      { error: "Printer nomi tanlanmagan" },
      { status: 400 }
    );
  }

  try {
    const printer = await setDefaultWindowsPrinter(printerName);
    return NextResponse.json({ printer });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Asosiy printerni o'rnatishda xatolik",
      },
      { status: 400 }
    );
  }
}
