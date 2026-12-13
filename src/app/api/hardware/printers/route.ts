import { NextResponse } from "next/server";
import { verifyAnyActiveApi } from "@/lib/api-auth";
import {
  listWindowsPrinters,
  pickRecommendedXpPrinter,
} from "@/lib/windows-printers";

export async function GET() {
  const auth = await verifyAnyActiveApi();
  if (!auth.ok) return auth.response;

  const printers = await listWindowsPrinters();
  const recommended = pickRecommendedXpPrinter(printers);

  return NextResponse.json({
    printers,
    recommendedPrinterName: recommended?.name ?? null,
  });
}
