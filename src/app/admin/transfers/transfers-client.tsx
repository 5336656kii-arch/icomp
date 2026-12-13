"use client";

import { useCallback, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeftRight,
  Barcode,
  CheckCircle2,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useBarcodeScanner } from "@/hooks/use-barcode-scanner";
import { formatDateTimeUz } from "@/lib/format";
import type { Branch, Product } from "@/types/database";

export interface TransferInventoryRow {
  branch_id: string;
  product_id: string;
  quantity: number;
}

export interface TransferHistoryRow {
  id: string;
  transfer_number: number;
  from_branch_id: string;
  to_branch_id: string;
  note: string | null;
  created_at: string;
  from_branch: { name: string } | null;
  to_branch: { name: string } | null;
  user: { full_name: string } | null;
  items: Array<{
    id: string;
    quantity: number;
    product: { name: string; barcode: string } | null;
  }>;
}

interface TransferCartItem {
  product: Product;
  quantity: number;
}

export function TransfersClient({
  branches,
  products,
  initialInventory,
  initialTransfers,
  currentAdminName,
}: {
  branches: Branch[];
  products: Product[];
  initialInventory: TransferInventoryRow[];
  initialTransfers: TransferHistoryRow[];
  currentAdminName: string;
}) {
  const [fromBranchId, setFromBranchId] = useState(branches[0]?.id ?? "");
  const [toBranchId, setToBranchId] = useState(
    branches[1]?.id ?? branches[0]?.id ?? ""
  );
  const [inventoryRows, setInventoryRows] =
    useState<TransferInventoryRow[]>(initialInventory);
  const [history, setHistory] =
    useState<TransferHistoryRow[]>(initialTransfers);

  const [cart, setCart] = useState<TransferCartItem[]>([]);
  const [note, setNote] = useState("");
  const [search, setSearch] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const stockLookup = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of inventoryRows) {
      map.set(`${row.branch_id}:${row.product_id}`, row.quantity);
    }
    return map;
  }, [inventoryRows]);

  const getStock = useCallback(
    (branchId: string, productId: string) =>
      stockLookup.get(`${branchId}:${productId}`) ?? 0,
    [stockLookup]
  );

  const addProductToTransfer = useCallback(
    (product: Product) => {
      if (!fromBranchId) {
        setError("Chiqim filialini tanlang.");
        return;
      }

      const available = getStock(fromBranchId, product.id);
      if (available <= 0) {
        setError(
          `Tanlangan filialda "${product.name}" qoldig'i yo'q (0 dona).`
        );
        return;
      }

      setCart((prev) => {
        const idx = prev.findIndex((i) => i.product.id === product.id);
        if (idx >= 0) {
          const curr = prev[idx];
          if (curr.quantity + 1 > available) {
            setError(
              `"${product.name}" uchun maksimal mavjud qoldiq: ${available} dona.`
            );
            return prev;
          }
          const copy = [...prev];
          copy[idx] = { ...curr, quantity: curr.quantity + 1 };
          setError(null);
          return copy;
        }
        setError(null);
        return [...prev, { product, quantity: 1 }];
      });
    },
    [fromBranchId, getStock]
  );

  const handleScan = useCallback(
    (code: string) => {
      const prod = products.find((p) => p.barcode === code && p.is_active);
      if (!prod) {
        setError(`Noma'lum shtrix-kod: "${code}"`);
        return;
      }
      addProductToTransfer(prod);
    },
    [products, addProductToTransfer]
  );

  const { scanInputProps, isFocused, focusScanInput } = useBarcodeScanner({
    enabled: true,
    onScan: handleScan,
  });

  function handleBranchChange(nextFromId: string) {
    setFromBranchId(nextFromId);
    const other = branches.find((b) => b.id !== nextFromId);
    if (other) setToBranchId(other.id);
    setCart([]);
    setError(null);
    setNotice(null);
    focusScanInput();
  }

  function swapBranches() {
    if (branches.length < 2) return;
    const prevFrom = fromBranchId;
    const prevTo = toBranchId;
    setFromBranchId(prevTo);
    setToBranchId(prevFrom);
    setCart([]);
    setError(null);
    setNotice(null);
    focusScanInput();
  }

  function updateQty(productId: string, nextQty: number) {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id !== productId) return item;
          if (nextQty <= 0) return null;
          const avail = getStock(fromBranchId, productId);
          if (nextQty > avail) {
            setError(
              `"${item.product.name}" uchun mavjud qoldiq: ${avail} dona.`
            );
            return { ...item, quantity: avail };
          }
          setError(null);
          return { ...item, quantity: nextQty };
        })
        .filter((x): x is TransferCartItem => x !== null)
    );
  }

  async function handleSubmitTransfer(e: React.FormEvent) {
    e.preventDefault();
    if (cart.length === 0 || !fromBranchId || !toBranchId) return;

    setError(null);
    setNotice(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/admin/transfers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fromBranchId,
          toBranchId,
          note,
          items: cart.map((c) => ({
            product_id: c.product.id,
            quantity: c.quantity,
          })),
        }),
      });
      const json = await res.json();

      if (!res.ok) {
        setError(json.error ?? "Ko'chirishni saqlashda xatolik");
        return;
      }

      // Mahalliy qoldiqlarni darhol yangilaymiz
      setInventoryRows((prev) => {
        const nextMap = new Map<string, number>();
        for (const r of prev) {
          nextMap.set(`${r.branch_id}:${r.product_id}`, r.quantity);
        }
        for (const item of cart) {
          const fromKey = `${fromBranchId}:${item.product.id}`;
          const toKey = `${toBranchId}:${item.product.id}`;
          nextMap.set(fromKey, (nextMap.get(fromKey) ?? 0) - item.quantity);
          nextMap.set(toKey, (nextMap.get(toKey) ?? 0) + item.quantity);
        }
        return Array.from(nextMap.entries()).map(([k, quantity]) => {
          const [branch_id, product_id] = k.split(":");
          return { branch_id, product_id, quantity };
        });
      });

      const fromBranch = branches.find((b) => b.id === fromBranchId);
      const toBranch = branches.find((b) => b.id === toBranchId);

      setHistory((prev) => [
        {
          id: json.transfer?.transfer_id ?? String(Date.now()),
          transfer_number: json.transfer?.transfer_number ?? prev.length + 1001,
          from_branch_id: fromBranchId,
          to_branch_id: toBranchId,
          note: note.trim() || null,
          created_at: new Date().toISOString(),
          from_branch: fromBranch ? { name: fromBranch.name } : null,
          to_branch: toBranch ? { name: toBranch.name } : null,
          user: { full_name: currentAdminName },
          items: cart.map((c, i) => ({
            id: `${Date.now()}-${i}`,
            quantity: c.quantity,
            product: { name: c.product.name, barcode: c.product.barcode },
          })),
        },
        ...prev,
      ]);

      setNotice(
        `Ko'chirish #${json.transfer?.transfer_number ?? ""} bajarildi (${fromBranch?.name} → ${toBranch?.name}).`
      );
      setCart([]);
      setNote("");
      focusScanInput();
    } catch {
      setError("Server bilan bog'lanishda xatolik");
    } finally {
      setSubmitting(false);
    }
  }

  const availableSourceProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => p.is_active)
      .map((p) => ({
        product: p,
        fromQty: getStock(fromBranchId, p.id),
        toQty: getStock(toBranchId, p.id),
      }))
      .filter((row) => row.fromQty > 0)
      .filter(({ product }) => {
        if (!q) return true;
        return (
          product.name.toLowerCase().includes(q) ||
          product.barcode.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.product.name.localeCompare(b.product.name));
  }, [products, fromBranchId, toBranchId, getStock, search]);

  const fromBranchName =
    branches.find((b) => b.id === fromBranchId)?.name ?? "Filial";
  const toBranchName =
    branches.find((b) => b.id === toBranchId)?.name ?? "Filial";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Filiallar o&apos;rtasida ko&apos;chirish
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            2 ta filial o&apos;rtasida tovar o&apos;tkazish. Har bir amal
            foydalanuvchi va vaqt bilan jurnalga yoziladi.
          </p>
        </div>

        <button
          type="button"
          onClick={focusScanInput}
          className="inline-flex items-center gap-2 self-start rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
        >
          <RotateCcw className="h-4 w-4" />
          <span>Skanerga fokus qaytarish</span>
        </button>
      </div>

      {/* Yangi ko'chirish paneli */}
      <form
        onSubmit={handleSubmitTransfer}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
      >
        <div className="grid items-end gap-3 md:grid-cols-11">
          <div className="md:col-span-5">
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Qayerdan (Chiqim filiali)
            </label>
            <select
              value={fromBranchId}
              onChange={(e) => handleBranchChange(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-blue-600"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-center md:col-span-1">
            <button
              type="button"
              onClick={swapBranches}
              title="Filiallarni almashtirish"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-blue-600 hover:bg-blue-50"
            >
              <ArrowLeftRight className="h-4 w-4" />
            </button>
          </div>

          <div className="md:col-span-5">
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Qayerga (Kirim filiali)
            </label>
            <select
              value={toBranchId}
              onChange={(e) => {
                setToBranchId(e.target.value);
                focusScanInput();
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-blue-600"
            >
              {branches
                .filter((b) => b.id !== fromBranchId)
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
            </select>
          </div>
        </div>

        {/* Skaner maydoni */}
        <div className="grid gap-3 md:grid-cols-3">
          <div className="md:col-span-2">
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Shtrix-kod skaner (yoki pastdagi ro&apos;yxatdan tanlang)
              </label>
              {isFocused && (
                <span className="text-[11px] font-semibold text-emerald-700">
                  Skaner fokusda
                </span>
              )}
            </div>
            <div className="relative">
              <Barcode className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-blue-600" />
              <input
                {...scanInputProps}
                type="text"
                placeholder="Ko'chirish uchun tovarni skaner qiling..."
                className="w-full rounded-xl border-2 border-blue-500 bg-blue-50/20 py-2.5 pl-10 pr-4 font-mono text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Izoh (ixtiyoriy)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Masalan: Mijoz buyurtmasi"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-600"
            />
          </div>
        </div>

        {notice && (
          <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <span>{notice}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setNotice(null);
                focusScanInput();
              }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {error && (
          <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setError(null);
                focusScanInput();
              }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Ko'chiriladigan tovarlar ro'yxati */}
        <div className="overflow-hidden rounded-xl border border-slate-200">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Tovar</th>
                <th className="px-4 py-2.5 font-semibold">{fromBranchName}</th>
                <th className="px-4 py-2.5 font-semibold">{toBranchName}</th>
                <th className="px-4 py-2.5 font-semibold">Ko&apos;chirish soni</th>
                <th className="w-12 px-4 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {cart.map((item) => {
                const fromAvail = getStock(fromBranchId, item.product.id);
                const toAvail = getStock(toBranchId, item.product.id);
                return (
                  <tr key={item.product.id}>
                    <td className="px-4 py-2.5">
                      <p className="font-semibold text-slate-900">
                        {item.product.name}
                      </p>
                      <p className="font-mono text-xs text-slate-500">
                        {item.product.barcode}
                      </p>
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {fromAvail} dona
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {toAvail} dona
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 p-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            updateQty(item.product.id, item.quantity - 1);
                            focusScanInput();
                          }}
                          className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-slate-100"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={String(item.quantity)}
                          onChange={(e) => {
                            const raw = e.target.value.replace(/[^\d]/g, "");
                            updateQty(item.product.id, raw ? Number(raw) : 1);
                          }}
                          className="w-12 text-center text-sm font-bold outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            updateQty(item.product.id, item.quantity + 1);
                            focusScanInput();
                          }}
                          className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-slate-100"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setCart((prev) =>
                            prev.filter((c) => c.product.id !== item.product.id)
                          );
                          focusScanInput();
                        }}
                        className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}

              {cart.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-8 text-center text-slate-400"
                  >
                    Hozircha ko&apos;chirish ro&apos;yxati bo&apos;sh. Shtrix-kod
                    skanerlang yoki pastdagi jadvaldan tovar qo&apos;shing.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={cart.length === 0 || submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Ko&apos;chirishni saqlash</span>
          </button>
        </div>
      </form>

      {/* Pastki 2 blok: Manba filialdagi mavjud tovarlar + Ko'chirish tarixi */}
      <div className="grid gap-6 xl:grid-cols-2">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-bold text-slate-900">
              {fromBranchName} — Mavjud tovarlar
            </h2>
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Qidirish..."
                className="w-full rounded-xl border border-slate-300 py-1.5 pl-8 pr-3 text-xs outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <div className="max-h-96 overflow-y-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Tovar</th>
                  <th className="px-4 py-2.5 font-semibold">Mavjud</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Amal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {availableSourceProducts.map(({ product, fromQty, toQty }) => (
                  <tr key={product.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-slate-900">
                        {product.name}
                      </p>
                      <p className="font-mono text-xs text-slate-500">
                        {product.barcode} • {toBranchName}: {toQty} dona
                      </p>
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-800">
                      {fromQty} dona
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          addProductToTransfer(product);
                          focusScanInput();
                        }}
                        className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        + Tanlash
                      </button>
                    </td>
                  </tr>
                ))}
                {availableSourceProducts.length === 0 && (
                  <tr>
                    <td
                      colSpan={3}
                      className="px-4 py-8 text-center text-slate-500"
                    >
                      Bu filialda ko&apos;chirish uchun qoldiq tovar yo&apos;q.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-bold text-slate-900">
              Oxirgi ko&apos;chirishlar tarixi
            </h2>
          </div>

          <div className="max-h-96 divide-y divide-slate-200 overflow-y-auto">
            {history.map((tr) => (
              <div key={tr.id} className="px-5 py-3.5 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono font-bold text-slate-900">
                    #{tr.transfer_number} •{" "}
                    {tr.from_branch?.name ?? "Filial"} →{" "}
                    {tr.to_branch?.name ?? "Filial"}
                  </span>
                  <span className="text-xs text-slate-500">
                    {formatDateTimeUz(tr.created_at)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Xodim: {tr.user?.full_name ?? "Admin"}
                  {tr.note ? ` • Izoh: ${tr.note}` : ""}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {tr.items.map((it) => (
                    <span
                      key={it.id}
                      className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs text-slate-700"
                    >
                      {it.product?.name ?? "Tovar"}:{" "}
                      <strong>{it.quantity} dona</strong>
                    </span>
                  ))}
                </div>
              </div>
            ))}
            {history.length === 0 && (
              <div className="px-5 py-10 text-center text-sm text-slate-500">
                Hali ko&apos;chirishlar bajarilmagan.
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
