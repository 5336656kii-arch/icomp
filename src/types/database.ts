export type UserRole = "admin" | "cashier";

export type PaymentMethod = "cash" | "card";

export type SaleStatus = "completed" | "partially_returned" | "returned";

export type MovementType =
  | "intake"
  | "sale"
  | "return"
  | "transfer_out"
  | "transfer_in";

export interface Branch {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  created_at: string;
}

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  branch_id: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  branch?: Branch | null;
}

export interface Product {
  id: string;
  name: string;
  barcode: string;
  category: string;
  purchase_price: number;
  selling_price: number;
  min_stock: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CashierProduct {
  id: string;
  name: string;
  barcode: string;
  category: string;
  selling_price: number;
  stock_quantity: number;
}
