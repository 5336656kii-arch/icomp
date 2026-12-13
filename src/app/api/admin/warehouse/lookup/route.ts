import { NextResponse, type NextRequest } from "next/server";
import { verifyAdminApi } from "@/lib/api-auth";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const auth = await verifyAdminApi();
  if (!auth.ok) return auth.response;

  const barcode = (request.nextUrl.searchParams.get("barcode") ?? "").trim();
  const branchId = (request.nextUrl.searchParams.get("branchId") ?? "").trim();

  if (!barcode) {
    return NextResponse.json(
      { error: "Shtrix-kod kiritilmagan" },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data: product, error } = await supabase
    .from("products")
    .select("*")
    .eq("barcode", barcode)
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { error: "Qidiruvda xatolik: " + error.message },
      { status: 400 }
    );
  }

  if (!product) {
    return NextResponse.json({ found: false, barcode });
  }

  let stockQuantity = 0;
  if (branchId) {
    const { data: inv } = await supabase
      .from("inventory")
      .select("quantity")
      .eq("branch_id", branchId)
      .eq("product_id", product.id)
      .maybeSingle();
    stockQuantity = inv?.quantity ?? 0;
  }

  return NextResponse.json({
    found: true,
    product,
    stockQuantity,
  });
}
