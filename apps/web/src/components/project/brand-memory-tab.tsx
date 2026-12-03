"use client";

import { useState } from "react";
import { Brain, Plus, Trash2 } from "lucide-react";
import { apiFetch, type BrandMemoryRecord } from "@/lib/api";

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
  },
  {
    id: "proof_points",
    label: "Proof Points",
    hint: "Verified metrics (MRR, GitHub stars, latency, customers)",
  },
  {
    id: "voice",
    label: "Brand Voice",
    hint: "Tone of voice and writing style rules",
  },
  {
    id: "winning_format",
    label: "Winning Format",
    hint: "Page formats AI engines cite most for your brand",
  },
  {
    id: "do_not_say",
    label: "Do Not Say (Guardrail)",
    hint: "Phrases or competitor claims strictly forbidden in drafts",
  },
] as const;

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

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!keyName.trim() || !content.trim()) return;
    setSaving(true);
    try {
      await apiFetch(`/v1/projects/${projectId}/memory`, {
        method: "PUT",
        body: JSON.stringify({
          category,
          key: keyName.trim(),
          content: content.trim(),
          source: "manual",
        }),
      });
      setKeyName("");
      setContent("");
      onNotify("Saved Brand Memory rule — automatically applied to future drafts & agents.");
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to save memory");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(memoryId: string) {
    try {
      await apiFetch(`/v1/projects/${projectId}/memory/${memoryId}`, {
        method: "DELETE",
      });
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to delete memory");
    }
  }

  return (
    <div className="mt-6 space-y-6">
      <form
        onSubmit={handleSave}
        className="rounded-xl border border-teal-border bg-teal-surface/75 p-5"
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-ivory">
          <Brain className="h-4 w-4 text-lime-bright" />
          Add Persistent Brand Memory Rule
        </div>
        <p className="mt-1 text-xs text-ivory-muted">
          Every comparison page, agent prompt, and CLI/MCP draft reads this
          workspace memory automatically — compounding retention over time.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <select
            value={category}
            onChange={(e) =>
              setCategory(e.target.value as BrandMemoryRecord["category"])
            }
            className="rounded-lg border border-teal-border bg-teal-deep px-3 py-2 text-xs text-ivory outline-none focus:border-lime-core"
          >
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            value={keyName}
            onChange={(e) => setKeyName(e.target.value)}
            placeholder="Key (e.g. github_stars, pricing_wedge)"
            className="rounded-lg border border-teal-border bg-teal-deep px-3 py-2 font-mono text-xs text-ivory placeholder:text-ivory-subtle outline-none focus:border-lime-core sm:col-span-2"
          />
        </div>

        <textarea
          rows={3}
          required
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="e.g. 100% open-source AGPLv3 self-hostable with 2-container Docker Compose, zero hidden API markups."
          className="mt-3 w-full rounded-lg border border-teal-border bg-teal-deep p-3 text-sm text-ivory placeholder:text-ivory-subtle outline-none focus:border-lime-core"
        />

        <button
          type="submit"
          disabled={saving}
          className="bg-lime-gradient mt-3 inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold text-teal-deep hover:brightness-110 disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          {saving ? "Saving..." : "Save Memory Rule"}
        </button>
      </form>

      <div className="rounded-xl border border-teal-border bg-teal-surface/75 p-5">
        <h2 className="text-sm font-semibold text-ivory">
          Stored Brand Memory ({memories.length})
        </h2>
        {memories.length === 0 ? (
          <p className="mt-3 text-xs text-ivory-muted">
            No brand memory rules yet. Add positioning, proof points, or
            do-not-say guardrails above.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-teal-border/70">
            {memories.map((m) => (
              <div
                key={m.id}
                className="flex items-start justify-between gap-4 py-3.5"
              >
                <div>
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
                      {m.category}
                    </span>
                    <span className="font-mono text-xs font-semibold text-ivory">
                      {m.key}
                    </span>
                    <span className="font-mono text-[10px] text-ivory-subtle">
                      via {m.source}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm text-ivory-muted">{m.content}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDelete(m.id)}
                  className="rounded-lg border border-teal-border p-1.5 text-ivory-subtle hover:border-red-500/40 hover:text-red-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
