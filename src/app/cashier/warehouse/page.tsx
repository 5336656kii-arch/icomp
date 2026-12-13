import { getBranchWarehouseData } from "@/lib/branch-data";
import { WarehouseClient } from "./warehouse-client";

export const dynamic = "force-dynamic";

export default async function CashierWarehousePage() {
  const data = await getBranchWarehouseData();

  return (
    <WarehouseClient
      profile={data.profile}
      items={data.items}
      movements={data.movements}
    />
  );
}
