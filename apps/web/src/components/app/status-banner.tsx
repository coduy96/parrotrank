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
      "border-lime-core/40 bg-lime-core/10 text-lime-bright",
    iconColor: "text-lime-bright",
    role: "status",
    live: "polite",
  },
  error: {
    container: "border-red-500/40 bg-red-500/10 text-red-200",
    iconColor: "text-red-400",
    role: "alert",
    live: "assertive",
  },
  warning: {
    container:
      "border-beak-amber/40 bg-beak-amber/10 text-amber-200",
    iconColor: "text-beak-amber",
    role: "status",
    live: "polite",
  },
  info: {
    container: "border-teal-border bg-teal-elevated/80 text-ivory",
    iconColor: "text-lime-core",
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
          className="shrink-0 rounded-md p-1 opacity-75 transition hover:bg-teal-deep/40 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
