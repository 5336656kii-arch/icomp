import { formatDateTimeUz, formatNumber, formatUZS } from "@/lib/format";
import { STORE_NAME } from "@/components/brand-logo";
import type { PaymentMethod } from "@/types/database";

export interface ReceiptItem {
  productName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface ReceiptData {
  storeName?: string;
  branchName: string;
  branchAddress?: string | null;
  branchPhone?: string | null;
  receiptNumber: string | number;
  createdAt: string;
  cashierName: string;
  items: ReceiptItem[];
  totalAmount: number;
  paymentMethod: PaymentMethod;
  cashReceived?: number | null;
  changeAmount?: number | null;
}

export function Receipt80mm({
  receipt,
  preview = false,
}: {
  receipt: ReceiptData;
  preview?: boolean;
}) {
  const storeName = receipt.storeName ?? STORE_NAME;

  return (
    <div
      className={`receipt-80mm bg-white text-black ${
        preview
          ? "mx-auto w-[76mm] rounded-lg border border-dashed border-slate-300 p-3 shadow-sm"
          : "w-[72mm] p-1"
      }`}
    >
      {/* Do'kon va filial ma'lumotlari */}
      <div className="text-center">
        <p className="text-sm font-bold tracking-wide uppercase">{storeName}</p>
        <p className="mt-0.5 text-xs font-semibold">{receipt.branchName}</p>
        {receipt.branchAddress && (
          <p className="text-[11px] leading-tight">{receipt.branchAddress}</p>
        )}
        {receipt.branchPhone && (
          <p className="text-[11px] leading-tight">Tel: {receipt.branchPhone}</p>
        )}
      </div>

      <div className="my-2 border-t border-dashed border-black" />

      {/* Chek tafsilotlari */}
      <div className="space-y-0.5 text-[11px] leading-snug">
        <div className="flex justify-between gap-2">
          <span>Chek №:</span>
          <span className="font-mono font-bold">#{receipt.receiptNumber}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span>Sana:</span>
          <span>{formatDateTimeUz(receipt.createdAt)}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span>Kassir:</span>
          <span className="truncate">{receipt.cashierName}</span>
        </div>
      </div>

      <div className="my-2 border-t border-dashed border-black" />

      {/* Tovarlar jadvali */}
      <div className="space-y-1.5 text-[11px]">
        <div className="flex justify-between border-b border-dotted border-black pb-1 font-bold">
          <span>Tovar</span>
          <span>Summa</span>
        </div>

        {receipt.items.map((item, idx) => (
          <div key={`${item.productName}-${idx}`} className="leading-tight">
            <p className="font-semibold break-words">{item.productName}</p>
            <div className="flex justify-between text-[11px]">
              <span>
                {item.quantity} x {formatNumber(item.unitPrice)} so&apos;m
              </span>
              <span className="font-mono font-semibold">
                {formatNumber(item.lineTotal)} so&apos;m
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="my-2 border-t border-dashed border-black" />

      {/* Jami va to'lov */}
      <div className="space-y-1 text-xs">
        <div className="flex justify-between text-sm font-bold">
          <span>JAMI:</span>
          <span className="font-mono">{formatUZS(receipt.totalAmount)}</span>
        </div>

        <div className="flex justify-between text-[11px]">
          <span>To&apos;lov turi:</span>
          <span className="font-semibold">
            {receipt.paymentMethod === "cash" ? "Naqd pul" : "Plastik karta"}
          </span>
        </div>

        {receipt.paymentMethod === "cash" &&
          receipt.cashReceived !== null &&
          receipt.cashReceived !== undefined && (
            <>
              <div className="flex justify-between text-[11px]">
                <span>Naqd berildi:</span>
                <span className="font-mono">
                  {formatUZS(receipt.cashReceived)}
                </span>
              </div>
              <div className="flex justify-between text-[11px] font-bold">
                <span>Qaytim:</span>
                <span className="font-mono">
                  {formatUZS(receipt.changeAmount ?? 0)}
                </span>
              </div>
            </>
          )}
      </div>

      <div className="my-2 border-t border-dashed border-black" />

      <p className="text-center text-[11px] font-medium">
        Xaridingiz uchun rahmat!
      </p>
    </div>
  );
}
