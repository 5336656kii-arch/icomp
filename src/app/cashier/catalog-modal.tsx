"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Plus, Search, X } from "lucide-react";
import { formatUZS } from "@/lib/format";
import type { CashierProduct } from "@/types/database";

export function CatalogModal({
  open,
  onClose,
  onSelectProduct,
}: {
  open: boolean;
  onClose: () => void;
  onSelectProduct: (product: CashierProduct) => void;
}) {
  if (!open) return null;
  return (
    <CatalogModalBody onClose={onClose} onSelectProduct={onSelectProduct} />
  );
}

function CatalogModalBody({
  onClose,
  onSelectProduct,
}: {
  onClose: () => void;
  onSelectProduct: (product: CashierProduct) => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState("");
  const [products, setProducts] = useState<CashierProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/cashier/catalog?q=${encodeURIComponent(query.trim())}`
        );
        const json = await res.json();
        if (!active) return;
        if (!res.ok) {
          setError(json.error ?? "Katalogni yuklashda xatolik");
        } else {
          setProducts((json.products as CashierProduct[]) ?? []);
        }
      } catch {
        if (active) setError("Server bilan bog'lanishda xatolik");
      } finally {
        if (active) setLoading(false);
      }
    }, 150);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h3 className="text-lg font-bold text-slate-900">
            Katalogdan tovar qidirish
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="border-b border-slate-200 p-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tovar nomi, shtrix-kod yoki kategoriya..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-blue-600"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          {error && (
            <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-12 text-slate-500">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-blue-600" />
              <span className="text-sm">Yuklanmoqda...</span>
            </div>
          ) : products.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Tovar topilmadi.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {products.map((p) => {
                const outOfStock = p.stock_quantity <= 0;
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">
                        {p.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        <span className="font-mono">{p.barcode}</span> •{" "}
                        {p.category} •{" "}
                        <span
                          className={
                            outOfStock
                              ? "font-semibold text-red-600"
                              : "font-semibold text-slate-700"
                          }
                        >
                          Qoldiq: {p.stock_quantity} dona
                        </span>
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      <span className="text-sm font-bold text-slate-900">
                        {formatUZS(p.selling_price)}
                      </span>
                      <button
                        type="button"
                        disabled={outOfStock}
                        onClick={() => {
                          onSelectProduct(p);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Qo&apos;shish</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
