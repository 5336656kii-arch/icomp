import { NextResponse, type NextRequest } from "next/server";
import { verifyAdminApi } from "@/lib/api-auth";
import { createClient } from "@/lib/supabase/server";
import { validateProductPayload } from "@/lib/product-helpers";

export async function POST(request: NextRequest) {
  const auth = await verifyAdminApi();
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "So'rov ma'lumotlari noto'g'ri" },
      { status: 400 }
    );
  }

  const branchId = String(body.branchId ?? "").trim();
  const quantity = Number(body.quantity);
  const note = body.note ? String(body.note).trim() : null;

  if (!branchId) {
    return NextResponse.json(
      { error: "Filial tanlanmagan" },
      { status: 400 }
    );
  }

  if (!Number.isInteger(quantity) || quantity <= 0) {
    return NextResponse.json(
      { error: "Kirim miqdori musbat butun son bo'lishi kerak" },
      { status: 400 }
    );
  }

  const parsed = validateProductPayload(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: product, error: productError } = await supabase
    .from("products")
    .insert(parsed.data)
    .select("*")
    .single();

  if (productError || !product) {
    const msg =
      productError?.code === "23505"
        ? "Bu shtrix-kodli tovar allaqachon mavjud"
        : "Tovar yaratishda xatolik: " + (productError?.message ?? "");
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  const { data: intakeResult, error: intakeError } = await supabase.rpc(
    "intake_stock",
    {
      p_branch_id: branchId,
      p_product_id: product.id,
      p_quantity: quantity,
      p_note: note,
    }
  );

  if (intakeError) {
    // Tovar yaratilib kirim xato bersa, ortiqcha tovar qolmasligi uchun tozalaymiz
    await supabase.from("products").delete().eq("id", product.id);
    return NextResponse.json(
      { error: "Kirim saqlashda xatolik: " + intakeError.message },
      { status: 400 }
    );
  }

  return NextResponse.json(
    { product, intake: intakeResult },
    { status: 201 }
  );
}
