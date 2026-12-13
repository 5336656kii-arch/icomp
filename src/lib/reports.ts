import "server-only";
import { createClient } from "@/lib/supabase/server";
import {
  getTashkentDateString,
  tashkentDateRangeToIso,
} from "@/lib/date-tz";
import type {
  Branch,
  MovementType,
  PaymentMethod,
  Product,
  SaleStatus,
} from "@/types/database";

export interface ReportFilters {
  dateFrom: string;
  dateTo: string;
  branchId: string; // "" = barchasi
  cashierId: string; // "" = barchasi
  productId: string; // "" = barchasi
}

export interface ReportSummary {
  grossSales: number;
  returnsTotal: number;
  netSales: number;
  netCost: number;
  netProfit: number;
  receiptCount: number;
  returnCount: number;
  itemsSoldNet: number;
}

export interface ReportSaleRow {
  id: string;
  receipt_number: number;
  created_at: string;
  branch_id: string;
  branch_name: string;
  cashier_id: string;
  cashier_name: string;
  payment_method: PaymentMethod;
  status: SaleStatus;
  filtered_amount: number;
  filtered_profit: number;
  filtered_qty: number;
}

export interface ReportProductRow {
  product_id: string;
  name: string;
  barcode: string;
  category: string;
  sold_qty: number;
  returned_qty: number;
  net_qty: number;
  net_revenue: number;
  net_cost: number;
  net_profit: number;
}

export interface ReportStockRow {
  branch_id: string;
  branch_name: string;
  product_id: string;
  product_name: string;
  barcode: string;
  category: string;
  quantity: number;
  min_stock: number;
  purchase_price: number;
  selling_price: number;
  cost_value: number;
  retail_value: number;
}

export interface ReportMovementRow {
  id: string;
  created_at: string;
  branch_id: string;
  branch_name: string;
  product_id: string;
  product_name: string;
  barcode: string;
  movement_type: MovementType;
  quantity_change: number;
  quantity_after: number;
  user_name: string;
  note: string | null;
}

export interface ReportPayload {
  filters: ReportFilters;
  summary: ReportSummary;
  sales: ReportSaleRow[];
  byProduct: ReportProductRow[];
  stockBalance: ReportStockRow[];
  movements: ReportMovementRow[];
}

export interface BranchDashboardStats {
  branch: Branch;
  netSales: number;
  netProfit: number;
  receiptCount: number;
  lowStockCount: number;
  topProducts: ReportProductRow[];
  lowStockItems: ReportStockRow[];
}

export interface DashboardPayload {
  todayStr: string;
  total: {
    netSales: number;
    netProfit: number;
    receiptCount: number;
    returnCount: number;
    lowStockCount: number;
  };
  perBranch: BranchDashboardStats[];
  topProductsAll: ReportProductRow[];
  lowStockAll: ReportStockRow[];
}

