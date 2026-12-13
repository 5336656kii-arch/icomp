import { NextResponse, type NextRequest } from "next/server";
import { verifyCashierApi } from "@/lib/api-auth";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const auth = await verifyCashierApi();
  if (!auth.ok) return auth.response;

  let body: {
    saleId?: string;
    reason?: string | null;
    items?: Array<{ sale_item_id: string; quantity: number }>;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "So'rov ma'lumotlari noto'g'ri" },
      { status: 400 }
    );
  }

  const saleId = String(body.saleId ?? "").trim();
  const reason = body.reason ? String(body.reason).trim() : null;
  const items = Array.isArray(body.items) ? body.items : [];

  if (!saleId) {
    return NextResponse.json(
      { error: "Sotuv tanlanmagan" },
      { status: 400 }
    );
  }

  if (items.length === 0) {
    return NextResponse.json(
      { error: "Qaytariladigan tovarlarni tanlang" },
      { status: 400 }
    );
  }

  for (const item of items) {
    if (!item.sale_item_id || !Number.isInteger(Number(item.quantity)) || Number(item.quantity) <= 0) {
      return NextResponse.json(
        { error: "Qaytarish soni musbat butun son bo'lishi kerak" },
        { status: 400 }
      );
    }
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("process_return", {
    p_sale_id: saleId,
    p_items: items,
    p_reason: reason,
  });

  if (error) {
    return NextResponse.json(
      { error: error.message || "Qaytarishni saqlashda xatolik" },
      { status: 400 }
    );
  }

  return NextResponse.json({ result: data }, { status: 201 });
}
