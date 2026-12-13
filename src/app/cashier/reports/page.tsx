import {
  getTashkentDateString,
  getTashkentDaysAgoString,
  getTashkentMonthStartString,
} from "@/lib/date-tz";
import { getBranchReportsData } from "@/lib/branch-data";
import { BranchReportsClient } from "./reports-client";

export const dynamic = "force-dynamic";

export default async function CashierReportsPage({
  searchParams,
}: {
  searchParams: Promise<{
    dateFrom?: string;
    dateTo?: string;
  }>;
}) {
  const sp = await searchParams;
  const todayStr = getTashkentDateString();
  const weekAgoStr = getTashkentDaysAgoString(6);
  const monthStartStr = getTashkentMonthStartString();

  const dateFrom = sp.dateFrom ?? monthStartStr;
  const dateTo = sp.dateTo ?? todayStr;

  const data = await getBranchReportsData({ dateFrom, dateTo });

  return (
    <BranchReportsClient
      profile={data.profile}
      summary={data.summary}
      topProducts={data.topProducts}
      dailyBreakdown={data.dailyBreakdown}
      lowStockItems={data.lowStockItems}
      dateFrom={dateFrom}
      dateTo={dateTo}
      todayStr={todayStr}
      weekAgoStr={weekAgoStr}
      monthStartStr={monthStartStr}
    />
  );
}
