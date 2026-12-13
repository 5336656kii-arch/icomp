import type {
  Branch,
  MovementType,
  PaymentMethod,
  SaleStatus,
} from "./database";

export interface ReportFilters {
  dateFrom: string;
  dateTo: string;
  branchId: string;
  cashierId: string;
  productId: string;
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

export interface WindowsPrinterInfo {
  name: string;
  driverName: string;
  portName: string;
  workOffline: boolean;
  isDefault: boolean;
}
