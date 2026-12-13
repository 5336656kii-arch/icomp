import { NextResponse, type NextRequest } from "next/server";
import { verifyCashierApi } from "@/lib/api-auth";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const auth = await verifyCashierApi();
  if (!auth.ok) return auth.response;

  const q = (request.nextUrl.searchParams.get("q") ?? "").trim();

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_cashier_catalog", {
    p_search: q,
  });

  if (error) {
    return NextResponse.json(
      { error: error.message || "Katalogni yuklashda xatolik" },
      { status: 400 }
    );
  }

  return NextResponse.json({ products: data ?? [] });
}
