import { requireAdmin } from "@/lib/auth";
import { getDashboardData } from "@/lib/reports";
import { DashboardClient } from "./dashboard-client";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  await requireAdmin();
  const data = await getDashboardData();

  return <DashboardClient data={data} />;
}
