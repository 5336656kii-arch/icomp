import { NextResponse, type NextRequest } from "next/server";
import { verifyCashierApi } from "@/lib/api-auth";
import { createClient } from "@/lib/supabase/server";
import type { PaymentMethod } from "@/types/database";

export async function GET(request: NextRequest) {
  const auth = await verifyCashierApi();
  if (!auth.ok) return auth.response;

  const search = (request.nextUrl.searchParams.get("search") ?? "").trim();

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_cashier_sales", {
    p_search: search,
  });

  if (error) {
    return NextResponse.json(
      { error: error.message || "Sotuvlarni yuklashda xatolik" },
      { status: 400 }
    );
  }

  return NextResponse.json({ sales: data ?? [] });
}

export async function POST(request: NextRequest) {
  const auth = await verifyCashierApi();
  if (!auth.ok) return auth.response;

  let body: {
    paymentMethod?: PaymentMethod;
    cashReceived?: number | null;
    items?: Array<{ product_id: string; quantity: number }>;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "So'rov ma'lumotlari noto'g'ri" },
      { status: 400 }
    );
  }

  const paymentMethod: PaymentMethod =
    body.paymentMethod === "card" ? "card" : "cash";
  const cashReceived =
    paymentMethod === "cash" && body.cashReceived !== null && body.cashReceived !== undefined
      ? Number(body.cashReceived)
      : null;
  const items = Array.isArray(body.items) ? body.items : [];

  if (items.length === 0) {
    return NextResponse.json({ error: "Savat bo'sh" }, { status: 400 });
  }

  for (const item of items) {
    if (!item.product_id || !Number.isInteger(Number(item.quantity)) || Number(item.quantity) <= 0) {
      return NextResponse.json(
        { error: "Har bir tovar soni musbat butun son bo'lishi kerak" },
        { status: 400 }
      );
    }
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_sale", {
    p_payment_method: paymentMethod,
    p_cash_received: cashReceived,
    p_items: items,
  });

  if (error) {
    return NextResponse.json(
      { error: error.message || "Sotuvni saqlashda xatolik" },
      { status: 400 }
    );
  }

  return NextResponse.json({ sale: data }, { status: 201 });
}
