import { NextResponse, type NextRequest } from "next/server";
import { verifyCashierApi } from "@/lib/api-auth";
import { createClient } from "@/lib/supabase/server";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await verifyCashierApi();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!id) {
    return NextResponse.json(
      { error: "Sotuv ID si ko'rsatilmagan" },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_cashier_sale_detail", {
    p_sale_id: id,
  });

  if (error) {
    return NextResponse.json(
      { error: error.message || "Chek ma'lumotlarini olishda xatolik" },
      { status: 400 }
    );
  }

  return NextResponse.json({ sale: data });
}
