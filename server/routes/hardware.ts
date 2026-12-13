import { Router } from "express";
import { requireActiveApi } from "../auth-middleware";
import {
  listWindowsPrinters,
  pickRecommendedXpPrinter,
  printReceiptDirectWindows,
  setDefaultWindowsPrinter,
} from "../windows-printers";
import type { Branch } from "../../src/types/database";
import type { ReceiptData } from "../../src/components/receipt-80mm";

export function createHardwareRouter() {
  const router = Router();

  router.get("/api/hardware/state", async (req, res) => {
    const auth = await requireActiveApi(req, res);
    if (!auth.ok) return;

    let sampleBranch: Branch | null = auth.profile.branch ?? null;
    if (!sampleBranch) {
      const { data } = await auth.supabase
        .from("branches")
        .select("*")
        .order("name", { ascending: true })
        .limit(1)
        .maybeSingle();
      sampleBranch = (data as Branch | null) ?? null;
    }

    const printers = await listWindowsPrinters();
    const recommended = pickRecommendedXpPrinter(printers);

    return res.json({
      profile: auth.profile,
      sampleBranch,
      initialPrinters: printers,
      initialRecommendedPrinter:
        recommended && !recommended.workOffline ? recommended.name : null,
    });
  });

  router.get("/api/hardware/printers", async (req, res) => {
    const auth = await requireActiveApi(req, res);
    if (!auth.ok) return;

    const printers = await listWindowsPrinters();
    const recommended = pickRecommendedXpPrinter(printers);

    return res.json({
      printers,
      recommendedPrinterName: recommended?.name ?? null,
    });
  });

  router.post("/api/hardware/set-default", async (req, res) => {
    const auth = await requireActiveApi(req, res);
    if (!auth.ok) return;

    const printerName = String(req.body?.printerName ?? "").trim();
    if (!printerName) {
      return res.status(400).json({ error: "Printer nomi tanlanmagan" });
    }

    try {
      const printer = await setDefaultWindowsPrinter(printerName);
      return res.json({ printer });
    } catch (err) {
      return res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : "Asosiy printerni o'rnatishda xatolik",
      });
    }
  });

  router.post("/api/hardware/print-direct", async (req, res) => {
    const auth = await requireActiveApi(req, res);
    if (!auth.ok) return;

    const receipt = req.body?.receipt as ReceiptData | undefined;
    if (!receipt || !Array.isArray(receipt.items)) {
      return res.status(400).json({ error: "Chek ma'lumotlari to'liq emas" });
    }

    try {
      const result = await printReceiptDirectWindows(
        req.body?.printerName ?? null,
        receipt
      );
      return res.json({ ok: true, printerName: result.printerName });
    } catch (err) {
      return res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : "Printerga yuborishda xatolik",
      });
    }
  });

  return router;
}
