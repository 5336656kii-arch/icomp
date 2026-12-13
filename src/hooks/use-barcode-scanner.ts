"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface ScanMeta {
  source: "input" | "burst-intercept" | "global-capture";
  durationMs: number;
  charCount: number;
}

interface UseBarcodeScannerOptions {
  enabled?: boolean;
  minLength?: number;
  maxIntervalMs?: number;
  onScan: (code: string, meta: ScanMeta) => void;
}

interface BurstState {
  target: HTMLInputElement | HTMLTextAreaElement | null;
  snapshotValue: string;
  snapshotStart: number | null;
  snapshotEnd: number | null;
  chars: string;
  startTime: number;
  lastTime: number;
}

function isEditableElement(
  el: EventTarget | null
): el is HTMLInputElement | HTMLTextAreaElement {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled;
  if (el instanceof HTMLInputElement) {
    const nonTextTypes = new Set([
      "button",
      "checkbox",
      "radio",
      "submit",
      "reset",
      "file",
      "range",
      "color",
      "hidden",
    ]);
    return !nonTextTypes.has(el.type) && !el.readOnly && !el.disabled;
  }
  return false;
}

function restoreInputValue(
  el: HTMLInputElement | HTMLTextAreaElement,
  value: string,
  selStart: number | null,
  selEnd: number | null
) {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const nativeSetter = Object.getOwnPropertyDescriptor(proto, "value")?.set;

  // React 16-19 _valueTracker bilan mos ishlashi uchun qiymatni tiklaymiz
  const tracker = (el as unknown as { _valueTracker?: { setValue?: (v: string) => void } })
    ._valueTracker;
  if (tracker?.setValue) {
    tracker.setValue(el.value === value ? "__reset__" : el.value);
  }

  if (nativeSetter) {
    nativeSetter.call(el, value);
  } else {
    el.value = value;
  }

  el.dispatchEvent(new Event("input", { bubbles: true }));

  if (selStart !== null && selEnd !== null && typeof el.setSelectionRange === "function") {
    try {
      el.setSelectionRange(selStart, selEnd);
    } catch {
      // ba'zi input turlari setSelectionRange ni qo'llamaydi
    }
  }
}

