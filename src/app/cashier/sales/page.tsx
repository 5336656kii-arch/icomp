import {
  getTashkentDateString,
  getTashkentDaysAgoString,
  getTashkentMonthStartString,
} from "@/lib/date-tz";
import { getBranchSalesData } from "@/lib/branch-data";
import { SalesClient } from "./sales-client";

export const dynamic = "force-dynamic";

export default async function CashierSalesPage({
  searchParams,
}: {
  searchParams: Promise<{
    dateFrom?: string;
    dateTo?: string;
    search?: string;
  }>;
}) {
  const sp = await searchParams;
  const todayStr = getTashkentDateString();
  const weekAgoStr = getTashkentDaysAgoString(6);
  const monthStartStr = getTashkentMonthStartString();

  const dateFrom = sp.dateFrom ?? weekAgoStr;
  const dateTo = sp.dateTo ?? todayStr;
  const search = sp.search ?? "";

  const data = await getBranchSalesData({ dateFrom, dateTo, search });

  return (
    <SalesClient
      profile={data.profile}
      sales={data.sales}
      totalAmount={data.totalAmount}
      cashAmount={data.cashAmount}
      cardAmount={data.cardAmount}
      dateFrom={dateFrom}
      dateTo={dateTo}
      search={search}
      todayStr={todayStr}
      weekAgoStr={weekAgoStr}
      monthStartStr={monthStartStr}
    />
  );
}
