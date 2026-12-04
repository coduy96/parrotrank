"use client";

import { useCallback, useMemo, useState } from "react";
import { Brain, Loader2, Plus, Trash2 } from "lucide-react";
import { apiFetch, type BrandMemoryRecord } from "@/lib/api";
import { EmptyState } from "@/components/app/empty-state";

interface Props {
  projectId: string;
  memories: BrandMemoryRecord[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

const CATEGORIES = [
  {
    id: "positioning",
    label: "Positioning",
    hint: "Core differentiators and category angle",
    placeholder:
      "e.g. ParrotRank is the first open-source AGPLv3 AEO & GEO growth engine with native MCP and CLI support.",
  },
  {
    id: "proof_points",
    label: "Proof Points",
    hint: "Verified metrics (MRR, GitHub stars, latency, customers)",
    placeholder:
      "e.g. 100% open-source AGPLv3 self-hostable with 2-container Docker Compose, zero hidden API markups.",
  },
  {
    id: "voice",
    label: "Brand Voice",
    hint: "Tone of voice and writing style rules",
    placeholder:
      "e.g. Direct, technical, developer-first tone. Cite concrete benchmarks and avoid vague superlatives.",
  },
  {
    id: "winning_format",
    label: "Winning Format",
    hint: "Page formats AI engines cite most for your brand",
    placeholder:
      "e.g. Markdown comparison tables with explicit pricing tiers, latency numbers, and FAQ JSON-LD.",
  },
  {
    id: "do_not_say",
    label: "Do Not Say (Guardrail)",
    hint: "Phrases or competitor claims strictly forbidden in drafts",
    placeholder:
      "e.g. Never claim SOC 2 Type II certification or guarantee #1 ChatGPT rankings.",
  },
] as const;

type CategoryFilter = "all" | BrandMemoryRecord["category"];

export function BrandMemoryTab({
  projectId,
  memories,
  onRefresh,
  onNotify,
  onError,
}: Props) {
  const [category, setCategory] =
    useState<BrandMemoryRecord["category"]>("proof_points");
  const [keyName, setKeyName] = useState("");
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const selectedCategoryMeta = useMemo(
    () => CATEGORIES.find((c) => c.id === category) ?? CATEGORIES[1],
    [category]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<CategoryFilter, number> = {
      all: memories.length,
      positioning: 0,
      proof_points: 0,
      voice: 0,
      winning_format: 0,
      do_not_say: 0,
    };
    for (const m of memories) {
      counts[m.category] = (counts[m.category] ?? 0) + 1;
    }
    return counts;
  }, [memories]);

  const filterTabs = useMemo(
    () => [
      { id: "all" as const, label: `All (${categoryCounts.all})` },
      ...CATEGORIES.filter((c) => categoryCounts[c.id] > 0).map((c) => ({
        id: c.id as CategoryFilter,
        label: `${c.label} (${categoryCounts[c.id]})`,
      })),
    ],
    [categoryCounts]
  );

  const effectiveFilter: CategoryFilter =
    categoryFilter !== "all" && categoryCounts[categoryFilter] === 0
      ? "all"
      : categoryFilter;

  const filteredMemories = useMemo(
    () =>
      effectiveFilter === "all"
        ? memories
        : memories.filter((m) => m.category === effectiveFilter),
    [effectiveFilter, memories]
  );

  const handleSave = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const trimmedKey = keyName.trim();
      const trimmedContent = content.trim();
      if (!trimmedKey || !trimmedContent) {
        onError("Provide both a memory key and rule content.");
        return;
      }
      setSaving(true);
      try {
        await apiFetch(`/v1/projects/${projectId}/memory`, {
          method: "PUT",
          body: JSON.stringify({
            category,
            key: trimmedKey,
            content: trimmedContent,
            source: "manual",
          }),
        });
        setKeyName("");
        setContent("");
        onNotify(
          "Saved Brand Memory rule — automatically applied to future drafts & agents."
        );
        await onRefresh();
      } catch (err) {
        onError(err instanceof Error ? err.message : "Failed to save memory");
      } finally {
        setSaving(false);
      }
    },
    [category, content, keyName, onError, onNotify, onRefresh, projectId]
  );

  const handleDelete = useCallback(
    async (memoryId: string) => {
      setDeletingId(memoryId);
      try {
        await apiFetch(`/v1/projects/${projectId}/memory/${memoryId}`, {
          method: "DELETE",
        });
        setConfirmDeleteId(null);
        onNotify("Removed Brand Memory rule.");
        await onRefresh();
      } catch (err) {
        onError(err instanceof Error ? err.message : "Failed to delete memory");
      } finally {
        setDeletingId(null);
      }
    },
    [onError, onNotify, onRefresh, projectId]
  );

  const handleFilterKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      const delta = e.key === "ArrowRight" ? 1 : -1;
      const nextIndex =
        (currentIndex + delta + filterTabs.length) % filterTabs.length;
      const nextTab = filterTabs[nextIndex];
      if (nextTab) {
        setCategoryFilter(nextTab.id);
        document.getElementById(`memory-filter-${nextTab.id}`)?.focus();
      }
    },
    [filterTabs]
  );

  return (
    <div className="mt-6 space-y-6">
      <form
        onSubmit={handleSave}
        className="rounded-xl border border-teal-border bg-teal-surface/75 p-5"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-ivory">
          <Brain className="h-4 w-4 text-lime-bright" aria-hidden="true" />
          Add Persistent Brand Memory Rule
        </div>
        <p className="mt-1 text-xs leading-relaxed text-ivory-muted">
          Every comparison page, agent prompt, and CLI/MCP draft reads this
          workspace memory automatically — compounding retention over time.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor="memory-category"
              className="mb-1 block text-[11px] font-medium text-ivory-muted"
            >
              Category
            </label>
            <select
              id="memory-category"
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as BrandMemoryRecord["category"])
              }
              aria-describedby="memory-category-hint"
              className="w-full rounded-lg border border-teal-border bg-teal-deep px-3 py-2 text-xs text-ivory outline-none transition focus:border-lime-core focus:ring-1 focus:ring-lime-core/50"
            >
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="memory-key"
              className="mb-1 block text-[11px] font-medium text-ivory-muted"
            >
              Rule key
            </label>
            <input
              id="memory-key"
              type="text"
              required
              value={keyName}
              onChange={(e) => setKeyName(e.target.value)}
              placeholder="e.g. github_stars, pricing_wedge"
              className="w-full rounded-lg border border-teal-border bg-teal-deep px-3 py-2 font-mono text-xs text-ivory placeholder:text-ivory-subtle outline-none transition focus:border-lime-core focus:ring-1 focus:ring-lime-core/50"
            />
          </div>
        </div>

        <p
          id="memory-category-hint"
          className="mt-2 font-mono text-[11px] text-ivory-subtle"
        >
          {selectedCategoryMeta.label}: {selectedCategoryMeta.hint}
        </p>

        <div className="mt-3">
          <div className="mb-1 flex items-center justify-between gap-2">
            <label
              htmlFor="memory-content"
              className="text-[11px] font-medium text-ivory-muted"
            >
              Rule details
            </label>
            <span className="font-mono text-[10px] text-ivory-subtle">
              {content.length} chars
            </span>
          </div>
          <textarea
            id="memory-content"
            rows={3}
            required
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={selectedCategoryMeta.placeholder}
            className="w-full rounded-lg border border-teal-border bg-teal-deep p-3 text-sm text-ivory placeholder:text-ivory-subtle outline-none transition focus:border-lime-core focus:ring-1 focus:ring-lime-core/50"
          />
        </div>

        <button
          type="submit"
          disabled={saving || !keyName.trim() || !content.trim()}
          className="bg-lime-gradient mt-3 inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold text-teal-deep transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-bright disabled:opacity-50"
        >
          {saving ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {saving ? "Saving..." : "Save Memory Rule"}
        </button>
      </form>

      <div className="rounded-xl border border-teal-border bg-teal-surface/75 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-ivory">
            Stored Brand Memory ({memories.length})
          </h2>
          {memories.length > 0 && filterTabs.length > 2 ? (
            <div
              role="tablist"
              aria-label="Filter Brand Memory by category"
              className="flex flex-wrap gap-1.5"
            >
              {filterTabs.map((tab, index) => {
                const selected = effectiveFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    id={`memory-filter-${tab.id}`}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    aria-controls="brand-memory-list"
                    tabIndex={selected ? 0 : -1}
                    onClick={() => setCategoryFilter(tab.id)}
                    onKeyDown={(e) => handleFilterKeyDown(e, index)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70 ${
                      selected
                        ? "bg-lime-gradient font-bold text-teal-deep"
                        : "border border-teal-border bg-teal-deep text-ivory-muted hover:text-ivory"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        <div
          id="brand-memory-list"
          role="tabpanel"
          aria-labelledby={
            filterTabs.length > 2
              ? `memory-filter-${effectiveFilter}`
              : undefined
          }
          className="mt-4"
        >
          {filteredMemories.length === 0 ? (
            <EmptyState
              icon={<Brain className="h-5 w-5" />}
              title={
                memories.length === 0
                  ? "No brand memory rules yet"
                  : "No rules in this category"
              }
              description={
                memories.length === 0
                  ? "Add positioning angles, verified proof points, or do-not-say guardrails above so every AI-generated comparison stays accurate."
                  : "Switch back to All to see your stored memory rules."
              }
              action={
                memories.length > 0 && effectiveFilter !== "all" ? (
                  <button
                    type="button"
                    onClick={() => setCategoryFilter("all")}
                    className="rounded-lg border border-teal-border bg-teal-deep px-3 py-1.5 text-xs font-semibold text-ivory transition hover:border-lime-core/50"
                  >
                    Show all ({memories.length})
                  </button>
                ) : null
              }
              className="py-8"
            />
          ) : (
            <div className="divide-y divide-teal-border/70">
              {filteredMemories.map((m) => {
                const isDeleting = deletingId === m.id;
                const isConfirming = confirmDeleteId === m.id;
                return (
                  <div
                    key={m.id}
                    className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-start"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                            m.category === "do_not_say"
                              ? "bg-red-500/15 text-red-300"
                              : m.category === "proof_points"
                              ? "bg-lime-core/15 text-lime-bright"
                              : "bg-teal-deep text-ivory-muted"
                          }`}
                        >
                          {m.category.replaceAll("_", " ")}
                        </span>
                        <span className="break-all font-mono text-xs font-semibold text-ivory">
                          {m.key}
                        </span>
                        <span className="font-mono text-[10px] text-ivory-subtle">
                          via {m.source}
                        </span>
                      </div>
                      <p className="mt-1.5 break-words text-sm leading-relaxed text-ivory-muted">
                        {m.content}
                      </p>
                    </div>

                    {isConfirming ? (
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => void handleDelete(m.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-500/50 bg-red-500/15 px-2.5 py-1 text-xs font-semibold text-red-200 transition hover:bg-red-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 disabled:opacity-50"
                        >
                          {isDeleting ? (
                            <Loader2
                              className="h-3 w-3 animate-spin"
                              aria-hidden="true"
                            />
                          ) : null}
                          {isDeleting ? "Deleting..." : "Confirm"}
                        </button>
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg border border-teal-border px-2.5 py-1 text-xs text-ivory-muted transition hover:text-ivory focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(m.id)}
                        aria-label={`Delete brand memory rule ${m.key}`}
                        className="shrink-0 self-start rounded-lg border border-teal-border p-1.5 text-ivory-subtle transition hover:border-red-500/40 hover:text-red-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-core/70"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
