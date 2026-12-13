import { requireCashier } from "@/lib/auth";
import { CashierClient } from "./cashier-client";

export const dynamic = "force-dynamic";

export default async function CashierPage() {
  const profile = await requireCashier();

  return <CashierClient profile={profile} />;
}
