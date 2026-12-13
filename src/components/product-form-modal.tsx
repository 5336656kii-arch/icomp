"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, X } from "lucide-react";
import { PRODUCT_CATEGORIES } from "@/lib/product-helpers";
import type { Product } from "@/types/database";

export type ProductModalMode = "create" | "edit" | "create-and-intake";

interface ProductFormModalProps {
  open: boolean;
  mode: ProductModalMode;
  initialProduct?: Product | null;
  prefilledBarcode?: string;
  branchId?: string;
  branchName?: string;
  onClose: () => void;
  onSaved: (payload: {
    product: Product;
    quantityAdded?: number;
    stockAfter?: number;
  }) => void;
}

export function ProductFormModal(props: ProductFormModalProps) {
  if (!props.open) return null;

  const dialogKey = `${props.mode}-${props.initialProduct?.id ?? "new"}-${props.prefilledBarcode ?? ""}`;
  return <ProductFormDialogBody key={dialogKey} {...props} />;
}

function ProductFormDialogBody({
  mode,
  initialProduct,
  prefilledBarcode = "",
  branchId,
  branchName,
  onClose,
  onSaved,
}: ProductFormModalProps) {
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState(
    mode === "edit" && initialProduct ? initialProduct.name : ""
  );
  const [barcode, setBarcode] = useState(
    mode === "edit" && initialProduct
      ? initialProduct.barcode
      : prefilledBarcode
  );
  const [category, setCategory] = useState<string>(
    mode === "edit" && initialProduct
      ? initialProduct.category
      : PRODUCT_CATEGORIES[0]
  );
  const [purchasePrice, setPurchasePrice] = useState(
    mode === "edit" && initialProduct
      ? String(Math.round(Number(initialProduct.purchase_price)))
      : ""
  );
  const [sellingPrice, setSellingPrice] = useState(
    mode === "edit" && initialProduct
      ? String(Math.round(Number(initialProduct.selling_price)))
      : ""
  );
  const [minStock, setMinStock] = useState(
    mode === "edit" && initialProduct
      ? String(initialProduct.min_stock)
      : "2"
  );
  const [isActive, setIsActive] = useState(
    mode === "edit" && initialProduct ? initialProduct.is_active : true
  );
  const [quantity, setQuantity] = useState("1");
  const [note, setNote] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      nameInputRef.current?.focus();
    }, 30);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [onClose]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (mode === "create-and-intake") {
        const res = await fetch("/api/admin/warehouse/intake-new", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            branchId,
            name,
            barcode,
            category,
            purchase_price: Number(purchasePrice),
            selling_price: Number(sellingPrice),
            min_stock: Number(minStock || 0),
            quantity: Number(quantity),
            note,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          setError(json.error ?? "Saqlashda xatolik");
          return;
        }
        onSaved({
          product: json.product as Product,
          quantityAdded: json.intake?.quantity_added,
          stockAfter: json.intake?.quantity_after,
        });
        return;
      }

      const method = mode === "edit" ? "PATCH" : "POST";
      const res = await fetch("/api/admin/products", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: initialProduct?.id,
          name,
          barcode,
          category,
          purchase_price: Number(purchasePrice),
          selling_price: Number(sellingPrice),
          min_stock: Number(minStock || 0),
          is_active: isActive,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Saqlashda xatolik");
        return;
      }

      onSaved({ product: json.product as Product });
    } catch {
      setError("Server bilan bog'lanishda xatolik");
    } finally {
      setSubmitting(false);
    }
  }

  const title =
    mode === "edit"
      ? "Tovarni tahrirlash"
      : mode === "create-and-intake"
        ? "Noma'lum shtrix-kod — Yangi tovar va kirim"
        : "Yangi tovar qo'shish";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-bold text-slate-900">{title}</h3>
            {mode === "create-and-intake" && branchName && (
              <p className="text-xs text-blue-600">
                Filial: <strong>{branchName}</strong>
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Tovar nomi
            </label>
            <input
              ref={nameInputRef}
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Masalan: Kingston NV2 1TB NVMe SSD"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Shtrix-kod
              </label>
              <input
                type="text"
                required
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                onKeyDown={(e) => {
                  // Skaner shtrix-kod maydonida Enter yuborsa formani bexosdan yubormasin
                  if (e.key === "Enter" && !name.trim()) {
                    e.preventDefault();
                    nameInputRef.current?.focus();
                  }
                }}
                placeholder="4820001234567"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 font-mono text-sm outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Kategoriya
              </label>
              <input
                type="text"
                list="product-categories"
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
              />
              <datalist id="product-categories">
                {PRODUCT_CATEGORIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Kelish narxi (so&apos;m)
              </label>
              <input
                type="text"
                inputMode="numeric"
                required
                value={purchasePrice}
                onChange={(e) =>
                  setPurchasePrice(e.target.value.replace(/[^\d]/g, ""))
                }
                placeholder="650000"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Sotish narxi (so&apos;m)
              </label>
              <input
                type="text"
                inputMode="numeric"
                required
                value={sellingPrice}
                onChange={(e) =>
                  setSellingPrice(e.target.value.replace(/[^\d]/g, ""))
                }
                placeholder="780000"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Min. qoldiq (dona)
              </label>
              <input
                type="text"
                inputMode="numeric"
                required
                value={minStock}
                onChange={(e) =>
                  setMinStock(e.target.value.replace(/[^\d]/g, ""))
                }
                placeholder="2"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-blue-600"
              />
            </div>
          </div>

          {mode === "create-and-intake" && (
            <div className="grid gap-3 rounded-xl border border-blue-100 bg-blue-50/50 p-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-semibold text-blue-900">
                  Kirim miqdori (dona)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={quantity}
                  onChange={(e) =>
                    setQuantity(e.target.value.replace(/[^\d]/g, ""))
                  }
                  className="w-full rounded-xl border border-blue-300 bg-white px-3.5 py-2 text-sm font-semibold outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Izoh (ixtiyoriy)
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Yetkazib beruvchi..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-blue-600"
                />
              </div>
            </div>
          )}

          {mode === "edit" && (
            <label className="flex items-center gap-2.5 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              <span>Tovar faol (kassada sotuvga chiqadi)</span>
            </label>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Bekor qilish
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>
                {mode === "create-and-intake"
                  ? "Tovarni yaratish va kirim qilish"
                  : "Saqlash"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
