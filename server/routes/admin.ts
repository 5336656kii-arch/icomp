import crypto from "crypto";
import ExcelJS from "exceljs";
import { Router } from "express";
import { requireAdminApi, setSessionCookies } from "../auth-middleware";
import { createAdminClient, createAnonClient } from "../supabase";
import {
  deriveAuthPassword,
  findAuthUserByPassword,
  hashPassword,
  MIN_PASSWORD_LENGTH,
} from "../pin-auth";
import { getDashboardData, getReportData } from "../reports";
import {
  getTashkentDateString,
  getTashkentDaysAgoString,
  getTashkentMonthStartString,
} from "../../src/lib/date-tz";
import { formatDateTimeUz } from "../../src/lib/format";
import { validateProductPayload } from "../../src/lib/product-helpers";
import type { MovementType, UserRole } from "../../src/types/database";

const MOVEMENT_LABELS: Record<MovementType, string> = {
  intake: "Ombor kirimi",
  sale: "Sotuv",
  return: "Qaytarish",
  transfer_out: "Ko'chirish (chiqim)",
  transfer_in: "Ko'chirish (kirim)",
};

function styleHeaderRow(row: ExcelJS.Row) {
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };
  row.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF2563EB" },
  };
  row.alignment = { vertical: "middle" };
  row.height = 24;
}

function autoFitColumns(sheet: ExcelJS.Worksheet) {
  sheet.columns.forEach((col) => {
    let maxLen = 12;
    col.eachCell?.({ includeEmpty: true }, (cell) => {
      const val = cell.value?.toString() ?? "";
      if (val.length + 3 > maxLen) maxLen = Math.min(val.length + 3, 45);
    });
    col.width = maxLen;
  });
}

