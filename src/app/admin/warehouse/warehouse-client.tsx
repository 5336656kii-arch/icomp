"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Barcode,
  CheckCircle2,
  PackagePlus,
  Search,
  AlertTriangle,
  AlertCircle,
  RotateCcw,
  Loader2,
  X,
  Warehouse,
} from "lucide-react";
import { useBarcodeScanner } from "@/hooks/use-barcode-scanner";
import { ProductFormModal } from "@/components/product-form-modal";
import { formatDateTimeUz, formatUZS } from "@/lib/format";
import type { Branch, Product } from "@/types/database";

export interface BranchStockRow {
  branch_id: string;
  product_id: string;
  quantity: number;
  product: Product | null;
}

export interface RecentIntakeRow {
  id: string;
  branch_id: string;
  product_id: string;
  quantity: number;
  purchase_price: number;
  note: string | null;
  created_at: string;
  product: { name: string; barcode: string } | null;
  user: { full_name: string } | null;
}

export function WarehouseClient({
  branches,
  initialProducts,
  initialInventory,
  initialIntakes,
  currentAdminName,
}: {
  branches: Branch[];
  initialProducts: Product[];
  initialInventory: BranchStockRow[];
  initialIntakes: RecentIntakeRow[];
  currentAdminName: string;
}) {
  const [selectedBranchId, setSelectedBranchId] = useState(
    branches[0]?.id ?? ""
  );
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [inventoryRows, setInventoryRows] =
    useState<BranchStockRow[]>(initialInventory);
  const [recentIntakes, setRecentIntakes] =
    useState<RecentIntakeRow[]>(initialIntakes);

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedStockQty, setSelectedStockQty] = useState<number>(0);
  const [quantity, setQuantity] = useState("1");
  const [note, setNote] = useState("");
  const [tableSearch, setTableSearch] = useState("");

  const [newProductModalOpen, setNewProductModalOpen] = useState(false);
  const [unknownBarcode, setUnknownBarcode] = useState("");

  const [lookingUp, setLookingUp] = useState(false);
  const [savingIntake, setSavingIntake] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const quantityInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (selectedProduct) {
      quantityInputRef.current?.focus();
      quantityInputRef.current?.select();
    }
  }, [selectedProduct]);

  const selectedBranch = useMemo(
    () => branches.find((b) => b.id === selectedBranchId) ?? null,
    [branches, selectedBranchId]
  );

  const branchStockMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of inventoryRows) {
      if (row.branch_id === selectedBranchId) {
        map.set(row.product_id, row.quantity);
      }
    }
    return map;
  }, [inventoryRows, selectedBranchId]);

  const handleScan = useCallback(
    async (code: string) => {
      if (!selectedBranchId) {
        setError("Avval filialni tanlang.");
        return;
      }

      setError(null);
      setNotice(null);
      setLookingUp(true);

      try {
        const res = await fetch(
          `/api/admin/warehouse/lookup?barcode=${encodeURIComponent(
            code
          )}&branchId=${encodeURIComponent(selectedBranchId)}`
        );
        const json = await res.json();

        if (!res.ok) {
          setError(json.error ?? "Shtrix-kodni tekshirishda xatolik");
          return;
        }

        if (json.found && json.product) {
          const prod = json.product as Product;
          setSelectedProduct(prod);
          setSelectedStockQty(Number(json.stockQuantity ?? 0));
          setQuantity("1");
          setNote("");
          requestAnimationFrame(() => {
            quantityInputRef.current?.focus();
            quantityInputRef.current?.select();
          });
        } else {
          setSelectedProduct(null);
          setUnknownBarcode(code);
          setNewProductModalOpen(true);
        }
      } catch {
        setError("Server bilan bog'lanishda xatolik");
      } finally {
        setLookingUp(false);
      }
    },
    [selectedBranchId]
  );

  const { scanInputProps, isFocused, focusScanInput } = useBarcodeScanner({
    enabled: !newProductModalOpen,
    onScan: handleScan,
  });

  function updateLocalInventory(
    branchId: string,
    product: Product,
    newQty: number
  ) {
    setInventoryRows((prev) => {
      const idx = prev.findIndex(
        (r) => r.branch_id === branchId && r.product_id === product.id
      );
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: newQty, product };
        return copy;
      }
      return [
        {
          branch_id: branchId,
          product_id: product.id,
          quantity: newQty,
          product,
        },
        ...prev,
      ];
    });
  }

  async function handleSaveIntake(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedProduct || !selectedBranchId) return;

    const qty = Number(quantity);
    if (!Number.isInteger(qty) || qty <= 0) {
      setError("Kirim miqdori 0 dan katta butun son bo'lishi kerak.");
      return;
    }

    setError(null);
    setNotice(null);
    setSavingIntake(true);

    try {
      const res = await fetch("/api/admin/warehouse/intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId: selectedBranchId,
          productId: selectedProduct.id,
          quantity: qty,
          note,
        }),
      });
      const json = await res.json();

      if (!res.ok) {
        setError(json.error ?? "Kirimni saqlashda xatolik");
        return;
      }

      const afterQty = Number(json.result?.quantity_after ?? selectedStockQty + qty);
      updateLocalInventory(selectedBranchId, selectedProduct, afterQty);

      setRecentIntakes((prev) => [
        {
          id: json.result?.intake_id ?? String(Date.now()),
          branch_id: selectedBranchId,
          product_id: selectedProduct.id,
          quantity: qty,
          purchase_price: selectedProduct.purchase_price,
          note: note.trim() || null,
          created_at: new Date().toISOString(),
          product: {
            name: selectedProduct.name,
            barcode: selectedProduct.barcode,
          },
          user: { full_name: currentAdminName },
        },
        ...prev.slice(0, 29),
      ]);

      setNotice(
        `Kirim saqlandi: "${selectedProduct.name}" (+${qty} dona). Yangi qoldiq: ${afterQty} dona.`
      );
      setSelectedProduct(null);
      setQuantity("1");
      setNote("");
      focusScanInput();
    } catch {
      setError("Server bilan bog'lanishda xatolik");
    } finally {
      setSavingIntake(false);
    }
  }

  const branchProducts = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return products
      .filter((p) => p.is_active)
      .map((p) => ({
        product: p,
        quantity: branchStockMap.get(p.id) ?? 0,
      }))
      .filter(({ product }) => {
        if (!q) return true;
        return (
          product.name.toLowerCase().includes(q) ||
          product.barcode.toLowerCase().includes(q) ||
          product.category.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.quantity - a.quantity);
  }, [products, branchStockMap, tableSearch]);

  const branchRecentIntakes = useMemo(
    () => recentIntakes.filter((i) => i.branch_id === selectedBranchId),
    [recentIntakes, selectedBranchId]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Ombor va Kirim qilish
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Har bir filialning qoldig&apos;i alohida yuritiladi. Shtrix-kodni
            skaner qiling — noma&apos;lum kod bo&apos;lsa yangi tovar oynasi ochiladi.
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

      {/* Kirim paneli */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <PackagePlus className="h-5 w-5 text-blue-600" />
            <h2 className="text-lg font-bold text-slate-900">
              Tovar kirimi
            </h2>
          </div>

          {isFocused ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Skaner tayyor (fokusda)
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
              <AlertCircle className="h-3.5 w-3.5" />
              Skaner maydoni fokusda emas
            </span>
          )}
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              1. Filialni tanlang
            </label>
            <select
              value={selectedBranchId}
              onChange={(e) => {
                setSelectedBranchId(e.target.value);
                setSelectedProduct(null);
                setNotice(null);
                setError(null);
                focusScanInput();
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-blue-600"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              2. Shtrix-kodni skaner qiling (yoki yozib Enter bosing)
            </label>
            <div className="relative">
              <Barcode className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-blue-600" />
              <input
                {...scanInputProps}
                type="text"
                placeholder="Shtrix-kodni skanerlang..."
                className="w-full rounded-xl border-2 border-blue-500 bg-blue-50/30 py-2.5 pl-10 pr-10 font-mono text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-200"
              />
              {lookingUp && (
                <Loader2 className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-blue-600" />
              )}
            </div>
          </div>
        </div>

        {notice && (
          <div className="mt-4 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{notice}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setNotice(null);
                focusScanInput();
              }}
              className="text-emerald-700 hover:text-emerald-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {error && (
          <div className="mt-4 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setError(null);
                focusScanInput();
              }}
              className="text-red-700 hover:text-red-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Topilgan tovarga miqdor kiritish formasi */}
        {selectedProduct && (
          <form
            onSubmit={handleSaveIntake}
            className="mt-5 rounded-2xl border border-blue-200 bg-blue-50/50 p-4 sm:p-5"
          >
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">
                  Tanlangan tovar • {selectedBranch?.name}
                </p>
                <h3 className="mt-0.5 text-lg font-bold text-slate-900">
                  {selectedProduct.name}
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  Kod: <span className="font-mono">{selectedProduct.barcode}</span>{" "}
                  • Kelish narxi: {formatUZS(selectedProduct.purchase_price)} •
                  Hozirgi qoldiq: <strong>{selectedStockQty} dona</strong>
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSelectedProduct(null);
                  focusScanInput();
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                Bekor qilish
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Kirim miqdori (dona)
                </label>
                <input
                  ref={quantityInputRef}
                  type="text"
                  inputMode="numeric"
                  required
                  value={quantity}
                  onChange={(e) =>
                    setQuantity(e.target.value.replace(/[^\d]/g, ""))
                  }
                  className="w-full rounded-xl border border-blue-300 bg-white px-3.5 py-2.5 text-base font-bold text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Izoh (ixtiyoriy)
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Masalan: Malika bozordan kirim"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600"
                />
              </div>

              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={savingIntake}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
                >
                  {savingIntake && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Kirimni saqlash</span>
                </button>
              </div>
            </div>
          </form>
        )}
      </section>

      {/* Filial ombori qoldig'i va oxirgi kirimlar */}
      <div className="grid gap-6 xl:grid-cols-5">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:col-span-3">
          <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Warehouse className="h-4 w-4 text-blue-600" />
              <h2 className="text-base font-bold text-slate-900">
                {selectedBranch?.name} — Qoldiqlar
              </h2>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                placeholder="Jadvaldan qidirish..."
                className="w-full rounded-xl border border-slate-300 py-1.5 pl-8 pr-3 text-xs outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <div className="max-h-[460px] overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Tovar</th>
                  <th className="px-4 py-3 font-semibold">Shtrix-kod</th>
                  <th className="px-4 py-3 font-semibold">Qoldiq</th>
                  <th className="px-4 py-3 text-right font-semibold">Amal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {branchProducts.map(({ product, quantity: qty }) => {
                  const isLow = qty <= product.min_stock;
                  return (
                    <tr key={product.id} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">
                          {product.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {product.category}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">
                        {product.barcode}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            qty === 0
                              ? "bg-red-50 text-red-700"
                              : isLow
                                ? "bg-amber-50 text-amber-800"
                                : "bg-emerald-50 text-emerald-700"
                          }`}
                        >
                          {isLow && <AlertTriangle className="h-3 w-3" />}
                          {qty} dona
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedProduct(product);
                            setSelectedStockQty(qty);
                            setQuantity("1");
                            setError(null);
                            requestAnimationFrame(() => {
                              quantityInputRef.current?.focus();
                              quantityInputRef.current?.select();
                            });
                          }}
                          className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                        >
                          + Kirim
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {branchProducts.length === 0 && (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-8 text-center text-slate-500"
                    >
                      Tovarlar topilmadi.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Oxirgi kirimlar tarixi */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:col-span-2">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-bold text-slate-900">
              Oxirgi kirimlar ({selectedBranch?.name})
            </h2>
          </div>

          <div className="max-h-[460px] divide-y divide-slate-200 overflow-y-auto">
            {branchRecentIntakes.map((item) => (
              <div key={item.id} className="px-5 py-3.5 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold text-slate-900">
                    {item.product?.name ?? "Tovar"}
                  </p>
                  <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                    +{item.quantity} dona
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {formatDateTimeUz(item.created_at)} •{" "}
                  {item.user?.full_name ?? "Admin"}
                </p>
                {item.note && (
                  <p className="mt-1 text-xs text-slate-600">
                    Izoh: {item.note}
                  </p>
                )}
              </div>
            ))}

            {branchRecentIntakes.length === 0 && (
              <div className="px-5 py-10 text-center text-sm text-slate-500">
                Bu filialda hali kirim qilinmagan.
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Noma'lum shtrix-kod uchun yangi tovar + kirim oynasi */}
      <ProductFormModal
        open={newProductModalOpen}
        mode="create-and-intake"
        prefilledBarcode={unknownBarcode}
        branchId={selectedBranchId}
        branchName={selectedBranch?.name}
        onClose={() => {
          setNewProductModalOpen(false);
          focusScanInput();
        }}
        onSaved={({ product, quantityAdded, stockAfter }) => {
          setNewProductModalOpen(false);
          setProducts((prev) => [product, ...prev]);
          const added = Number(quantityAdded ?? 1);
          const after = Number(stockAfter ?? added);
          updateLocalInventory(selectedBranchId, product, after);

          setRecentIntakes((prev) => [
            {
              id: String(Date.now()),
              branch_id: selectedBranchId,
              product_id: product.id,
              quantity: added,
              purchase_price: product.purchase_price,
              note: "Yangi tovar va boshlang'ich kirim",
              created_at: new Date().toISOString(),
              product: { name: product.name, barcode: product.barcode },
              user: { full_name: currentAdminName },
            },
            ...prev.slice(0, 29),
          ]);

          setNotice(
            `Yangi tovar "${product.name}" yaratildi va ${selectedBranch?.name} omboriga +${added} dona kirim qilindi.`
          );
          focusScanInput();
        }}
      />
    </div>
  );
}
