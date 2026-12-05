"use client";

import type { ReactNode } from "react";

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className = "",
}: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.1] bg-surface/40 px-6 py-10 text-center ${className}`}
    >
      <div
        className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/[0.1] bg-recessed text-ink"
        aria-hidden="true"
      >
        {icon}
      </div>
      <h3 className="mt-4 text-sm font-medium tracking-tight text-ink">
        {title}
      </h3>
      <p className="mt-1.5 max-w-md text-xs leading-relaxed text-ink-muted">
        {description}
      </p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
