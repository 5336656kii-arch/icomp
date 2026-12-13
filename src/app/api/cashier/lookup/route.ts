import { NextResponse, type NextRequest } from "next/server";
import { verifyCashierApi } from "@/lib/api-auth";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const auth = await verifyCashierApi();
  if (!auth.ok) return auth.response;

  const barcode = (request.nextUrl.searchParams.get("barcode") ?? "").trim();
  if (!barcode) {
    return NextResponse.json(
      { error: "Shtrix-kod kiritilmagan" },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_cashier_product_by_barcode", {
    p_barcode: barcode,
  });

  if (error) {
    return NextResponse.json(
      { error: error.message || "Tovarni qidirishda xatolik" },
      { status: 400 }
    );
  }

  const rows = Array.isArray(data) ? data : [];
  if (rows.length === 0) {
    return NextResponse.json({ found: false, barcode });
  }

  return NextResponse.json({ found: true, product: rows[0] });
}
