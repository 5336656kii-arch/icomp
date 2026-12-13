import { Router } from "express";
import { requireCashierApi } from "../auth-middleware";
import {
  getBranchReportsData,
  getBranchSalesData,
  getBranchWarehouseData,
} from "../branch-data";
import {
  getTashkentDateString,
  getTashkentDaysAgoString,
  getTashkentMonthStartString,
} from "../../src/lib/date-tz";
import type { PaymentMethod } from "../../src/types/database";

export function createCashierRouter() {
  const router = Router();

  router.get("/api/cashier/catalog", async (req, res) => {
    const auth = await requireCashierApi(req, res);
    if (!auth.ok) return;

    const q = String(req.query.q ?? "").trim();
    const { data, error } = await auth.supabase.rpc("get_cashier_catalog", {
      p_search: q,
    });

    if (error) {
      return res.status(400).json({
        error: error.message || "Katalogni yuklashda xatolik",
      });
    }

    return res.json({ products: data ?? [] });
  });

  router.get("/api/cashier/lookup", async (req, res) => {
    const auth = await requireCashierApi(req, res);
    if (!auth.ok) return;

    const barcode = String(req.query.barcode ?? "").trim();
    if (!barcode) {
      return res.status(400).json({ error: "Shtrix-kod kiritilmagan" });
    }

    const { data, error } = await auth.supabase.rpc(
      "get_cashier_product_by_barcode",
      { p_barcode: barcode }
    );

    if (error) {
      return res.status(400).json({
        error: error.message || "Tovarni qidirishda xatolik",
      });
    }

    const rows = Array.isArray(data) ? data : [];
    if (rows.length === 0) {
      return res.json({ found: false, barcode });
    }

    return res.json({ found: true, product: rows[0] });
  });

  router.get("/api/cashier/sales", async (req, res) => {
    const auth = await requireCashierApi(req, res);
    if (!auth.ok) return;

    const search = String(req.query.search ?? "").trim();
    const { data, error } = await auth.supabase.rpc("get_cashier_sales", {
      p_search: search,
    });

    if (error) {
      return res.status(400).json({
        error: error.message || "Sotuvlarni yuklashda xatolik",
      });
    }

    return res.json({ sales: data ?? [] });
  });

  router.post("/api/cashier/sales", async (req, res) => {
    const auth = await requireCashierApi(req, res);
    if (!auth.ok) return;

    const paymentMethod: PaymentMethod =
      req.body?.paymentMethod === "card" ? "card" : "cash";
    const cashReceived =
      paymentMethod === "cash" &&
      req.body?.cashReceived !== null &&
      req.body?.cashReceived !== undefined
        ? Number(req.body.cashReceived)
        : null;
    const items = Array.isArray(req.body?.items)
      ? (req.body.items as Array<{ product_id: string; quantity: number }>)
      : [];

    if (items.length === 0) {
      return res.status(400).json({ error: "Savat bo'sh" });
    }

    for (const item of items) {
      if (
        !item.product_id ||
        !Number.isInteger(Number(item.quantity)) ||
        Number(item.quantity) <= 0
      ) {
        return res.status(400).json({
          error: "Har bir tovar soni musbat butun son bo'lishi kerak",
        });
      }
    }

    const { data, error } = await auth.supabase.rpc("create_sale", {
      p_payment_method: paymentMethod,
      p_cash_received: cashReceived,
      p_items: items,
    });

    if (error) {
      return res.status(400).json({
        error: error.message || "Sotuvni saqlashda xatolik",
      });
    }

    return res.status(201).json({ sale: data });
  });

  router.get("/api/cashier/sales/:id", async (req, res) => {
    const auth = await requireCashierApi(req, res);
    if (!auth.ok) return;

    const id = String(req.params.id ?? "").trim();
    if (!id) {
      return res.status(400).json({ error: "Sotuv ID si ko'rsatilmagan" });
    }

    const { data, error } = await auth.supabase.rpc("get_cashier_sale_detail", {
      p_sale_id: id,
    });

    if (error) {
      return res.status(400).json({
        error: error.message || "Chek ma'lumotlarini olishda xatolik",
      });
    }

    return res.json({ sale: data });
  });

  router.post("/api/cashier/returns", async (req, res) => {
    const auth = await requireCashierApi(req, res);
    if (!auth.ok) return;

    const saleId = String(req.body?.saleId ?? "").trim();
    const reason = req.body?.reason ? String(req.body.reason).trim() : null;
    const items = Array.isArray(req.body?.items)
      ? (req.body.items as Array<{ sale_item_id: string; quantity: number }>)
      : [];

    if (!saleId) {
      return res.status(400).json({ error: "Sotuv tanlanmagan" });
    }

    if (items.length === 0) {
      return res
        .status(400)
        .json({ error: "Qaytariladigan tovarlarni tanlang" });
    }

    for (const item of items) {
      if (
        !item.sale_item_id ||
        !Number.isInteger(Number(item.quantity)) ||
        Number(item.quantity) <= 0
      ) {
        return res.status(400).json({
          error: "Qaytarish soni musbat butun son bo'lishi kerak",
        });
      }
    }

    const { data, error } = await auth.supabase.rpc("process_return", {
      p_sale_id: saleId,
      p_items: items,
      p_reason: reason,
    });

    if (error) {
      return res.status(400).json({
        error: error.message || "Qaytarishni saqlashda xatolik",
      });
    }

    return res.status(201).json({ result: data });
  });

  router.get("/api/cashier/warehouse", async (req, res) => {
    const auth = await requireCashierApi(req, res);
    if (!auth.ok) return;

    try {
      const data = await getBranchWarehouseData(auth.profile, auth.supabase);
      return res.json(data);
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : "Ombor yuklashda xato",
      });
    }
  });

  router.get("/api/cashier/sales-history", async (req, res) => {
    const auth = await requireCashierApi(req, res);
    if (!auth.ok) return;

    const todayStr = getTashkentDateString();
    const weekAgoStr = getTashkentDaysAgoString(6);
    const monthStartStr = getTashkentMonthStartString();

    const dateFrom = String(req.query.dateFrom ?? weekAgoStr);
    const dateTo = String(req.query.dateTo ?? todayStr);
    const search = String(req.query.search ?? "");

    try {
      const data = await getBranchSalesData(auth.profile, auth.supabase, {
        dateFrom,
        dateTo,
        search,
      });
      return res.json({
        ...data,
        dateFrom,
        dateTo,
        search,
        todayStr,
        weekAgoStr,
        monthStartStr,
      });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : "Sotuvlar yuklashda xato",
      });
    }
  });

  router.get("/api/cashier/reports", async (req, res) => {
    const auth = await requireCashierApi(req, res);
    if (!auth.ok) return;

    const todayStr = getTashkentDateString();
    const weekAgoStr = getTashkentDaysAgoString(6);
    const monthStartStr = getTashkentMonthStartString();

    const dateFrom = String(req.query.dateFrom ?? monthStartStr);
    const dateTo = String(req.query.dateTo ?? todayStr);

    try {
      const data = await getBranchReportsData(auth.profile, auth.supabase, {
        dateFrom,
        dateTo,
      });
      return res.json({
        ...data,
        dateFrom,
        dateTo,
        todayStr,
        weekAgoStr,
        monthStartStr,
      });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : "Hisobot yuklashda xato",
      });
    }
  });

  return router;
}
