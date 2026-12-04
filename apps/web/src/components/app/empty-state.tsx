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
      className={`flex flex-col items-center justify-center rounded-xl border border-dashed border-teal-border bg-teal-surface/40 px-6 py-10 text-center ${className}`}
    >
      <div
        className="flex h-11 w-11 items-center justify-center rounded-xl border border-teal-border bg-teal-deep text-lime-bright"
        aria-hidden="true"
      >
        {icon}
      </div>
      <h3 className="mt-4 text-sm font-semibold tracking-tight text-ivory">
        {title}
      </h3>
      <p className="mt-1.5 max-w-md text-xs leading-relaxed text-ivory-muted">
        {description}
      </p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
