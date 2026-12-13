import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import {
  getTashkentDateString,
  getTashkentDaysAgoString,
  getTashkentMonthStartString,
} from "@/lib/date-tz";
import { getReportData } from "@/lib/reports";
import type { Branch, Product, Profile } from "@/types/database";
import { ReportsClient } from "./reports-client";

export const dynamic = "force-dynamic";

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<{
    dateFrom?: string;
    dateTo?: string;
    branchId?: string;
    cashierId?: string;
    productId?: string;
  }>;
}) {
  await requireAdmin();
  const sp = await searchParams;

  const todayStr = getTashkentDateString();
  const monthStartStr = getTashkentMonthStartString();
  const weekAgoStr = getTashkentDaysAgoString(6);

  const dateFrom = sp.dateFrom ?? monthStartStr;
  const dateTo = sp.dateTo ?? todayStr;
  const branchId = sp.branchId ?? "";
  const cashierId = sp.cashierId ?? "";
  const productId = sp.productId ?? "";

  const supabase = await createClient();
  const [report, { data: branches }, { data: users }, { data: products }] =
    await Promise.all([
      getReportData({ dateFrom, dateTo, branchId, cashierId, productId }),
      supabase.from("branches").select("*").order("name", { ascending: true }),
      supabase
        .from("profiles")
        .select("id, full_name, role, branch_id")
        .order("full_name", { ascending: true }),
      supabase
        .from("products")
        .select("id, name, barcode")
        .order("name", { ascending: true }),
    ]);

  return (
    <ReportsClient
      report={report}
      branches={(branches as Branch[] | null) ?? []}
      users={
        (users as Array<
          Pick<Profile, "id" | "full_name" | "role" | "branch_id">
        > | null) ?? []
      }
      products={
        (products as Array<Pick<Product, "id" | "name" | "barcode">> | null) ??
        []
      }
      todayStr={todayStr}
      weekAgoStr={weekAgoStr}
      monthStartStr={monthStartStr}
    />
  );
}
