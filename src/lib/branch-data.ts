import "server-only";
import { requireCashier } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  getTashkentDateString,
  tashkentDateRangeToIso,
} from "@/lib/date-tz";
import type {
  MovementType,
  PaymentMethod,
  Profile,
  SaleStatus,
} from "@/types/database";

function unwrapOne<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

export interface BranchStockItem {
  product_id: string;
  name: string;
  barcode: string;
  category: string;
  selling_price: number;
  min_stock: number;
  quantity: number;
  retail_value: number;
  is_low: boolean;
}

export interface BranchMovementItem {
  id: string;
  created_at: string;
  product_id: string;
  product_name: string;
  barcode: string;
  movement_type: MovementType;
  quantity_change: number;
  quantity_after: number;
  user_name: string;
  note: string | null;
}

export interface BranchSaleSummaryItem {
  id: string;
  receipt_number: number;
  created_at: string;
  cashier_name: string;
  payment_method: PaymentMethod;
  status: SaleStatus;
  total_amount: number;
  cash_received: number | null;
  change_amount: number | null;
}

export interface BranchTopProductItem {
  product_id: string;
  name: string;
  barcode: string;
  category: string;
  sold_qty: number;
  returned_qty: number;
  net_qty: number;
  net_revenue: number;
}

export interface BranchDailySummary {
  date: string;
  receiptCount: number;
  grossSales: number;
  returnsTotal: number;
  netSales: number;
}

export async function getBranchWarehouseData(): Promise<{
  profile: Profile;
  items: BranchStockItem[];
  movements: BranchMovementItem[];
}> {
  const profile = await requireCashier();
  const branchId = profile.branch_id!;

  const supabase = await createClient();
  const adminClient = createAdminClient();

  const [
    { data: inventoryRows, error: invErr },
    { data: productRows, error: prodErr },
    { data: movementRows, error: movErr },
  ] = await Promise.all([
    supabase
      .from("inventory")
      .select("product_id, quantity")
      .eq("branch_id", branchId),
    adminClient
      .from("products")
      .select("id, name, barcode, category, selling_price, min_stock, is_active")
      .eq("is_active", true)
      .order("name", { ascending: true }),
    adminClient
      .from("stock_movements")
      .select(
        "id, created_at, product_id, movement_type, quantity_change, quantity_after, note, product:products(name, barcode), user:profiles(full_name)"
      )
      .eq("branch_id", branchId)
      .order("created_at", { ascending: false })
      .limit(150),
  ]);

  if (invErr) throw new Error(invErr.message);
  if (prodErr) throw new Error(prodErr.message);
  if (movErr) throw new Error(movErr.message);

  const qtyMap = new Map<string, number>();
  for (const row of inventoryRows ?? []) {
    qtyMap.set(row.product_id, Number(row.quantity ?? 0));
  }

  const items: BranchStockItem[] = (productRows ?? []).map((p) => {
    const qty = qtyMap.get(p.id) ?? 0;
    const price = Number(p.selling_price ?? 0);
    const minStock = Number(p.min_stock ?? 0);
    return {
      product_id: p.id,
      name: p.name,
      barcode: p.barcode,
      category: p.category,
      selling_price: price,
      min_stock: minStock,
      quantity: qty,
      retail_value: qty * price,
      is_low: qty <= minStock,
    };
  });

  const movements: BranchMovementItem[] = (movementRows ?? []).map((m) => {
    const prod = unwrapOne(
      m.product as { name: string; barcode: string } | Array<{ name: string; barcode: string }> | null
    );
    const usr = unwrapOne(
      m.user as { full_name: string } | Array<{ full_name: string }> | null
    );
    return {
      id: m.id,
      created_at: m.created_at,
      product_id: m.product_id,
      product_name: prod?.name ?? "Tovar",
      barcode: prod?.barcode ?? "-",
      movement_type: m.movement_type as MovementType,
      quantity_change: Number(m.quantity_change ?? 0),
      quantity_after: Number(m.quantity_after ?? 0),
      user_name: usr?.full_name ?? "Tizim",
      note: m.note ?? null,
    };
  });

  return { profile, items, movements };
}

