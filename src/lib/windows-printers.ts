import "server-only";
import { execFile } from "child_process";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { promisify } from "util";
import type { ReceiptData } from "@/components/receipt-80mm";

const execFileAsync = promisify(execFile);

export interface WindowsPrinterInfo {
  name: string;
  driverName: string;
  portName: string;
  workOffline: boolean;
  isDefault: boolean;
}

export async function listWindowsPrinters(): Promise<WindowsPrinterInfo[]> {
  if (process.platform !== "win32") return [];

  const psScript = `
    $printers = Get-CimInstance Win32_Printer | Select-Object Name, DriverName, PortName, WorkOffline, Default
    if ($null -eq $printers) { "[]" } else { $printers | ConvertTo-Json -Compress }
  `;

  try {
    const { stdout } = await execFileAsync(
      "powershell.exe",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", psScript],
      { timeout: 10000, windowsHide: true }
    );
    const trimmed = stdout.trim();
    if (!trimmed) return [];
    const parsed = JSON.parse(trimmed);
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    return arr
      .filter((p) => p && typeof p.Name === "string")
      .map((p) => ({
        name: String(p.Name),
        driverName: String(p.DriverName ?? ""),
        portName: String(p.PortName ?? ""),
        workOffline: Boolean(p.WorkOffline),
        isDefault: Boolean(p.Default),
      }));
  } catch {
    return [];
  }
}

export function pickRecommendedXpPrinter(
  printers: WindowsPrinterInfo[]
): WindowsPrinterInfo | null {
  if (printers.length === 0) return null;

  const isXp = (p: WindowsPrinterInfo) =>
    p.name.toLowerCase().includes("xp-365") ||
    p.name.toLowerCase().includes("xprinter") ||
    p.driverName.toLowerCase().includes("xp-365") ||
    p.driverName.toLowerCase().includes("xprinter");

  return (
    printers.find((p) => isXp(p) && !p.workOffline) ??
    printers.find((p) => p.isDefault && !p.workOffline) ??
    printers.find((p) => !p.workOffline) ??
    printers.find((p) => isXp(p)) ??
    printers[0] ??
    null
  );
}

export async function setDefaultWindowsPrinter(
  requestedName: string
): Promise<WindowsPrinterInfo> {
  const printers = await listWindowsPrinters();
  const match = printers.find((p) => p.name === requestedName);
  if (!match) {
    throw new Error("Tanlangan printer Windows tizimida topilmadi.");
  }

  await execFileAsync(
    "rundll32.exe",
    ["PRINTUI.DLL,PrintUIEntry", "/y", "/n", match.name],
    { timeout: 10000, windowsHide: true }
  );

  return match;
}

export async function printReceiptDirectWindows(
  requestedPrinterName: string | null | undefined,
  receipt: ReceiptData
): Promise<{ printerName: string }> {
  if (process.platform !== "win32") {
    throw new Error(
      "To'g'ridan-to'g'ri USB printer chop etish faqat Windows serverda ishlaydi."
    );
  }

  const printers = await listWindowsPrinters();
  const target = requestedPrinterName
    ? printers.find((p) => p.name === requestedPrinterName)
    : pickRecommendedXpPrinter(printers);

  if (!target) {
    throw new Error(
      "Ulangan printer topilmadi. USB kabelni va printer drayverini tekshiring."
    );
  }

  if (target.workOffline) {
    throw new Error(
      `"${target.name}" (${target.portName}) hozir oflayn. Faol USB portdagi printerni tanlang.`
    );
  }

  const scriptPath = path.join(process.cwd(), "scripts", "print-receipt-xp.ps1");
  const tempFile = path.join(
    os.tmpdir(),
    `icomp-receipt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`
  );

  await fs.writeFile(
    tempFile,
    JSON.stringify({
      printerName: target.name,
      receipt,
    }),
    "utf8"
  );

  try {
    await execFileAsync(
      "powershell.exe",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", scriptPath, tempFile],
      { timeout: 15000, windowsHide: true }
    );
  } finally {
    await fs.unlink(tempFile).catch(() => {});
  }

  return { printerName: target.name };
}
