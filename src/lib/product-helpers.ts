export const PRODUCT_CATEGORIES = [
  "Protsessor",
  "Operativ xotira (RAM)",
  "SSD / HDD",
  "Videokarta",
  "Ona plata",
  "Quvvat bloki (PSU)",
  "Korpus",
  "Monitor",
  "Noutbuk",
  "Klaviatura / Sichqoncha",
  "Tarmoq qurilmalari",
  "Kabel / Aksessuar",
  "Boshqa",
] as const;

export interface ParsedProductInput {
  name: string;
  barcode: string;
  category: string;
  purchase_price: number;
  selling_price: number;
  min_stock: number;
  is_active: boolean;
}

export function validateProductPayload(body: Record<string, unknown>):
  | { ok: true; data: ParsedProductInput }
  | { ok: false; error: string } {
  const name = String(body.name ?? "").trim();
  const barcode = String(body.barcode ?? "").trim();
  const category = String(body.category ?? "Boshqa").trim() || "Boshqa";
  const purchasePrice = Number(body.purchase_price);
  const sellingPrice = Number(body.selling_price);
  const minStock =
    body.min_stock === undefined || body.min_stock === ""
      ? 0
      : Number(body.min_stock);
  const isActive = body.is_active === undefined ? true : Boolean(body.is_active);

  if (name.length < 2) {
    return {
      ok: false,
      error: "Tovar nomi kamida 2 ta belgidan iborat bo'lishi kerak",
    };
  }

  if (barcode.length < 2) {
    return { ok: false, error: "Shtrix-kodni kiriting" };
  }

  if (!Number.isFinite(purchasePrice) || purchasePrice < 0) {
    return {
      ok: false,
      error: "Kelish narxi 0 yoki undan katta raqam bo'lishi kerak",
    };
  }

  if (!Number.isFinite(sellingPrice) || sellingPrice < 0) {
    return {
      ok: false,
      error: "Sotish narxi 0 yoki undan katta raqam bo'lishi kerak",
    };
  }

  if (!Number.isInteger(minStock) || minStock < 0) {
    return {
      ok: false,
      error: "Minimal qoldiq 0 yoki musbat butun son bo'lishi kerak",
    };
  }

  return {
    ok: true,
    data: {
      name,
      barcode,
      category,
      purchase_price: Math.round(purchasePrice * 100) / 100,
      selling_price: Math.round(sellingPrice * 100) / 100,
      min_stock: minStock,
      is_active: isActive,
    },
  };
}