export async function getBranchSalesData(filters: {
  dateFrom: string;
  dateTo: string;
  search?: string;
}): Promise<{
  profile: Profile;
  sales: BranchSaleSummaryItem[];
  totalAmount: number;
  cashAmount: number;
  cardAmount: number;
}> {
  const profile = await requireCashier();
  const branchId = profile.branch_id!;
  const supabase = await createClient();

  const { fromIso, toIso } = tashkentDateRangeToIso(
    filters.dateFrom,
    filters.dateTo
  );

  let query = supabase
    .from("sales")
    .select(
      "id, receipt_number, created_at, payment_method, status, total_amount, cash_received, change_amount, cashier:profiles(full_name)"
    )
    .eq("branch_id", branchId)
    .gte("created_at", fromIso)
    .lte("created_at", toIso)
    .order("created_at", { ascending: false })
    .limit(300);

  const cleanSearch = (filters.search ?? "").trim().replace(/^#/, "");
  if (cleanSearch && /^\d+$/.test(cleanSearch)) {
    query = query.eq("receipt_number", Number(cleanSearch));
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  let totalAmount = 0;
  let cashAmount = 0;
  let cardAmount = 0;

  const sales: BranchSaleSummaryItem[] = (data ?? []).map((row) => {
    const cashier = unwrapOne(
      row.cashier as { full_name: string } | Array<{ full_name: string }> | null
    );
    const amount = Number(row.total_amount ?? 0);
    totalAmount += amount;
    if (row.payment_method === "card") {
      cardAmount += amount;
    } else {
      cashAmount += amount;
    }
    return {
      id: row.id,
      receipt_number: Number(row.receipt_number),
      created_at: row.created_at,
      cashier_name: cashier?.full_name ?? "Kassir",
      payment_method: row.payment_method as PaymentMethod,
      status: row.status as SaleStatus,
      total_amount: amount,
      cash_received:
        row.cash_received === null ? null : Number(row.cash_received),
      change_amount:
        row.change_amount === null ? null : Number(row.change_amount),
    };
  });

  return { profile, sales, totalAmount, cashAmount, cardAmount };
}

export async function getBranchReportsData(filters: {
  dateFrom: string;
  dateTo: string;
}): Promise<{
  profile: Profile;
  summary: {
    grossSales: number;
    returnsTotal: number;
    netSales: number;
    cashSales: number;
    cardSales: number;
    receiptCount: number;
    returnCount: number;
    itemsSoldNet: number;
  };
  topProducts: BranchTopProductItem[];
  dailyBreakdown: BranchDailySummary[];
  lowStockItems: BranchStockItem[];
}> {
  const profile = await requireCashier();
  const branchId = profile.branch_id!;
  const supabase = await createClient();
  const adminClient = createAdminClient();

  const { fromIso, toIso } = tashkentDateRangeToIso(
    filters.dateFrom,
    filters.dateTo
  );

  // Asosiy jadvallar RLS bilan himoyalangan (faqat joriy filial)
  const [
    { data: rlsSales, error: salesErr },
    { data: rlsReturns, error: retErr },
    warehouse,
  ] = await Promise.all([
    supabase
      .from("sales")
      .select("id, created_at, payment_method, total_amount")
      .eq("branch_id", branchId)
      .gte("created_at", fromIso)
      .lte("created_at", toIso),
    supabase
      .from("returns")
      .select("id, created_at")
      .eq("branch_id", branchId)
      .gte("created_at", fromIso)
      .lte("created_at", toIso),
    getBranchWarehouseData(),
  ]);

  if (salesErr) throw new Error(salesErr.message);
  if (retErr) throw new Error(retErr.message);

  const saleIds = (rlsSales ?? []).map((s) => s.id);
  const returnIds = (rlsReturns ?? []).map((r) => r.id);

  // Sotilgan va qaytarilgan satrlarni faqat joriy filial ID lari bo'yicha va tannarxsiz olamiz
  const [salesWithItemsRes, returnsWithItemsRes] = await Promise.all([
    saleIds.length > 0
      ? adminClient
          .from("sales")
          .select(
            "id, created_at, items:sale_items(product_id, product_name, barcode, quantity, line_total)"
          )
          .eq("branch_id", branchId)
          .in("id", saleIds)
      : Promise.resolve({ data: [], error: null }),
    returnIds.length > 0
      ? adminClient
          .from("returns")
          .select("id, created_at, items:return_items(product_id, quantity, line_total)")
          .eq("branch_id", branchId)
          .in("id", returnIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (salesWithItemsRes.error) throw new Error(salesWithItemsRes.error.message);
  if (returnsWithItemsRes.error) {
    throw new Error(returnsWithItemsRes.error.message);
  }

  const productLookup = new Map(
    warehouse.items.map((item) => [item.product_id, item])
  );

  let grossSales = 0;
  let cashSales = 0;
  let cardSales = 0;
  let itemsSold = 0;
  let returnsTotal = 0;
  let itemsReturned = 0;

  const dailyMap = new Map<string, BranchDailySummary>();
  const ensureDay = (day: string): BranchDailySummary => {
    const existing = dailyMap.get(day);
    if (existing) return existing;
    const created: BranchDailySummary = {
      date: day,
      receiptCount: 0,
      grossSales: 0,
      returnsTotal: 0,
      netSales: 0,
    };
    dailyMap.set(day, created);
    return created;
  };

  for (const s of rlsSales ?? []) {
    const amt = Number(s.total_amount ?? 0);
    grossSales += amt;
    if (s.payment_method === "card") cardSales += amt;
    else cashSales += amt;

    const day = getTashkentDateString(new Date(s.created_at));
    const dayEntry = ensureDay(day);
    dayEntry.receiptCount += 1;
    dayEntry.grossSales += amt;
  }

  const prodMap = new Map<string, BranchTopProductItem>();
  const ensureProd = (
    productId: string,
    fallbackName?: string,
    fallbackBarcode?: string
  ): BranchTopProductItem => {
    const existing = prodMap.get(productId);
    if (existing) return existing;
    const info = productLookup.get(productId);
    const created: BranchTopProductItem = {
      product_id: productId,
      name: info?.name ?? fallbackName ?? "Tovar",
      barcode: info?.barcode ?? fallbackBarcode ?? "-",
      category: info?.category ?? "-",
      sold_qty: 0,
      returned_qty: 0,
      net_qty: 0,
      net_revenue: 0,
    };
    prodMap.set(productId, created);
    return created;
  };

  for (const s of salesWithItemsRes.data ?? []) {
    const items = (s.items ?? []) as Array<{
      product_id: string;
      product_name: string;
      barcode: string;
      quantity: number;
      line_total: number;
    }>;
    for (const item of items) {
      const qty = Number(item.quantity ?? 0);
      const total = Number(item.line_total ?? 0);
      itemsSold += qty;
      const p = ensureProd(item.product_id, item.product_name, item.barcode);
      p.sold_qty += qty;
      p.net_qty += qty;
      p.net_revenue += total;
    }
  }

  for (const r of returnsWithItemsRes.data ?? []) {
    const day = getTashkentDateString(new Date(r.created_at));
    const dayEntry = ensureDay(day);
    const items = (r.items ?? []) as Array<{
      product_id: string;
      quantity: number;
      line_total: number;
    }>;
    for (const item of items) {
      const qty = Number(item.quantity ?? 0);
      const total = Number(item.line_total ?? 0);
      returnsTotal += total;
      itemsReturned += qty;
      dayEntry.returnsTotal += total;
      const p = ensureProd(item.product_id);
      p.returned_qty += qty;
      p.net_qty -= qty;
      p.net_revenue -= total;
    }
  }

  for (const d of dailyMap.values()) {
    d.netSales = d.grossSales - d.returnsTotal;
  }

  const topProducts = Array.from(prodMap.values())
    .sort((a, b) => b.net_qty - a.net_qty || b.net_revenue - a.net_revenue)
    .slice(0, 20);

  const dailyBreakdown = Array.from(dailyMap.values()).sort((a, b) =>
    b.date.localeCompare(a.date)
  );

  const lowStockItems = warehouse.items.filter((i) => i.is_low);

  return {
    profile,
    summary: {
      grossSales,
      returnsTotal,
      netSales: grossSales - returnsTotal,
      cashSales,
      cardSales,
      receiptCount: (rlsSales ?? []).length,
      returnCount: (rlsReturns ?? []).length,
      itemsSoldNet: itemsSold - itemsReturned,
    },
    topProducts,
    dailyBreakdown,
    lowStockItems,
  };
}
