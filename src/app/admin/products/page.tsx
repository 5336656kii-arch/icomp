import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import type { Branch, Product } from "@/types/database";
import { ProductsClient, type InventoryLookupItem } from "./products-client";

export const dynamic = "force-dynamic";

export default async function AdminProductsPage() {
  await requireAdmin();
  const supabase = await createClient();

  const [{ data: products }, { data: branches }, { data: inventory }] =
    await Promise.all([
      supabase
        .from("products")
        .select("*")
        .order("created_at", { ascending: false }),
      supabase.from("branches").select("*").order("name", { ascending: true }),
      supabase.from("inventory").select("branch_id, product_id, quantity"),
    ]);

  return (
    <ProductsClient
      initialProducts={(products as Product[] | null) ?? []}
      branches={(branches as Branch[] | null) ?? []}
      initialInventory={(inventory as InventoryLookupItem[] | null) ?? []}
    />
  );
}
