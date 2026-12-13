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

  const parsed = validateProductPayload(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: product, error } = await supabase
    .from("products")
    .insert(parsed.data)
    .select("*")
    .single();

  if (error) {
    const msg =
      error.code === "23505"
        ? "Bu shtrix-kodli tovar allaqachon mavjud"
        : "Tovar qo'shishda xatolik: " + error.message;
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  return NextResponse.json({ product }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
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

  const id = String(body.id ?? "").trim();
  if (!id) {
    return NextResponse.json(
      { error: "Tovar ID si ko'rsatilmagan" },
      { status: 400 }
    );
  }

  const parsed = validateProductPayload(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: product, error } = await supabase
    .from("products")
    .update(parsed.data)
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    const msg =
      error.code === "23505"
        ? "Bu shtrix-kod boshqa tovarda band"
        : "Tovarni yangilashda xatolik: " + error.message;
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  return NextResponse.json({ product });
}
