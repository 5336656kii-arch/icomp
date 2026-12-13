import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import type { Branch, Product } from "@/types/database";
import {
  WarehouseClient,
  type BranchStockRow,
  type RecentIntakeRow,
} from "./warehouse-client";

export const dynamic = "force-dynamic";

export default async function AdminWarehousePage() {
  const admin = await requireAdmin();
  const supabase = await createClient();

  const [
    { data: branches },
    { data: products },
    { data: inventory },
    { data: intakes },
  ] = await Promise.all([
    supabase.from("branches").select("*").order("name", { ascending: true }),
    supabase.from("products").select("*").order("name", { ascending: true }),
    supabase
      .from("inventory")
      .select("branch_id, product_id, quantity, product:products(*)"),
    supabase
      .from("stock_intakes")
      .select(
        "id, branch_id, product_id, quantity, purchase_price, note, created_at, product:products(name, barcode), user:profiles(full_name)"
      )
      .order("created_at", { ascending: false })
      .limit(40),
  ]);

  return (
    <WarehouseClient
      branches={(branches as Branch[] | null) ?? []}
      initialProducts={(products as Product[] | null) ?? []}
      initialInventory={(inventory as unknown as BranchStockRow[] | null) ?? []}
      initialIntakes={(intakes as unknown as RecentIntakeRow[] | null) ?? []}
      currentAdminName={admin.full_name}
    />
  );
}