export function createAdminRouter() {
  const router = Router();

  router.get("/api/admin/dashboard", async (req, res) => {
    const auth = await requireAdminApi(req, res);
    if (!auth.ok) return;

    try {
      const data = await getDashboardData(auth.supabase);
      return res.json(data);
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : "Ma'lumotlarni olishda xato",
      });
    }
  });

  router.get("/api/admin/products", async (req, res) => {
    const auth = await requireAdminApi(req, res);
    if (!auth.ok) return;

    const [{ data: products }, { data: branches }, { data: inventory }] =
      await Promise.all([
        auth.supabase
          .from("products")
          .select("*")
          .order("created_at", { ascending: false }),
        auth.supabase
          .from("branches")
          .select("*")
          .order("name", { ascending: true }),
        auth.supabase
          .from("inventory")
          .select("branch_id, product_id, quantity"),
      ]);

    return res.json({
      products: products ?? [],
      branches: branches ?? [],
      inventory: inventory ?? [],
    });
  });

  router.post("/api/admin/products", async (req, res) => {
    const auth = await requireAdminApi(req, res);
    if (!auth.ok) return;

    const parsed = validateProductPayload(
      (req.body ?? {}) as Record<string, unknown>
    );
    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }

    const { data: product, error } = await auth.supabase
      .from("products")
      .insert(parsed.data)
      .select("*")
      .single();

    if (error) {
      const msg =
        error.code === "23505"
          ? "Bu shtrix-kodli tovar allaqachon mavjud"
          : "Tovar qo'shishda xatolik: " + error.message;
      return res.status(400).json({ error: msg });
    }

    return res.status(201).json({ product });
  });

  router.patch("/api/admin/products", async (req, res) => {
    const auth = await requireAdminApi(req, res);
    if (!auth.ok) return;

    const body = (req.body ?? {}) as Record<string, unknown>;
    const id = String(body.id ?? "").trim();
    if (!id) {
      return res.status(400).json({ error: "Tovar ID si ko'rsatilmagan" });
    }

    const parsed = validateProductPayload(body);
    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }

    const { data: product, error } = await auth.supabase
      .from("products")
      .update(parsed.data)
      .eq("id", id)
      .select("*")
      .single();

    if (error) {
      const msg =
        error.code === "23505"
          ? "Bu shtrix-kod boshqa tovarda band"
          : "Tovarni yangilashda xatolik: " + error.message;
      return res.status(400).json({ error: msg });
    }

    return res.json({ product });
  });

  router.get("/api/admin/warehouse", async (req, res) => {
    const auth = await requireAdminApi(req, res);
    if (!auth.ok) return;

    const [
      { data: branches },
      { data: products },
      { data: inventory },
      { data: intakes },
    ] = await Promise.all([
      auth.supabase.from("branches").select("*").order("name", { ascending: true }),
      auth.supabase.from("products").select("*").order("name", { ascending: true }),
      auth.supabase
        .from("inventory")
        .select("branch_id, product_id, quantity, product:products(*)"),
      auth.supabase
        .from("stock_intakes")
        .select(
          "id, branch_id, product_id, quantity, purchase_price, note, created_at, product:products(name, barcode), user:profiles(full_name)"
        )
        .order("created_at", { ascending: false })
        .limit(40),
    ]);

    return res.json({
      branches: branches ?? [],
      products: products ?? [],
      inventory: inventory ?? [],
      intakes: intakes ?? [],
      currentAdminName: auth.profile.full_name,
    });
  });

  router.get("/api/admin/warehouse/lookup", async (req, res) => {
    const auth = await requireAdminApi(req, res);
    if (!auth.ok) return;

    const barcode = String(req.query.barcode ?? "").trim();
    const branchId = String(req.query.branchId ?? "").trim();

    if (!barcode) {
      return res.status(400).json({ error: "Shtrix-kod kiritilmagan" });
    }

    const { data: product, error } = await auth.supabase
      .from("products")
      .select("*")
      .eq("barcode", barcode)
      .maybeSingle();

    if (error) {
      return res
        .status(400)
        .json({ error: "Qidiruvda xatolik: " + error.message });
    }

    if (!product) {
      return res.json({ found: false, barcode });
    }

    let stockQuantity = 0;
    if (branchId) {
      const { data: inv } = await auth.supabase
        .from("inventory")
        .select("quantity")
        .eq("branch_id", branchId)
        .eq("product_id", product.id)
        .maybeSingle();
      stockQuantity = inv?.quantity ?? 0;
    }

    return res.json({ found: true, product, stockQuantity });
  });

  router.post("/api/admin/warehouse/intake", async (req, res) => {
    const auth = await requireAdminApi(req, res);
    if (!auth.ok) return;

    const branchId = String(req.body?.branchId ?? "").trim();
    const productId = String(req.body?.productId ?? "").trim();
    const quantity = Number(req.body?.quantity);
    const note = req.body?.note ? String(req.body.note).trim() : null;

    if (!branchId || !productId) {
      return res
        .status(400)
        .json({ error: "Filial va tovar tanlanishi shart" });
    }

    if (!Number.isInteger(quantity) || quantity <= 0) {
      return res
        .status(400)
        .json({ error: "Kirim miqdori musbat butun son bo'lishi kerak" });
    }

    const { data, error } = await auth.supabase.rpc("intake_stock", {
      p_branch_id: branchId,
      p_product_id: productId,
      p_quantity: quantity,
      p_note: note,
    });

    if (error) {
      return res
        .status(400)
        .json({ error: error.message || "Ombor kirimida xatolik" });
    }

    return res.status(201).json({ result: data });
  });

  router.post("/api/admin/warehouse/intake-new", async (req, res) => {
    const auth = await requireAdminApi(req, res);
    if (!auth.ok) return;

    const body = (req.body ?? {}) as Record<string, unknown>;
    const branchId = String(body.branchId ?? "").trim();
    const quantity = Number(body.quantity);
    const note = body.note ? String(body.note).trim() : null;

    if (!branchId) {
      return res.status(400).json({ error: "Filial tanlanmagan" });
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      return res
        .status(400)
        .json({ error: "Kirim miqdori musbat butun son bo'lishi kerak" });
    }

    const parsed = validateProductPayload(body);
    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }

    const { data: product, error: productError } = await auth.supabase
      .from("products")
      .insert(parsed.data)
      .select("*")
      .single();

    if (productError || !product) {
      const msg =
        productError?.code === "23505"
          ? "Bu shtrix-kodli tovar allaqachon mavjud"
          : "Tovar yaratishda xatolik: " + (productError?.message ?? "");
      return res.status(400).json({ error: msg });
    }

    const { data: intakeResult, error: intakeError } = await auth.supabase.rpc(
      "intake_stock",
      {
        p_branch_id: branchId,
        p_product_id: product.id,
        p_quantity: quantity,
        p_note: note,
      }
    );

    if (intakeError) {
      await auth.supabase.from("products").delete().eq("id", product.id);
      return res
        .status(400)
        .json({ error: "Kirim saqlashda xatolik: " + intakeError.message });
    }

    return res.status(201).json({ product, intake: intakeResult });
  });

  router.get("/api/admin/transfers", async (req, res) => {
    const auth = await requireAdminApi(req, res);
    if (!auth.ok) return;

    const [
      { data: branches },
      { data: products },
      { data: inventory },
      { data: transfers },
    ] = await Promise.all([
      auth.supabase.from("branches").select("*").order("name", { ascending: true }),
      auth.supabase.from("products").select("*").order("name", { ascending: true }),
      auth.supabase.from("inventory").select("branch_id, product_id, quantity"),
      auth.supabase
        .from("transfers")
        .select(
          "id, transfer_number, from_branch_id, to_branch_id, note, created_at, from_branch:branches!transfers_from_branch_id_fkey(name), to_branch:branches!transfers_to_branch_id_fkey(name), user:profiles(full_name), items:transfer_items(id, quantity, product:products(name, barcode))"
        )
        .order("created_at", { ascending: false })
        .limit(30),
    ]);

    return res.json({
      branches: branches ?? [],
      products: products ?? [],
      inventory: inventory ?? [],
      transfers: transfers ?? [],
      currentAdminName: auth.profile.full_name,
    });
  });

  router.post("/api/admin/transfers", async (req, res) => {
    const auth = await requireAdminApi(req, res);
    if (!auth.ok) return;

    const fromBranchId = String(req.body?.fromBranchId ?? "").trim();
    const toBranchId = String(req.body?.toBranchId ?? "").trim();
    const note = req.body?.note ? String(req.body.note).trim() : null;
    const items = Array.isArray(req.body?.items)
      ? (req.body.items as Array<{ product_id: string; quantity: number }>)
      : [];

    if (!fromBranchId || !toBranchId || fromBranchId === toBranchId) {
      return res.status(400).json({
        error: "Chiqim va kirim filiallari har xil bo'lishi shart",
      });
    }

    if (items.length === 0) {
      return res.status(400).json({ error: "Kamida bitta tovar tanlang" });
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

    const { data, error } = await auth.supabase.rpc("create_transfer", {
      p_from_branch_id: fromBranchId,
      p_to_branch_id: toBranchId,
      p_items: items,
      p_note: note,
    });

    if (error) {
      return res
        .status(400)
        .json({ error: error.message || "Ko'chirishda xatolik" });
    }

    return res.status(201).json({ transfer: data });
  });

  router.get("/api/admin/reports", async (req, res) => {
    const auth = await requireAdminApi(req, res);
    if (!auth.ok) return;

    const todayStr = getTashkentDateString();
    const monthStartStr = getTashkentMonthStartString();
    const weekAgoStr = getTashkentDaysAgoString(6);

    const dateFrom = String(req.query.dateFrom ?? monthStartStr);
    const dateTo = String(req.query.dateTo ?? todayStr);
    const branchId = String(req.query.branchId ?? "");
    const cashierId = String(req.query.cashierId ?? "");
    const productId = String(req.query.productId ?? "");

    const [report, { data: branches }, { data: users }, { data: products }] =
      await Promise.all([
        getReportData(auth.supabase, {
          dateFrom,
          dateTo,
          branchId,
          cashierId,
          productId,
        }),
        auth.supabase.from("branches").select("*").order("name", { ascending: true }),
        auth.supabase
          .from("profiles")
          .select("id, full_name, role, branch_id")
          .order("full_name", { ascending: true }),
        auth.supabase
          .from("products")
          .select("id, name, barcode")
          .order("name", { ascending: true }),
      ]);

    return res.json({
      report,
      branches: branches ?? [],
      users: users ?? [],
      products: products ?? [],
      todayStr,
      weekAgoStr,
      monthStartStr,
    });
  });

  router.get("/api/admin/reports/export", async (req, res) => {
    const auth = await requireAdminApi(req, res);
    if (!auth.ok) return;

    const dateFrom = String(req.query.dateFrom ?? getTashkentMonthStartString());
    const dateTo = String(req.query.dateTo ?? getTashkentDateString());
    const branchId = String(req.query.branchId ?? "");
    const cashierId = String(req.query.cashierId ?? "");
    const productId = String(req.query.productId ?? "");

    const report = await getReportData(
      auth.supabase,
      { dateFrom, dateTo, branchId, cashierId, productId },
      5000
    );

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "iComp POS";
    workbook.created = new Date();

    const salesSheet = workbook.addWorksheet("Savdo");
    salesSheet.addRow(["iComp — Savdo hisoboti"]);
    salesSheet.getRow(1).font = { bold: true, size: 14 };
    salesSheet.addRow([`Davr: ${dateFrom} — ${dateTo}`]);
    salesSheet.addRow(["Umumiy savdo (so'm)", Math.round(report.summary.grossSales)]);
    salesSheet.addRow(["Qaytarishlar (so'm)", Math.round(report.summary.returnsTotal)]);
    salesSheet.addRow(["Sof savdo (so'm)", Math.round(report.summary.netSales)]);
    salesSheet.addRow(["Tannarx (so'm)", Math.round(report.summary.netCost)]);
    salesSheet.addRow(["Sof foyda (so'm)", Math.round(report.summary.netProfit)]);
    salesSheet.addRow(["Cheklar soni", report.summary.receiptCount]);
    salesSheet.addRow([]);

    const salesHeader = salesSheet.addRow([
      "Chek №",
      "Sana va vaqt",
      "Filial",
      "Kassir",
      "To'lov turi",
      "Holat",
      "Miqdor (dona)",
      "Summa (so'm)",
      "Foyda (so'm)",
    ]);
    styleHeaderRow(salesHeader);

    for (const s of report.sales) {
      const row = salesSheet.addRow([
        s.receipt_number,
        formatDateTimeUz(s.created_at),
        s.branch_name,
        s.cashier_name,
        s.payment_method === "cash" ? "Naqd" : "Karta",
        s.status === "completed"
          ? "Sotilgan"
          : s.status === "partially_returned"
            ? "Qisman qaytgan"
            : "To'liq qaytgan",
        s.filtered_qty,
        Math.round(s.filtered_amount),
        Math.round(s.filtered_profit),
      ]);
      row.getCell(8).numFmt = "#,##0";
      row.getCell(9).numFmt = "#,##0";
    }
    autoFitColumns(salesSheet);

    const prodSheet = workbook.addWorksheet("Tovarlar foydasi");
    const prodHeader = prodSheet.addRow([
      "Tovar nomi",
      "Shtrix-kod",
      "Kategoriya",
      "Sotildi",
      "Qaytdi",
      "Sof soni",
      "Sof savdo (so'm)",
      "Tannarx (so'm)",
      "Sof foyda (so'm)",
    ]);
    styleHeaderRow(prodHeader);

    for (const p of report.byProduct) {
      const row = prodSheet.addRow([
        p.name,
        p.barcode,
        p.category,
        p.sold_qty,
        p.returned_qty,
        p.net_qty,
        Math.round(p.net_revenue),
        Math.round(p.net_cost),
        Math.round(p.net_profit),
      ]);
      row.getCell(7).numFmt = "#,##0";
      row.getCell(8).numFmt = "#,##0";
      row.getCell(9).numFmt = "#,##0";
    }
    autoFitColumns(prodSheet);

    const stockSheet = workbook.addWorksheet("Ombor qoldig'i");
    const stockHeader = stockSheet.addRow([
      "Filial",
      "Tovar nomi",
      "Shtrix-kod",
      "Kategoriya",
      "Qoldiq (dona)",
      "Min. qoldiq",
      "Kelish narxi",
      "Sotish narxi",
      "Ombor qiymati (kelish)",
      "Ombor qiymati (sotish)",
    ]);
    styleHeaderRow(stockHeader);

    for (const st of report.stockBalance) {
      const row = stockSheet.addRow([
        st.branch_name,
        st.product_name,
        st.barcode,
        st.category,
        st.quantity,
        st.min_stock,
        Math.round(st.purchase_price),
        Math.round(st.selling_price),
        Math.round(st.cost_value),
        Math.round(st.retail_value),
      ]);
      [7, 8, 9, 10].forEach((c) => {
        row.getCell(c).numFmt = "#,##0";
      });
    }
    autoFitColumns(stockSheet);

    const movSheet = workbook.addWorksheet("Harakatlar");
    const movHeader = movSheet.addRow([
      "Sana va vaqt",
      "Filial",
      "Tovar nomi",
      "Shtrix-kod",
      "Harakat turi",
      "O'zgarish",
      "Keyingi qoldiq",
      "Xodim",
      "Izoh",
    ]);
    styleHeaderRow(movHeader);

    for (const m of report.movements) {
      movSheet.addRow([
        formatDateTimeUz(m.created_at),
        m.branch_name,
        m.product_name,
        m.barcode,
        MOVEMENT_LABELS[m.movement_type],
        m.quantity_change,
        m.quantity_after,
        m.user_name,
        m.note ?? "",
      ]);
    }
    autoFitColumns(movSheet);

    const buffer = await workbook.xlsx.writeBuffer();
    const fileName = `iComp-hisobot-${dateFrom}_${dateTo}.xlsx`;

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${fileName}"`
    );
    return res.send(Buffer.from(buffer as ArrayBuffer));
  });

  router.get("/api/admin/users", async (req, res) => {
    const auth = await requireAdminApi(req, res);
    if (!auth.ok) return;

    const [{ data: usersData }, { data: branchesData }] = await Promise.all([
      auth.supabase
        .from("profiles")
        .select("*, branch:branches(*)")
        .order("created_at", { ascending: false }),
      auth.supabase
        .from("branches")
        .select("*")
        .order("name", { ascending: true }),
    ]);

    return res.json({
      users: usersData ?? [],
      branches: branchesData ?? [],
      currentUserId: auth.profile.id,
    });
  });

  router.post("/api/admin/users", async (req, res) => {
    const auth = await requireAdminApi(req, res);
    if (!auth.ok) return;

    const fullName = String(req.body?.fullName ?? "").trim();
    const rawPassword = String(req.body?.password ?? "");
    const role: UserRole = req.body?.role === "admin" ? "admin" : "cashier";
    const branchId = role === "cashier" ? (req.body?.branchId ?? null) : null;

    if (fullName.length < 2) {
      return res.status(400).json({
        error: "F.I.Sh kamida 2 ta belgidan iborat bo'lishi kerak",
      });
    }

    if (rawPassword.length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({
        error: `Parol kamida ${MIN_PASSWORD_LENGTH} ta belgidan iborat bo'lishi kerak`,
      });
    }

    if (role === "cashier" && !branchId) {
      return res.status(400).json({
        error: "Kassir uchun filialni tanlash majburiy",
      });
    }

    let adminClient;
    try {
      adminClient = createAdminClient();
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : "Server kaliti sozlanmagan",
      });
    }

    try {
      const duplicate = await findAuthUserByPassword(adminClient, rawPassword);
      if (duplicate) {
        return res.status(400).json({
          error: "Bu parol boshqa hisobda band. Boshqa parol kiriting.",
        });
      }
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : "Parol tekshiruvida xato",
      });
    }

    const pwHash = hashPassword(rawPassword);
    const authPassword = deriveAuthPassword(rawPassword);
    const internalEmail = `user-${crypto.randomUUID()}@pos.icomp.uz`;

    const { data: createdAuth, error: authError } =
      await adminClient.auth.admin.createUser({
        email: internalEmail,
        password: authPassword,
        email_confirm: true,
        app_metadata: { pw_hash: pwHash },
        user_metadata: { full_name: fullName },
      });

    if (authError || !createdAuth.user) {
      return res.status(400).json({
        error: authError?.message || "Foydalanuvchi yaratishda xatolik",
      });
    }

    const newUserId = createdAuth.user.id;
    const { data: profile, error: profileError } = await adminClient
      .from("profiles")
      .insert({
        id: newUserId,
        full_name: fullName,
        email: internalEmail,
        role,
        branch_id: branchId,
        is_active: true,
      })
      .select("*, branch:branches(*)")
      .single();

    if (profileError) {
      await adminClient.auth.admin.deleteUser(newUserId);
      return res.status(400).json({
        error: "Profil saqlashda xatolik: " + profileError.message,
      });
    }

    return res.status(201).json({ user: profile });
  });

  router.patch("/api/admin/users", async (req, res) => {
    const auth = await requireAdminApi(req, res);
    if (!auth.ok) return;

    const id = String(req.body?.id ?? "").trim();
    if (!id) {
      return res
        .status(400)
        .json({ error: "Foydalanuvchi ID si ko'rsatilmagan" });
    }

    const fullName = String(req.body?.fullName ?? "").trim();
    const role: UserRole = req.body?.role === "admin" ? "admin" : "cashier";
    const branchId = role === "cashier" ? (req.body?.branchId ?? null) : null;
    const isActive = Boolean(req.body?.isActive);
    const rawNewPassword = req.body?.password ? String(req.body.password) : "";

    if (fullName.length < 2) {
      return res.status(400).json({
        error: "F.I.Sh kamida 2 ta belgidan iborat bo'lishi kerak",
      });
    }

    if (role === "cashier" && !branchId) {
      return res.status(400).json({
        error: "Kassir uchun filialni tanlash majburiy",
      });
    }

    if (id === auth.profile.id && (!isActive || role !== "admin")) {
      return res.status(400).json({
        error: "O'zingizning admin hisobingizni o'chirib bo'lmaydi",
      });
    }

    if (rawNewPassword && rawNewPassword.length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({
        error: `Yangi parol kamida ${MIN_PASSWORD_LENGTH} ta belgidan iborat bo'lishi kerak`,
      });
    }

    let adminClient;
    try {
      adminClient = createAdminClient();
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : "Server kaliti sozlanmagan",
      });
    }

    let authPasswordToRefresh: string | null = null;
    if (rawNewPassword) {
      try {
        const conflict = await findAuthUserByPassword(
          adminClient,
          rawNewPassword,
          id
        );
        if (conflict) {
          return res.status(400).json({
            error: "Bu parol boshqa hisobda band. Boshqa parol kiriting.",
          });
        }
      } catch (err) {
        return res.status(500).json({
          error:
            err instanceof Error
              ? err.message
              : "Parolni tekshirishda xatolik",
        });
      }

      const { data: targetRes } = await adminClient.auth.admin.getUserById(id);
      const existingMeta = { ...(targetRes?.user?.app_metadata ?? {}) };
      delete existingMeta.pin_lookup;

      const newPwHash = hashPassword(rawNewPassword);
      const newAuthPassword = deriveAuthPassword(rawNewPassword);

      const { error: pwError } = await adminClient.auth.admin.updateUserById(
        id,
        {
          password: newAuthPassword,
          app_metadata: {
            ...existingMeta,
            pw_hash: newPwHash,
          },
        }
      );
      if (pwError) {
        return res.status(400).json({
          error: "Parolni yangilashda xatolik: " + pwError.message,
        });
      }

      authPasswordToRefresh = newAuthPassword;
    }

    const { data: updated, error: updateError } = await adminClient
      .from("profiles")
      .update({
        full_name: fullName,
        role,
        branch_id: branchId,
        is_active: isActive,
      })
      .eq("id", id)
      .select("*, branch:branches(*)")
      .single();

    if (updateError) {
      return res.status(400).json({
        error: "Profilni yangilashda xatolik: " + updateError.message,
      });
    }

    if (authPasswordToRefresh && id === auth.profile.id && updated?.email) {
      const anon = createAnonClient();
      const { data: refreshed } = await anon.auth.signInWithPassword({
        email: updated.email,
        password: authPasswordToRefresh,
      });
      if (refreshed?.session) {
        setSessionCookies(res, refreshed.session);
      }
    }

    return res.json({ user: updated });
  });

  router.patch("/api/admin/branches", async (req, res) => {
    const auth = await requireAdminApi(req, res);
    if (!auth.ok) return;

    const id = String(req.body?.id ?? "").trim();
    const name = String(req.body?.name ?? "").trim();
    const address = req.body?.address ? String(req.body.address).trim() : null;
    const phone = req.body?.phone ? String(req.body.phone).trim() : null;

    if (!id || name.length < 2) {
      return res
        .status(400)
        .json({ error: "Filial nomi kamida 2 ta belgi bo'lishi kerak" });
    }

    const { data: branch, error } = await auth.supabase
      .from("branches")
      .update({ name, address, phone })
      .eq("id", id)
      .select("*")
      .single();

    if (error) {
      return res.status(400).json({
        error: "Filialni yangilashda xatolik: " + error.message,
      });
    }

    return res.json({ branch });
  });

  return router;
}
