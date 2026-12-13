export const STORE_NAME = "iComp";

/**
 * Matnli logotip ("iComp").
 * Keyinchalik rasm logotip qo'yish uchun ichidagi <span> ni
 * <img src="/logo.png" alt="iComp" className="h-8 w-auto" /> ga almashtirish kifoya.
 */
export function BrandLogo({
  size = "md",
  subtitle,
}: {
  size?: "sm" | "md" | "lg";
  subtitle?: string;
}) {
  const sizeClass =
    size === "sm"
      ? "text-lg"
      : size === "lg"
        ? "text-2xl"
        : "text-xl";

  return (
    <div className="inline-flex items-center gap-2.5">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-base font-extrabold tracking-tight text-white shadow-sm">
        iC
      </div>
      <div className="leading-tight">
        <span className={`font-extrabold tracking-tight text-slate-900 ${sizeClass}`}>
          <span className="text-blue-600">i</span>Comp
        </span>
        {subtitle && (
          <p className="text-xs font-medium text-slate-500">{subtitle}</p>
        )}
      </div>
    </div>
  );
}
