"use client";

import { isSafeHttpUrl } from "@/lib/url-safety";

export interface SessionUserSummary {
  name?: string | null;
  email?: string | null;
  image?: string | null;
}

export function UserIdentityCard({
  user,
  className = "",
}: {
  user: SessionUserSummary;
  className?: string;
}) {
  const displayName = user.name?.trim() || "Signed in";
  const displayEmail = user.email?.trim() || "";
  const initial = (displayName || displayEmail || "P").charAt(0).toUpperCase();
  const safeImage = isSafeHttpUrl(user.image) ? user.image : null;

  return (
    <div
      className={`flex items-center gap-2.5 rounded-lg border border-white/[0.08] bg-surface/70 px-2.5 py-2 ${className}`}
    >
      {safeImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={safeImage}
          alt={displayName}
          referrerPolicy="no-referrer"
          className="h-7 w-7 shrink-0 rounded-full border border-white/[0.1] object-cover"
        />
      ) : (
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/[0.1] bg-elevated font-mono text-xs font-semibold text-ink">
          {initial}
        </span>
      )}
      <div className="min-w-0">
        <div className="truncate text-xs font-medium text-ink">
          {displayName}
        </div>
        {displayEmail ? (
          <div className="truncate font-mono text-[10px] text-ink-subtle">
            {displayEmail}
          </div>
        ) : null}
      </div>
    </div>
  );
}