function aggregateSalesAndReturns(
  salesRows: Array<{
    id: string;
    receipt_number: number;
    created_at: string;
    branch_id: string;
    cashier_id: string;
    payment_method: PaymentMethod;
    status: SaleStatus;
    branch: { name: string } | null;
    cashier: { full_name: string } | null;
    items: Array<{
      product_id: string;
      product_name: string;
      barcode: string;
      quantity: number;
      unit_price: number;
      unit_purchase_price: number;
      line_total: number;
    }>;
  }>,
  returnsRows: Array<{
    id: string;
    branch_id: string;
    processed_by: string;
    items: Array<{
      product_id: string;
      quantity: number;
      unit_price: number;
      unit_purchase_price: number;
      line_total: number;
    }>;
  }>,
  productMap: Map<string, Product>,
  productIdFilter: string
) {
  let grossSales = 0;
  let grossCost = 0;
  let itemsSold = 0;
  let returnsTotal = 0;
  let returnsCost = 0;
  let itemsReturned = 0;

  const productAgg = new Map<string, ReportProductRow>();
  const ensureProductAgg = (
    productId: string,
    fallbackName?: string,
    fallbackBarcode?: string
  ): ReportProductRow => {
    const existing = productAgg.get(productId);
    if (existing) return existing;
    const prod = productMap.get(productId);
    const created: ReportProductRow = {
      product_id: productId,
      name: prod?.name ?? fallbackName ?? "Tovar",
      barcode: prod?.barcode ?? fallbackBarcode ?? "-",
      category: prod?.category ?? "-",
      sold_qty: 0,
      returned_qty: 0,
      net_qty: 0,
      net_revenue: 0,
      net_cost: 0,
      net_profit: 0,
    };
    productAgg.set(productId, created);
    return created;
  };

  const formattedSales: ReportSaleRow[] = [];

  for (const sale of salesRows) {
    const matchingItems = productIdFilter
      ? sale.items.filter((i) => i.product_id === productIdFilter)
      : sale.items;

    if (matchingItems.length === 0) continue;

    let saleAmount = 0;
    let saleCost = 0;
    let saleQty = 0;

    for (const item of matchingItems) {
      const qty = Number(item.quantity);
      const rev = Number(item.line_total);
      const cost = Number(item.unit_purchase_price) * qty;

      saleAmount += rev;
      saleCost += cost;
      saleQty += qty;

      const pAgg = ensureProductAgg(
        item.product_id,
        item.product_name,
        item.barcode
      );
      pAgg.sold_qty += qty;
      pAgg.net_qty += qty;
      pAgg.net_revenue += rev;
      pAgg.net_cost += cost;
      pAgg.net_profit += rev - cost;
    }

    grossSales += saleAmount;
    grossCost += saleCost;
    itemsSold += saleQty;

    formattedSales.push({
      id: sale.id,
      receipt_number: sale.receipt_number,
      created_at: sale.created_at,
      branch_id: sale.branch_id,
      branch_name: sale.branch?.name ?? "Filial",
      cashier_id: sale.cashier_id,
      cashier_name: sale.cashier?.full_name ?? "Kassir",
      payment_method: sale.payment_method,
      status: sale.status,
      filtered_amount: saleAmount,
      filtered_profit: saleAmount - saleCost,
      filtered_qty: saleQty,
    });
  }

  let matchingReturnCount = 0;
  for (const ret of returnsRows) {
    const matchingItems = productIdFilter
      ? ret.items.filter((i) => i.product_id === productIdFilter)
      : ret.items;
    if (matchingItems.length === 0) continue;

    matchingReturnCount += 1;
    for (const item of matchingItems) {
      const qty = Number(item.quantity);
      const rev = Number(item.line_total);
      const cost = Number(item.unit_purchase_price) * qty;

      returnsTotal += rev;
      returnsCost += cost;
      itemsReturned += qty;

      const pAgg = ensureProductAgg(item.product_id);
      pAgg.returned_qty += qty;
      pAgg.net_qty -= qty;
      pAgg.net_revenue -= rev;
      pAgg.net_cost -= cost;
      pAgg.net_profit -= rev - cost;
    }
  }

  const netSales = grossSales - returnsTotal;
  const netCost = grossCost - returnsCost;
  const netProfit = netSales - netCost;

  const byProduct = Array.from(productAgg.values()).sort(
    (a, b) => b.net_revenue - a.net_revenue
  );

  return {
    summary: {
      grossSales,
      returnsTotal,
      netSales,
      netCost,
      netProfit,
      receiptCount: formattedSales.length,
      returnCount: matchingReturnCount,
      itemsSoldNet: itemsSold - itemsReturned,
    },
    sales: formattedSales,
    byProduct,
  };
}

