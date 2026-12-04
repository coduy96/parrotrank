"use client";

export function WorkspaceBadgeSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading workspace details"
      className="animate-pulse space-y-2 rounded-lg border border-teal-border bg-teal-surface/70 px-3 py-2.5"
    >
      <div className="h-3 w-24 rounded bg-teal-elevated" />
      <div className="h-3 w-32 rounded bg-teal-elevated" />
      <div className="h-3 w-20 rounded bg-teal-elevated" />
      <span className="sr-only">Loading workspace details</span>
    </div>
  );
}

export function ProjectCardSkeletonList({ count = 3 }: { count?: number }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading workspace projects"
      className="space-y-4"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="animate-pulse rounded-xl border border-teal-border bg-teal-surface/75 p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-3">
              <div className="flex items-center gap-3">
                <div className="h-5 w-44 rounded bg-teal-elevated" />
                <div className="h-4 w-28 rounded bg-teal-deep" />
              </div>
              <div className="flex flex-wrap gap-3">
                <div className="h-3.5 w-32 rounded bg-teal-elevated" />
                <div className="h-3.5 w-24 rounded bg-teal-deep" />
                <div className="h-3.5 w-28 rounded bg-teal-deep" />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-8 w-36 rounded-lg bg-teal-elevated" />
              <div className="h-8 w-28 rounded-lg bg-teal-deep" />
            </div>
          </div>
        </div>
      ))}
      <span className="sr-only">Loading workspace projects</span>
    </div>
  );
}

export function SettingsSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading workspace settings"
      className="mt-8 animate-pulse space-y-8"
    >
      <div className="space-y-4">
        <div className="h-4 w-56 rounded bg-teal-elevated" />
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="rounded-xl border border-teal-border bg-teal-surface/75 p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <div className="h-4 w-36 rounded bg-teal-elevated" />
                  <div className="h-5 w-24 rounded-full bg-teal-deep" />
                </div>
                <div className="h-3 w-72 max-w-full rounded bg-teal-deep" />
              </div>
            </div>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <div className="h-9 flex-1 rounded-lg bg-teal-deep" />
              <div className="h-9 w-24 rounded-lg bg-teal-elevated" />
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-teal-border bg-teal-surface/75 p-6">
        <div className="h-4 w-64 rounded bg-teal-elevated" />
        <div className="mt-2 h-3 w-80 max-w-full rounded bg-teal-deep" />
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <div className="h-9 flex-1 rounded-lg bg-teal-deep" />
          <div className="h-9 w-28 rounded-lg bg-teal-elevated" />
        </div>
        <div className="mt-5 space-y-3">
          <div className="h-4 w-full rounded bg-teal-deep" />
          <div className="h-4 w-full rounded bg-teal-deep" />
        </div>
      </div>

      <div className="rounded-xl border border-teal-border bg-teal-surface/75 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="h-4 w-56 rounded bg-teal-elevated" />
            <div className="h-3 w-72 max-w-full rounded bg-teal-deep" />
          </div>
          <div className="h-9 w-40 rounded-lg bg-teal-elevated" />
        </div>
      </div>

      <span className="sr-only">Loading workspace settings</span>
    </div>
  );
}

export function OAuthConsentSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Verifying OAuth authorization request"
      className="mt-6 animate-pulse space-y-4"
    >
      <div className="h-11 rounded-lg border border-teal-border bg-teal-deep/70" />
      <div className="space-y-2">
        <div className="h-3.5 w-28 rounded bg-teal-elevated" />
        <div className="h-10 rounded-lg border border-teal-border bg-teal-deep/70" />
      </div>
      <div className="space-y-2 rounded-lg border border-teal-border bg-teal-deep/70 p-4">
        <div className="h-3.5 w-36 rounded bg-teal-elevated" />
        <div className="h-3 w-full rounded bg-teal-surface" />
        <div className="h-3 w-5/6 rounded bg-teal-surface" />
        <div className="h-3 w-4/5 rounded bg-teal-surface" />
      </div>
      <div className="flex gap-3 pt-2">
        <div className="h-10 flex-1 rounded-lg bg-teal-deep" />
        <div className="h-10 flex-1 rounded-lg bg-teal-elevated" />
      </div>
      <span className="sr-only">
        Verifying OAuth client registration and loading workspaces
      </span>
    </div>
  );
}
