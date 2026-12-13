import { NextResponse, type NextRequest } from "next/server";
import { verifyAdminApi } from "@/lib/api-auth";
import { createClient } from "@/lib/supabase/server";

export async function PATCH(request: NextRequest) {
  const auth = await verifyAdminApi();
  if (!auth.ok) return auth.response;

  let body: {
    id?: string;
    name?: string;
    address?: string | null;
    phone?: string | null;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "So'rov ma'lumotlari noto'g'ri" },
      { status: 400 }
    );
  }

  const id = String(body.id ?? "").trim();
  const name = String(body.name ?? "").trim();
  const address = body.address ? String(body.address).trim() : null;
  const phone = body.phone ? String(body.phone).trim() : null;

  if (!id || name.length < 2) {
    return NextResponse.json(
      { error: "Filial nomi kamida 2 ta belgi bo'lishi kerak" },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data: branch, error } = await supabase
    .from("branches")
    .update({ name, address, phone })
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json(
      { error: "Filialni yangilashda xatolik: " + error.message },
      { status: 400 }
    );
  }

  return NextResponse.json({ branch });
}
