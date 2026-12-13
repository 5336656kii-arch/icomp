import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import type { Branch, Product } from "@/types/database";
import {
  TransfersClient,
  type TransferHistoryRow,
  type TransferInventoryRow,
} from "./transfers-client";

export const dynamic = "force-dynamic";

export default async function AdminTransfersPage() {
  const admin = await requireAdmin();
  const supabase = await createClient();

  const [
    { data: branches },
    { data: products },
    { data: inventory },
    { data: transfers },
  ] = await Promise.all([
    supabase.from("branches").select("*").order("name", { ascending: true }),
    supabase.from("products").select("*").order("name", { ascending: true }),
    supabase.from("inventory").select("branch_id, product_id, quantity"),
    supabase
      .from("transfers")
      .select(
        "id, transfer_number, from_branch_id, to_branch_id, note, created_at, from_branch:branches!transfers_from_branch_id_fkey(name), to_branch:branches!transfers_to_branch_id_fkey(name), user:profiles(full_name), items:transfer_items(id, quantity, product:products(name, barcode))"
      )
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  return (
    <TransfersClient
      branches={(branches as Branch[] | null) ?? []}
      products={(products as Product[] | null) ?? []}
      initialInventory={(inventory as TransferInventoryRow[] | null) ?? []}
      initialTransfers={
        (transfers as unknown as TransferHistoryRow[] | null) ?? []
      }
      currentAdminName={admin.full_name}
    />
  );
}
