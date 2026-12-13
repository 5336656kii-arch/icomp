"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import {
  ArrowLeft,
  Barcode,
  CheckCircle2,
  Printer,
  RotateCcw,
  Terminal,
  Trash2,
  AlertCircle,
  RefreshCw,
  Loader2,
  Usb,
  Star,
} from "lucide-react";
import { useBarcodeScanner, type ScanMeta } from "@/hooks/use-barcode-scanner";
import { BrandLogo, STORE_NAME } from "@/components/brand-logo";
import { Receipt80mm, type ReceiptData } from "@/components/receipt-80mm";
import {
  savePrinterPrefs,
  useSavedPrintSetting,
  type PrintMode,
} from "@/lib/printer-prefs";
import type { WindowsPrinterInfo } from "@/lib/windows-printers";
import type { Branch, Profile } from "@/types/database";

interface ScanLogItem {
  id: number;
  code: string;
  time: string;
  sourceLabel: string;
  durationMs: number;
  charCount: number;
}

const SOURCE_LABELS: Record<ScanMeta["source"], string> = {
  input: "Skaner maydonidan",
  "burst-intercept": "Boshqa maydondan ushlab olindi",
  "global-capture": "Sahifadan ushlab olindi",
};

export function HardwareClient({
  profile,
  sampleBranch,
  initialPrinters,
  initialRecommendedPrinter,
}: {
  profile: Profile;
  sampleBranch: Branch | null;
  initialPrinters: WindowsPrinterInfo[];
  initialRecommendedPrinter: string | null;
}) {
  const [logs, setLogs] = useState<ScanLogItem[]>([]);
  const [testQty, setTestQty] = useState("1");
  const [printMessage, setPrintMessage] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const [printers, setPrinters] = useState<WindowsPrinterInfo[]>(initialPrinters);
  const [loadingPrinters, setLoadingPrinters] = useState(false);
  const { mode: printMode, printerName: selectedPrinter } = useSavedPrintSetting(
    initialRecommendedPrinter ? "direct" : "browser",
    initialRecommendedPrinter ?? ""
  );
  const [printingDirect, setPrintingDirect] = useState(false);
  const [settingDefault, setSettingDefault] = useState<string | null>(null);

  const loadPrinters = useCallback(async () => {
    setLoadingPrinters(true);
    try {
      const res = await fetch("/api/hardware/printers");
      if (!res.ok) return;
      const json = await res.json();
      const list = (json.printers as WindowsPrinterInfo[]) ?? [];
      setPrinters(list);
    } finally {
      setLoadingPrinters(false);
    }
  }, []);

  const handleScan = useCallback((code: string, meta: ScanMeta) => {
    const nowLabel = new Intl.DateTimeFormat("uz-UZ", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).format(new Date());

    setLogs((prev) => [
      {
        id: Date.now() + Math.random(),
        code,
        time: nowLabel,
        sourceLabel: SOURCE_LABELS[meta.source],
        durationMs: meta.durationMs,
        charCount: meta.charCount,
      },
      ...prev.slice(0, 14),
    ]);
  }, []);

  const { scanInputProps, isFocused, focusScanInput } = useBarcodeScanner({
    enabled: true,
    onScan: handleScan,
  });

  const sampleReceipt = useMemo<ReceiptData>(
    () => ({
      storeName: STORE_NAME,
      branchName: sampleBranch?.name ?? "1-filial (Markaziy)",
      branchAddress: sampleBranch?.address ?? "Toshkent sh., Chilonzor tumani",
      branchPhone: sampleBranch?.phone ?? "+998 90 000 00 01",
      receiptNumber: "TEST-001",
      createdAt: new Date().toISOString(),
      cashierName: profile.full_name,
      paymentMethod: "cash",
      cashReceived: 1000000,
      changeAmount: 150000,
      totalAmount: 850000,
      items: [
        {
          productName: "Kingston NV2 1TB SSD NVMe",
          quantity: 1,
          unitPrice: 750000,
          lineTotal: 750000,
        },
        {
          productName: "Logitech M185 Simsiz sichqoncha",
          quantity: 1,
          unitPrice: 100000,
          lineTotal: 100000,
        },
      ],
    }),
    [profile.full_name, sampleBranch]
  );

  function updateMode(nextMode: PrintMode, nextPrinter = selectedPrinter) {
    savePrinterPrefs({
      mode: nextMode,
      printerName: nextPrinter || null,
    });
    focusScanInput();
  }

  async function handleSetDefaultPrinter(name: string) {
    setSettingDefault(name);
    setPrintMessage(null);
    try {
      const res = await fetch("/api/hardware/set-default", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ printerName: name }),
      });
      const json = await res.json();
      if (!res.ok) {
        setPrintMessage({
          type: "err",
          text: json.error ?? "Asosiy printer o'rnatishda xatolik",
        });
        return;
      }
      setPrintMessage({
        type: "ok",
        text: `"${name}" Windows asosiy printeri qilib belgilandi.`,
      });
      updateMode(printMode, name);
      await loadPrinters();
    } catch {
      setPrintMessage({
        type: "err",
        text: "Server bilan bog'lanishda xatolik",
      });
    } finally {
      setSettingDefault(null);
      focusScanInput();
    }
  }

  async function handleTestPrint() {
    setPrintMessage(null);

    if (printMode === "direct") {
      setPrintingDirect(true);
      try {
        const res = await fetch("/api/hardware/print-direct", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            printerName: selectedPrinter || null,
            receipt: sampleReceipt,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          setPrintMessage({
            type: "err",
            text: json.error ?? "Printerga yuborishda xatolik",
          });
          return;
        }
        setPrintMessage({
          type: "ok",
          text: `Test chek to'g'ridan-to'g'ri "${json.printerName}" printeriga chiqarildi!`,
        });
      } catch {
        setPrintMessage({
          type: "err",
          text: "Server bilan bog'lanishda xatolik",
        });
      } finally {
        setPrintingDirect(false);
        focusScanInput();
      }
      return;
    }

    try {
      window.print();
      setPrintMessage({
        type: "ok",
        text: "Brauzer orqali chop etish buyrug'i yuborildi.",
      });
    } catch {
      setPrintMessage({
        type: "err",
        text: "Chop etishda xatolik yuz berdi. Printer ulanishini tekshiring.",
      });
    } finally {
      focusScanInput();
    }
  }

  const backHref = profile.role === "admin" ? "/admin" : "/cashier";

  return (
    <>
      <div className="no-print min-h-screen bg-slate-50 p-4 sm:p-6 lg:p-8">
        <div className="mx-auto max-w-6xl space-y-6">
          {/* Yuqori panel */}
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="mb-2 flex items-center gap-3">
                <BrandLogo size="sm" />
                <span className="text-slate-300">•</span>
                <Link
                  href={backHref}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Orqaga qaytish</span>
                </Link>
              </div>
              <h1 className="text-2xl font-bold text-slate-900">
                Qurilmalarni tekshirish
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                USB shtrix-kod skaner va 80mm chek printerini (Xprinter XP-365B)
                shu sahifada ulang va sinab ko&apos;ring.
              </p>
            </div>

            <button
              type="button"
              onClick={focusScanInput}
              className="inline-flex items-center gap-2 self-start rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Skanerga fokus qaytarish</span>
            </button>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* 1. Shtrix-kod skanerini tekshirish */}
            <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    <Barcode className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      1. Shtrix-kod skaneri
                    </h2>
                    <p className="text-xs text-slate-500">
                      USB klaviatura rejimi (Enter bilan)
                    </p>
                  </div>
                </div>

                {isFocused ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Fokus faol
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                    <AlertCircle className="h-3.5 w-3.5" />
                    Fokus boshqa joyda
                  </span>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Skaner maydoni (avto-fokus)
                  </label>
                  <input
                    {...scanInputProps}
                    type="text"
                    placeholder="Shtrix-kodni skaner qiling..."
                    className="w-full rounded-xl border-2 border-blue-500 bg-blue-50/30 px-3.5 py-2.5 font-mono text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-200"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Soni (sinov maydoni)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={testQty}
                    onChange={(e) =>
                      setTestQty(e.target.value.replace(/[^\d]/g, ""))
                    }
                    placeholder="1"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <p className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-600">
                <strong>Sinov usuli:</strong> Kursorni ataylab{" "}
                <em>&quot;Soni (sinov maydoni)&quot;</em> ichiga qo&apos;yib,
                skanerni bosib ko&apos;ring. Tizim shtrix-kodni ushlab oladi,{" "}
                <strong>Soni maydonini buzmaydi</strong> va fokusni avtomatik
                skanerga qaytaradi.
              </p>

              <div className="flex items-center justify-between pt-1">
                <h3 className="text-sm font-semibold text-slate-800">
                  Oxirgi skanlar ({logs.length})
                </h3>
                {logs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setLogs([]);
                      focusScanInput();
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Tozalash</span>
                  </button>
                )}
              </div>

              {logs.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
                  Hali skan qilinmadi. Skaner yordamida biror tovar shtrix-kodini
                  o&apos;qiting (yoki kod yozib Enter bosing).
                </div>
              ) : (
                <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                  {logs.map((item, idx) => (
                    <div
                      key={item.id}
                      className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm ${
                        idx === 0
                          ? "border-emerald-200 bg-emerald-50/70"
                          : "border-slate-200 bg-white"
                      }`}
                    >
                      <div>
                        <p className="font-mono font-bold text-slate-900">
                          {item.code}
                        </p>
                        <p className="text-xs text-slate-500">
                          {item.sourceLabel} • {item.charCount} belgi
                          {item.durationMs > 0 ? ` • ${item.durationMs} ms` : ""}
                        </p>
                      </div>
                      <span className="font-mono text-xs text-slate-500">
                        {item.time}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* 2. 80mm Chek printeri (Xprinter XP-365B) */}
            <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    <Printer className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      2. Chek printeri (XP-365B)
                    </h2>
                    <p className="text-xs text-slate-500">
                      Windows USB drayver va 80mm chek chop etish
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={printingDirect}
                  onClick={handleTestPrint}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
                >
                  {printingDirect ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Printer className="h-4 w-4" />
                  )}
                  <span>Test chek chop etish</span>
                </button>
              </div>

              {/* Chop etish rejimi */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => updateMode("direct")}
                  className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                    printMode === "direct"
                      ? "border-blue-600 bg-blue-600 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <Usb className="h-4 w-4" />
                  <span>To&apos;g&apos;ridan-to&apos;g&apos;ri USB (oynasiz)</span>
                </button>

                <button
                  type="button"
                  onClick={() => updateMode("browser")}
                  className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                    printMode === "browser"
                      ? "border-blue-600 bg-blue-600 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <Printer className="h-4 w-4" />
                  <span>Brauzer orqali (80mm CSS)</span>
                </button>
              </div>

              {/* Aniqlangan Windows printerlari */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    Ulangan Windows printerlari
                  </span>
                  <button
                    type="button"
                    onClick={loadPrinters}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${
                        loadingPrinters ? "animate-spin" : ""
                      }`}
                    />
                    <span>Yangilash</span>
                  </button>
                </div>

                {loadingPrinters ? (
                  <p className="text-xs text-slate-500">
                    Printerlar qidirilmoqda...
                  </p>
                ) : printers.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Windows printerlari aniqlanmadi (yoki server bulutda).
                    Brauzer rejimidan foydalaning.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {printers.map((p) => {
                      const isSelected = selectedPrinter === p.name;
                      return (
                        <div
                          key={`${p.name}-${p.portName}`}
                          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-white px-3 py-2 text-xs ${
                            isSelected
                              ? "border-blue-500 ring-1 ring-blue-200"
                              : "border-slate-200"
                          }`}
                        >
                          <label className="flex min-w-0 cursor-pointer items-center gap-2">
                            <input
                              type="radio"
                              name="active-printer"
                              checked={isSelected}
                              disabled={p.workOffline}
                              onChange={() => updateMode("direct", p.name)}
                              className="h-3.5 w-3.5 text-blue-600"
                            />
                            <div className="min-w-0">
                              <p className="truncate font-bold text-slate-900">
                                {p.name}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                Port: <span className="font-mono">{p.portName}</span>{" "}
                                •{" "}
                                {p.workOffline ? (
                                  <span className="font-semibold text-red-600">
                                    Oflayn (ulanmagan)
                                  </span>
                                ) : (
                                  <span className="font-semibold text-emerald-700">
                                    Faol (tayyor)
                                  </span>
                                )}
                                {p.isDefault && " • Asosiy"}
                              </p>
                            </div>
                          </label>

                          {!p.workOffline && !p.isDefault && (
                            <button
                              type="button"
                              disabled={settingDefault === p.name}
                              onClick={() => handleSetDefaultPrinter(p.name)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              <Star className="h-3 w-3 text-amber-500" />
                              <span>
                                {settingDefault === p.name
                                  ? "Saqlanmoqda..."
                                  : "Asosiy qilish"}
                              </span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {printMessage && (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                    printMessage.type === "ok"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-red-200 bg-red-50 text-red-700"
                  }`}
                >
                  {printMessage.text}
                </div>
              )}

              <div className="rounded-xl bg-slate-100 p-4">
                <p className="mb-2 text-center text-xs font-medium text-slate-500">
                  80mm chek ko&apos;rinishi (namuna)
                </p>
                <Receipt80mm receipt={sampleReceipt} preview />
              </div>
            </section>
          </div>

          {/* 3. Chrome --kiosk-printing sozlash yo'riqnomasi */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <Terminal className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Chrome&apos;da oynasiz avtomatik chek chiqarish (--kiosk-printing)
                </h2>
                <p className="text-xs text-slate-500">
                  Agar &quot;Brauzer orqali (80mm CSS)&quot; rejimidan
                  foydalansangiz, Print oynasi chiqmasligi uchun Windows sozlamasi
                </p>
              </div>
            </div>

            <ol className="space-y-3 text-sm leading-relaxed text-slate-700">
              <li className="rounded-xl bg-slate-50 p-3.5">
                <strong>1-qadam (Asosiy printer):</strong> Yuqoridagi{" "}
                <em>&quot;Ulangan Windows printerlari&quot;</em> ro&apos;yxatidan{" "}
                <strong>Faol (tayyor)</strong> bo&apos;lib turgan{" "}
                <code>Xprinter XP-365B</code> yonidagi{" "}
                <strong>Asosiy qilish</strong> tugmasini bosing (yoki Windows{" "}
                <em>Printers &amp; scanners</em> dan Default qiling).
              </li>
              <li className="rounded-xl bg-slate-50 p-3.5">
                <strong>2-qadam (Qog&apos;oz o&apos;lchami):</strong> Printer{" "}
                <em>Printing preferences</em> ichidan qog&apos;oz enini{" "}
                <strong>80mm</strong> qilib saqlang.
              </li>
              <li className="rounded-xl bg-slate-50 p-3.5">
                <strong>3-qadam (Chrome yorlig&apos;i):</strong> Ish stolidagi{" "}
                <strong>Google Chrome</strong> belgisining ustiga o&apos;ng
                tugmani bosing → <strong>Properties (Свойства)</strong> ni
                tanlang.
              </li>
              <li className="rounded-xl bg-slate-50 p-3.5">
                <strong>4-qadam (--kiosk-printing qo&apos;shish):</strong>{" "}
                <em>Target (Объект)</em> qatorining eng oxiriga bitta bo&apos;sh
                joy qoldirib <code>--kiosk-printing</code> yozing:
                <div className="mt-2 overflow-x-auto rounded-lg bg-slate-900 px-3 py-2 font-mono text-xs text-emerald-300">
                  &quot;C:\Program Files\Google\Chrome\Application\chrome.exe&quot; --kiosk-printing
                </div>
              </li>
              <li className="rounded-xl bg-slate-50 p-3.5">
                <strong>5-qadam (Qayta ochish):</strong> <strong>OK</strong>{" "}
                tugmasini bosing. Barcha ochiq Chrome oynalarini to&apos;liq
                yoping va Chrome&apos;ni <strong>aynan shu yorliq</strong> orqali
                qayta oching.
              </li>
            </ol>
          </section>
        </div>
      </div>

      {/* Faqat brauzer chop etish paytida ko'rinadigan 80mm chek */}
      <div className="print-only hidden">
        <Receipt80mm receipt={sampleReceipt} />
      </div>
    </>
  );
}