export async function getReportData(
  filters: ReportFilters,
  movementsLimit = 500
): Promise<ReportPayload> {
  const supabase = await createClient();
  const { fromIso, toIso } = tashkentDateRangeToIso(
    filters.dateFrom,
    filters.dateTo
  );

  let salesQuery = supabase
    .from("sales")
    .select(
      "id, receipt_number, created_at, branch_id, cashier_id, payment_method, status, branch:branches(name), cashier:profiles(full_name), items:sale_items(product_id, product_name, barcode, quantity, unit_price, unit_purchase_price, line_total)"
    )
    .gte("created_at", fromIso)
    .lte("created_at", toIso)
    .order("created_at", { ascending: false });

  if (filters.branchId) salesQuery = salesQuery.eq("branch_id", filters.branchId);
  if (filters.cashierId) salesQuery = salesQuery.eq("cashier_id", filters.cashierId);

  let returnsQuery = supabase
    .from("returns")
    .select(
      "id, branch_id, processed_by, items:return_items(product_id, quantity, unit_price, unit_purchase_price, line_total)"
    )
    .gte("created_at", fromIso)
    .lte("created_at", toIso);

  if (filters.branchId) returnsQuery = returnsQuery.eq("branch_id", filters.branchId);
  if (filters.cashierId) {
    returnsQuery = returnsQuery.eq("processed_by", filters.cashierId);
  }

  let movementsQuery = supabase
    .from("stock_movements")
    .select(
      "id, created_at, branch_id, product_id, movement_type, quantity_change, quantity_after, note, branch:branches(name), product:products(name, barcode), user:profiles(full_name)"
    )
    .gte("created_at", fromIso)
    .lte("created_at", toIso)
    .order("created_at", { ascending: false })
    .limit(movementsLimit);

  if (filters.branchId) movementsQuery = movementsQuery.eq("branch_id", filters.branchId);
  if (filters.cashierId) movementsQuery = movementsQuery.eq("user_id", filters.cashierId);
  if (filters.productId) movementsQuery = movementsQuery.eq("product_id", filters.productId);

  const [
    { data: branchesData },
    { data: productsData },
    { data: inventoryData },
    { data: salesData },
    { data: returnsData },
    { data: movementsData },
  ] = await Promise.all([
    supabase.from("branches").select("*").order("name", { ascending: true }),
    supabase.from("products").select("*").order("name", { ascending: true }),
    supabase.from("inventory").select("branch_id, product_id, quantity"),
    salesQuery,
    returnsQuery,
    movementsQuery,
  ]);

  const branches = (branchesData as Branch[] | null) ?? [];
  const products = (productsData as Product[] | null) ?? [];
  const productMap = new Map(products.map((p) => [p.id, p]));

  const invMap = new Map<string, number>();
  for (const row of inventoryData ?? []) {
    invMap.set(`${row.branch_id}:${row.product_id}`, row.quantity);
  }

  const targetBranches = filters.branchId
    ? branches.filter((b) => b.id === filters.branchId)
    : branches;
  const targetProducts = filters.productId
    ? products.filter((p) => p.id === filters.productId)
    : products.filter((p) => p.is_active);

  const stockBalance: ReportStockRow[] = [];
  for (const branch of targetBranches) {
    for (const product of targetProducts) {
      const qty = invMap.get(`${branch.id}:${product.id}`) ?? 0;
      const pPrice = Number(product.purchase_price);
      const sPrice = Number(product.selling_price);
      stockBalance.push({
        branch_id: branch.id,
        branch_name: branch.name,
        product_id: product.id,
        product_name: product.name,
        barcode: product.barcode,
        category: product.category,
        quantity: qty,
        min_stock: product.min_stock,
        purchase_price: pPrice,
        selling_price: sPrice,
        cost_value: qty * pPrice,
        retail_value: qty * sPrice,
      });
    }
  }

  const agg = aggregateSalesAndReturns(
    (salesData as unknown as Parameters<typeof aggregateSalesAndReturns>[0]) ??
      [],
    (returnsData as unknown as Parameters<typeof aggregateSalesAndReturns>[1]) ??
      [],
    productMap,
    filters.productId
  );

  const movements: ReportMovementRow[] = (
    (movementsData as unknown as Array<{
      id: string;
      created_at: string;
      branch_id: string;
      product_id: string;
      movement_type: MovementType;
      quantity_change: number;
      quantity_after: number;
      note: string | null;
      branch: { name: string } | null;
      product: { name: string; barcode: string } | null;
      user: { full_name: string } | null;
    }> | null) ?? []
  ).map((m) => ({
    id: m.id,
    created_at: m.created_at,
    branch_id: m.branch_id,
    branch_name: m.branch?.name ?? "Filial",
    product_id: m.product_id,
    product_name: m.product?.name ?? "Tovar",
    barcode: m.product?.barcode ?? "-",
    movement_type: m.movement_type,
    quantity_change: m.quantity_change,
    quantity_after: m.quantity_after,
    user_name: m.user?.full_name ?? "-",
    note: m.note,
  }));

  return {
    filters,
    summary: agg.summary,
    sales: agg.sales,
    byProduct: agg.byProduct,
    stockBalance,
    movements,
  };
}

