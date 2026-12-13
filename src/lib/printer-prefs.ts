"use client";

import { useSyncExternalStore } from "react";

export type PrintMode = "direct" | "browser";

export interface PrinterPrefs {
  mode: PrintMode;
  printerName: string | null;
}

const MODE_KEY = "icomp_print_mode";
const PRINTER_KEY = "icomp_printer_name";
const CHANGE_EVENT = "icomp-printer-prefs";

export function readPrinterPrefs(): PrinterPrefs {
  if (typeof window === "undefined") {
    return { mode: "browser", printerName: null };
  }
  const savedMode = window.localStorage.getItem(MODE_KEY);
  const savedPrinter = window.localStorage.getItem(PRINTER_KEY);

  return {
    mode: savedMode === "direct" ? "direct" : "browser",
    printerName: savedPrinter || null,
  };
}

export function savePrinterPrefs(prefs: PrinterPrefs) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(MODE_KEY, prefs.mode);
  if (prefs.printerName) {
    window.localStorage.setItem(PRINTER_KEY, prefs.printerName);
  } else {
    window.localStorage.removeItem(PRINTER_KEY);
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function hasSavedPrintMode(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(MODE_KEY) !== null;
}

function subscribePrefs(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", callback);
  window.addEventListener(CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(CHANGE_EVENT, callback);
  };
}

export function useSavedPrintSetting(
  fallbackMode: PrintMode,
  fallbackPrinter: string
): { mode: PrintMode; printerName: string } {
  const serialized = useSyncExternalStore(
    subscribePrefs,
    () => {
      const m = window.localStorage.getItem(MODE_KEY);
      const p = window.localStorage.getItem(PRINTER_KEY) ?? "";
      return m === null ? "" : `${m}|${p}`;
    },
    () => ""
  );

  if (!serialized) {
    return { mode: fallbackMode, printerName: fallbackPrinter };
  }

  const sep = serialized.indexOf("|");
  const modeStr = sep >= 0 ? serialized.slice(0, sep) : serialized;
  const printerStr = sep >= 0 ? serialized.slice(sep + 1) : "";

  return {
    mode: modeStr === "direct" ? "direct" : "browser",
    printerName: printerStr || fallbackPrinter,
  };
}
