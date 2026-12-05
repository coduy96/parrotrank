"use client";

import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
} from "lucide-react";

export type StatusBannerVariant = "success" | "error" | "warning" | "info";

interface StatusBannerProps {
  variant: StatusBannerVariant;
  message: string;
  onDismiss?: () => void;
  className?: string;
}

const VARIANT_STYLES: Record<
  StatusBannerVariant,
  {
    container: string;
    iconColor: string;
    role: "status" | "alert";
    live: "polite" | "assertive";
  }
> = {
  success: {
    container:
      "border-signal-emerald/30 bg-signal-emerald/[0.07] text-ink",
    iconColor: "text-signal-emerald",
    role: "status",
    live: "polite",
  },
  error: {
    container: "border-signal-red/35 bg-signal-red/[0.08] text-red-200",
    iconColor: "text-signal-red",
    role: "alert",
    live: "assertive",
  },
  warning: {
    container:
      "border-signal-amber/35 bg-signal-amber/[0.08] text-amber-200",
    iconColor: "text-signal-amber",
    role: "status",
    live: "polite",
  },
  info: {
    container: "border-white/[0.1] bg-surface text-ink",
    iconColor: "text-ink-muted",
    role: "status",
    live: "polite",
  },
};

function VariantIcon({
  variant,
  className,
}: {
  variant: StatusBannerVariant;
  className: string;
}) {
  switch (variant) {
    case "success":
      return <CheckCircle2 className={className} aria-hidden="true" />;
    case "error":
      return <AlertCircle className={className} aria-hidden="true" />;
    case "warning":
      return <AlertTriangle className={className} aria-hidden="true" />;
    case "info":
      return <Info className={className} aria-hidden="true" />;
  }
}

export function StatusBanner({
  variant,
  message,
  onDismiss,
  className = "",
}: StatusBannerProps) {
  const style = VARIANT_STYLES[variant];

  return (
    <div
      role={style.role}
      aria-live={style.live}
      className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${style.container} ${className}`}
    >
      <div className="flex min-w-0 items-start gap-2.5">
        <VariantIcon
          variant={variant}
          className={`mt-0.5 h-4 w-4 shrink-0 ${style.iconColor}`}
        />
        <span className="min-w-0 break-words leading-relaxed">{message}</span>
      </div>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="shrink-0 rounded-md p-1 opacity-70 transition hover:bg-white/[0.08] hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/75"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
