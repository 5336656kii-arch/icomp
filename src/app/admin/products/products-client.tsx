"use client";

import { useMemo, useState } from "react";
import {
  Package,
  Plus,
  Search,
  Pencil,
  CheckCircle2,
  X,
  AlertTriangle,
} from "lucide-react";
import { formatUZS } from "@/lib/format";
import { ProductFormModal } from "@/components/product-form-modal";
import type { Branch, Product } from "@/types/database";

export interface InventoryLookupItem {
  branch_id: string;
  product_id: string;
  quantity: number;
}

export function ProductsClient({
  initialProducts,
  branches,
  initialInventory,
}: {
  initialProducts: Product[];
  branches: Branch[];
  initialInventory: InventoryLookupItem[];
}) {
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [showInactive, setShowInactive] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"create" | "edit">("create");
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const stockByProduct = useMemo(() => {
    const map = new Map<string, Record<string, number>>();
    for (const row of initialInventory) {
      const current = map.get(row.product_id) ?? {};
      current[row.branch_id] = row.quantity;
      map.set(row.product_id, current);
    }
    return map;
  }, [initialInventory]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (!showInactive && !p.is_active) return false;
      if (categoryFilter !== "ALL" && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, search, categoryFilter, showInactive]);

  function openCreate() {
    setModalMode("create");
    setEditingProduct(null);
    setModalOpen(true);
  }

  function openEdit(product: Product) {
    setModalMode("edit");
    setEditingProduct(product);
    setModalOpen(true);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Tovarlar</h1>
          <p className="mt-1 text-sm text-slate-500">
            Tovar qo&apos;shish, tahrirlash, shtrix-kod va kategoriya bo&apos;yicha qidirish.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          <span>Yangi tovar qo&apos;shish</span>
        </button>
      </div>

      {notice && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-emerald-700 hover:text-emerald-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Qidiruv va filtr */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Nomi, shtrix-kod yoki kategoriya bo'yicha qidirish..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm outline-none focus:border-blue-600"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-600"
        >
          <option value="ALL">Barcha kategoriyalar</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input
            type="checkbox"
            checked={showInactive}
            onChange={(e) => setShowInactive(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-blue-600"
          />
          <span>Nofaollar ham</span>
        </label>
      </div>

      {/* Tovarlar jadvali */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <Package className="h-4 w-4 text-blue-600" />
            <span>Topilgan tovarlar: {filtered.length} ta</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Tovar</th>
                <th className="px-4 py-3 font-semibold">Shtrix-kod</th>
                <th className="px-4 py-3 font-semibold">Kelish narxi</th>
                <th className="px-4 py-3 font-semibold">Sotish narxi</th>
                <th className="px-4 py-3 font-semibold">Foyda / dona</th>
                <th className="px-4 py-3 font-semibold">Filiallardagi qoldiq</th>
                <th className="px-4 py-3 font-semibold">Min.</th>
                <th className="px-4 py-3 text-right font-semibold">Amal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((p) => {
                const perBranch = stockByProduct.get(p.id) ?? {};
                const margin = Number(p.selling_price) - Number(p.purchase_price);

                return (
                  <tr
                    key={p.id}
                    className={`hover:bg-slate-50/80 ${
                      !p.is_active ? "bg-slate-50 opacity-60" : ""
                    }`}
                  >
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{p.name}</p>
                      <p className="text-xs text-slate-500">
                        {p.category}
                        {!p.is_active && " • Nofaol"}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">
                      {p.barcode}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {formatUZS(p.purchase_price)}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {formatUZS(p.selling_price)}
                    </td>
                    <td
                      className={`px-4 py-3 font-medium ${
                        margin >= 0 ? "text-emerald-700" : "text-red-600"
                      }`}
                    >
                      {formatUZS(margin)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {branches.map((b) => {
                          const qty = perBranch[b.id] ?? 0;
                          const isLow = qty <= p.min_stock;
                          return (
                            <span
                              key={b.id}
                              className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-medium ${
                                qty === 0
                                  ? "bg-red-50 text-red-700"
                                  : isLow
                                    ? "bg-amber-50 text-amber-800"
                                    : "bg-slate-100 text-slate-700"
                              }`}
                            >
                              {isLow && <AlertTriangle className="h-3 w-3" />}
                              <span>{b.name.split(" ")[0]}:</span>
                              <strong>{qty}</strong>
                            </span>
                          );
                        })}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{p.min_stock}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openEdit(p)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Tahrirlash</span>
                      </button>
                    </td>
                  </tr>
                );
              })}

              {filtered.length === 0 && (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-10 text-center text-slate-500"
                  >
                    Tovarlar topilmadi. Yangi tovar qo&apos;shing yoki qidiruvni tozalang.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ProductFormModal
        open={modalOpen}
        mode={modalMode}
        initialProduct={editingProduct}
        onClose={() => setModalOpen(false)}
        onSaved={({ product }) => {
          setModalOpen(false);
          if (modalMode === "create") {
            setProducts((prev) => [product, ...prev]);
            setNotice(`"${product.name}" tovari qo'shildi.`);
          } else {
            setProducts((prev) =>
              prev.map((item) => (item.id === product.id ? product : item))
            );
            setNotice(`"${product.name}" tovari yangilandi.`);
          }
        }}
      />
    </div>
  );
}