export async function getDashboardData(): Promise<DashboardPayload> {
  const supabase = await createClient();
  const todayStr = getTashkentDateString();
  const { fromIso, toIso } = tashkentDateRangeToIso(todayStr, todayStr);

  const [
    { data: branchesData },
    { data: productsData },
    { data: inventoryData },
    { data: salesData },
    { data: returnsData },
  ] = await Promise.all([
    supabase.from("branches").select("*").order("name", { ascending: true }),
    supabase.from("products").select("*").order("name", { ascending: true }),
    supabase.from("inventory").select("branch_id, product_id, quantity"),
    supabase
      .from("sales")
      .select(
        "id, receipt_number, created_at, branch_id, cashier_id, payment_method, status, branch:branches(name), cashier:profiles(full_name), items:sale_items(product_id, product_name, barcode, quantity, unit_price, unit_purchase_price, line_total)"
      )
      .gte("created_at", fromIso)
      .lte("created_at", toIso)
      .order("created_at", { ascending: false }),
    supabase
      .from("returns")
      .select(
        "id, branch_id, processed_by, items:return_items(product_id, quantity, unit_price, unit_purchase_price, line_total)"
      )
      .gte("created_at", fromIso)
      .lte("created_at", toIso),
  ]);

  const branches = (branchesData as Branch[] | null) ?? [];
  const products = ((productsData as Product[] | null) ?? []).filter(
    (p) => p.is_active
  );
  const productMap = new Map(products.map((p) => [p.id, p]));

  const invMap = new Map<string, number>();
  for (const row of inventoryData ?? []) {
    invMap.set(`${row.branch_id}:${row.product_id}`, row.quantity);
  }

  const allSales =
    (salesData as unknown as Parameters<typeof aggregateSalesAndReturns>[0]) ??
    [];
  const allReturns =
    (returnsData as unknown as Parameters<typeof aggregateSalesAndReturns>[1]) ??
    [];

  const totalAgg = aggregateSalesAndReturns(allSales, allReturns, productMap, "");

  const lowStockAll: ReportStockRow[] = [];
  const perBranch: BranchDashboardStats[] = branches.map((branch) => {
    const bSales = allSales.filter((s) => s.branch_id === branch.id);
    const bReturns = allReturns.filter((r) => r.branch_id === branch.id);
    const bAgg = aggregateSalesAndReturns(bSales, bReturns, productMap, "");

    const lowItems: ReportStockRow[] = [];
    for (const product of products) {
      const qty = invMap.get(`${branch.id}:${product.id}`) ?? 0;
      if (qty <= product.min_stock) {
        const pPrice = Number(product.purchase_price);
        const sPrice = Number(product.selling_price);
        const row: ReportStockRow = {
          branch_id: branch.id,
          branch_name: branch.name,
          product_id: product.id,
          product_name: product.name,
          barcode: product.barcode,
          category: product.category,
          quantity: qty,
          min_stock: product.min_stock,
          purchase_price: pPrice,
          selling_price: sPrice,
          cost_value: qty * pPrice,
          retail_value: qty * sPrice,
        };
        lowItems.push(row);
        lowStockAll.push(row);
      }
    }

    lowItems.sort((a, b) => a.quantity - b.quantity);

    return {
      branch,
      netSales: bAgg.summary.netSales,
      netProfit: bAgg.summary.netProfit,
      receiptCount: bAgg.summary.receiptCount,
      lowStockCount: lowItems.length,
      topProducts: bAgg.byProduct
        .filter((p) => p.net_qty > 0)
        .sort((a, b) => b.net_qty - a.net_qty)
        .slice(0, 8),
      lowStockItems: lowItems,
    };
  });

  lowStockAll.sort((a, b) => a.quantity - b.quantity);

  return {
    todayStr,
    total: {
      netSales: totalAgg.summary.netSales,
      netProfit: totalAgg.summary.netProfit,
      receiptCount: totalAgg.summary.receiptCount,
      returnCount: totalAgg.summary.returnCount,
      lowStockCount: lowStockAll.length,
    },
    perBranch,
    topProductsAll: totalAgg.byProduct
      .filter((p) => p.net_qty > 0)
      .sort((a, b) => b.net_qty - a.net_qty)
      .slice(0, 8),
    lowStockAll,
  };
}
