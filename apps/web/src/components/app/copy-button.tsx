"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

interface CopyButtonProps {
  text: string;
  label?: string;
  copiedLabel?: string;
  ariaLabel?: string;
  className?: string;
  size?: "xs" | "sm";
}

export function CopyButton({
  text,
  label = "Copy",
  copiedLabel = "Copied",
  ariaLabel,
  className = "",
  size = "xs",
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleCopy = useCallback(async () => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      timerRef.current = setTimeout(() => {
        setCopied(false);
        timerRef.current = null;
      }, 1800);
    } catch {
      // Clipboard API unavailable in restricted contexts; ignore safely.
    }
  }, [text]);

  const sizeClass =
    size === "sm" ? "px-3 py-1.5 text-xs gap-1.5" : "px-2.5 py-1.5 text-xs gap-1";

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      aria-label={ariaLabel ?? (copied ? copiedLabel : label)}
      className={`inline-flex shrink-0 items-center rounded-lg border font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
        copied
          ? "border-signal-emerald/40 bg-signal-emerald/10 text-signal-emerald"
          : "border-white/[0.1] bg-recessed text-ink-muted hover:border-white/20 hover:text-ink"
      } ${sizeClass} ${className}`}
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 text-signal-emerald" aria-hidden="true" />
      ) : (
        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      <span>{copied ? copiedLabel : label}</span>
      <span className="sr-only" aria-live="polite">
        {copied ? `${copiedLabel} to clipboard` : ""}
      </span>
    </button>
  );
}
