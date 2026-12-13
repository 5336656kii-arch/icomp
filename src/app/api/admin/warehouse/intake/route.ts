import { NextResponse, type NextRequest } from "next/server";
import { verifyAdminApi } from "@/lib/api-auth";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const auth = await verifyAdminApi();
  if (!auth.ok) return auth.response;

  let body: {
    branchId?: string;
    productId?: string;
    quantity?: number;
    note?: string | null;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "So'rov ma'lumotlari noto'g'ri" },
      { status: 400 }
    );
  }

  const branchId = String(body.branchId ?? "").trim();
  const productId = String(body.productId ?? "").trim();
  const quantity = Number(body.quantity);
  const note = body.note ? String(body.note).trim() : null;

  if (!branchId || !productId) {
    return NextResponse.json(
      { error: "Filial va tovar tanlanishi shart" },
      { status: 400 }
    );
  }

  if (!Number.isInteger(quantity) || quantity <= 0) {
    return NextResponse.json(
      { error: "Kirim miqdori musbat butun son bo'lishi kerak" },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("intake_stock", {
    p_branch_id: branchId,
    p_product_id: productId,
    p_quantity: quantity,
    p_note: note,
  });

  if (error) {
    return NextResponse.json(
      { error: error.message || "Kirim saqlashda xatolik" },
      { status: 400 }
    );
  }

  return NextResponse.json({ result: data }, { status: 201 });
}
