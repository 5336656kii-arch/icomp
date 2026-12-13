import { NextResponse, type NextRequest } from "next/server";
import { verifyAdminApi } from "@/lib/api-auth";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const auth = await verifyAdminApi();
  if (!auth.ok) return auth.response;

  let body: {
    fromBranchId?: string;
    toBranchId?: string;
    note?: string | null;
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

  const fromBranchId = String(body.fromBranchId ?? "").trim();
  const toBranchId = String(body.toBranchId ?? "").trim();
  const note = body.note ? String(body.note).trim() : null;
  const items = Array.isArray(body.items) ? body.items : [];

  if (!fromBranchId || !toBranchId || fromBranchId === toBranchId) {
    return NextResponse.json(
      { error: "Chiqim va kirim filiallari har xil bo'lishi shart" },
      { status: 400 }
    );
  }

  if (items.length === 0) {
    return NextResponse.json(
      { error: "Kamida bitta tovar tanlang" },
      { status: 400 }
    );
  }

  for (const item of items) {
    if (
      !item.product_id ||
      !Number.isInteger(Number(item.quantity)) ||
      Number(item.quantity) <= 0
    ) {
      return NextResponse.json(
        { error: "Har bir tovar soni musbat butun son bo'lishi kerak" },
        { status: 400 }
      );
    }
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_transfer", {
    p_from_branch_id: fromBranchId,
    p_to_branch_id: toBranchId,
    p_items: items,
    p_note: note,
  });

  if (error) {
    return NextResponse.json(
      { error: error.message || "Ko'chirishda xatolik" },
      { status: 400 }
    );
  }

  return NextResponse.json({ transfer: data }, { status: 201 });
}