export function useBarcodeScanner({
  enabled = true,
  minLength = 4,
  maxIntervalMs = 80,
  maxAvgIntervalMs = 55,
  onScan,
}: UseBarcodeScannerOptions & { maxAvgIntervalMs?: number }) {
  const scanInputRef = useRef<HTMLInputElement | null>(null);
  const [scanValue, setScanValue] = useState("");
  const [isFocused, setIsFocused] = useState(false);

  const onScanRef = useRef(onScan);
  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  const burstRef = useRef<BurstState>({
    target: null,
    snapshotValue: "",
    snapshotStart: null,
    snapshotEnd: null,
    chars: "",
    startTime: 0,
    lastTime: 0,
  });

  const globalBufferRef = useRef<{
    chars: string;
    startTime: number;
    lastTime: number;
  }>({
    chars: "",
    startTime: 0,
    lastTime: 0,
  });

  const resetBurst = useCallback(() => {
    burstRef.current = {
      target: null,
      snapshotValue: "",
      snapshotStart: null,
      snapshotEnd: null,
      chars: "",
      startTime: 0,
      lastTime: 0,
    };
  }, []);

  const focusScanInput = useCallback(() => {
    requestAnimationFrame(() => {
      const input = scanInputRef.current;
      if (input && !input.disabled) {
        input.focus({ preventScroll: true });
      }
    });
  }, []);

  // Boshlanishida va enabled qayta yoqilganda (masalan modal yopilganda) fokusni qaytarish
  useEffect(() => {
    if (enabled) {
      focusScanInput();
    }
  }, [enabled, focusScanInput]);

  // Chop etish oynasi yopilgandan keyin fokusni skanerga qaytarish
  useEffect(() => {
    const handleAfterPrint = () => {
      if (enabled) {
        focusScanInput();
      }
    };
    window.addEventListener("afterprint", handleAfterPrint);
    return () => window.removeEventListener("afterprint", handleAfterPrint);
  }, [enabled, focusScanInput]);

  // Global USB skaner tutqichi (boshqa maydonda fokus bo'lsa ham son/to'lovni buzmaydi)
  useEffect(() => {
    if (!enabled) {
      resetBurst();
      globalBufferRef.current = { chars: "", startTime: 0, lastTime: 0 };
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const target = e.target;
      const scanInput = scanInputRef.current;

      // 1-holat: Fokus skaner maydonining o'zida
      if (scanInput && target === scanInput) {
        resetBurst();
        return;
      }

      const now = performance.now();

      // 2-holat: Fokus boshqa yoziladigan maydonda (masalan miqdor, to'lov summasi, qidiruv)
      if (isEditableElement(target)) {
        if (e.key === "Enter") {
          const b = burstRef.current;
          const timeSinceLast = now - b.lastTime;
          const totalDuration = b.lastTime - b.startTime;
          const avgInterval =
            b.chars.length > 1 ? totalDuration / (b.chars.length - 1) : 999;

          if (
            b.target === target &&
            b.chars.length >= minLength &&
            timeSinceLast <= maxIntervalMs + 35 &&
            avgInterval <= maxAvgIntervalMs
          ) {
            e.preventDefault();
            e.stopPropagation();

            const scannedCode = b.chars.trim();
            restoreInputValue(target, b.snapshotValue, b.snapshotStart, b.snapshotEnd);
            resetBurst();

            if (scannedCode) {
              setScanValue("");
              focusScanInput();
              onScanRef.current(scannedCode, {
                source: "burst-intercept",
                durationMs: Math.round(now - b.startTime),
                charCount: scannedCode.length,
              });
            }
          } else {
            resetBurst();
          }
          return;
        }

        if (e.key.length === 1) {
          const b = burstRef.current;
          const dt = now - b.lastTime;

          if (b.target === target && dt <= maxIntervalMs) {
            b.chars += e.key;
            b.lastTime = now;
            // Skaner tezligi tasdiqlangach keyingi belgilarni maydonga tushirmaymiz
            if (b.chars.length >= 3) {
              e.preventDefault();
              e.stopPropagation();
            }
          } else {
            burstRef.current = {
              target,
              snapshotValue: target.value,
              snapshotStart: target.selectionStart,
              snapshotEnd: target.selectionEnd,
              chars: e.key,
              startTime: now,
              lastTime: now,
            };
          }
        } else if (e.key !== "Shift") {
          resetBurst();
        }
        return;
      }

      // 3-holat: Fokus sahifaning oddiy joyida (tugma, jadval, bo'sh joy)
      resetBurst();
      const gb = globalBufferRef.current;

      if (e.key === "Enter") {
        if (gb.chars.length > 0 && now - gb.lastTime <= 1000) {
          e.preventDefault();
          e.stopPropagation();
          const code = gb.chars.trim();
          const dur = Math.round(now - gb.startTime);
          globalBufferRef.current = { chars: "", startTime: 0, lastTime: 0 };
          if (code) {
            setScanValue("");
            focusScanInput();
            onScanRef.current(code, {
              source: "global-capture",
              durationMs: dur,
              charCount: code.length,
            });
          }
        }
        return;
      }

      if (e.key.length === 1) {
        // Agar tugma ustida Space bosilsa va buffer bo'sh bo'lsa, tugma bosilishiga tegmaymiz
        if (
          e.key === " " &&
          gb.chars.length === 0 &&
          target instanceof HTMLElement &&
          (target.tagName === "BUTTON" || target.tagName === "A")
        ) {
          return;
        }

        e.preventDefault();
        if (now - gb.lastTime > 400 || gb.chars.length === 0) {
          globalBufferRef.current = {
            chars: e.key,
            startTime: now,
            lastTime: now,
          };
        } else {
          gb.chars += e.key;
          gb.lastTime = now;
        }
        setScanValue(globalBufferRef.current.chars);
        focusScanInput();
      }
    };

    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [enabled, minLength, maxIntervalMs, maxAvgIntervalMs, focusScanInput, resetBurst]);

  const inputStartTimeRef = useRef<number>(0);

  const handleScanInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const next = e.target.value;
      if (!scanValue && next) {
        inputStartTimeRef.current = performance.now();
      }
      setScanValue(next);
    },
    [scanValue]
  );

  const handleScanInputKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") {
        e.preventDefault();
        const code = scanValue.trim();
        if (!code) return;
        const dur = inputStartTimeRef.current
          ? Math.round(performance.now() - inputStartTimeRef.current)
          : 0;
        inputStartTimeRef.current = 0;
        setScanValue("");
        onScanRef.current(code, {
          source: "input",
          durationMs: dur,
          charCount: code.length,
        });
        focusScanInput();
      }
    },
    [scanValue, focusScanInput]
  );

  return {
    scanInputRef,
    scanValue,
    setScanValue,
    isFocused,
    focusScanInput,
    scanInputProps: {
      ref: scanInputRef,
      value: scanValue,
      onChange: handleScanInputChange,
      onKeyDown: handleScanInputKeyDown,
      onFocus: () => setIsFocused(true),
      onBlur: () => setIsFocused(false),
      autoComplete: "off",
      autoCorrect: "off",
      spellCheck: false,
    },
  };
}
