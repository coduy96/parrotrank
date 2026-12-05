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
      className={`flex items-center gap-2.5 rounded-lg border border-teal-border/80 bg-teal-surface/65 px-2.5 py-2 ${className}`}
    >
      {safeImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={safeImage}
          alt={displayName}
          referrerPolicy="no-referrer"
          className="h-7 w-7 shrink-0 rounded-full border border-teal-border object-cover"
        />
      ) : (
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-lime-core/15 font-mono text-xs font-bold text-lime-bright">
          {initial}
        </span>
      )}
      <div className="min-w-0">
        <div className="truncate text-xs font-semibold text-ivory">
          {displayName}
        </div>
        {displayEmail ? (
          <div className="truncate font-mono text-[10px] text-ivory-subtle">
            {displayEmail}
          </div>
        ) : null}
      </div>
    </div>
  );
}
