import Link from "next/link";
import { notFound } from "next/navigation";
import { BookOpen, ExternalLink } from "lucide-react";
import { DOC_PAGES, getDocBySlug } from "@/lib/docs-content";
import { MarketingHeader } from "@/components/marketing-header";

export function generateStaticParams() {
  return DOC_PAGES.map((doc) => ({ slug: doc.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const doc = getDocBySlug(slug);
  if (!doc) return { title: "Docs — ParrotRank" };
  return {
    title: `${doc.title} — ParrotRank Docs`,
    description: doc.summary,
  };
}

export default async function DocDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const doc = getDocBySlug(slug);
  if (!doc) notFound();

  return (
    <div className="min-h-screen bg-teal-canvas text-ivory">
      <MarketingHeader />

      <div className="mx-auto grid max-w-6xl gap-8 px-6 py-10 md:grid-cols-[240px_1fr]">
        <aside className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-lime-bright">
            <BookOpen className="h-3.5 w-3.5" />
            Documentation
          </div>
          <nav className="space-y-1">
            {DOC_PAGES.map((item) => (
              <Link
                key={item.slug}
                href={`/docs/${item.slug}`}
                className={`block rounded-lg px-3 py-2 text-xs font-medium transition ${
                  item.slug === doc.slug
                    ? "bg-teal-surface font-semibold text-lime-bright ring-1 ring-teal-border"
                    : "text-ivory-muted hover:bg-teal-surface/50 hover:text-ivory"
                }`}
              >
                {item.title}
              </Link>
            ))}
          </nav>

          <div className="rounded-xl border border-teal-border bg-teal-surface/70 p-3.5 text-xs">
            <div className="font-semibold text-ivory">AI-Readable Docs</div>
            <p className="mt-1 text-ivory-muted">
              Feed directly to Claude Code, Cursor, or ChatGPT:
            </p>
            <div className="mt-2 space-y-1 font-mono text-[11px]">
              <a
                href="/docs/llms.txt"
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 text-lime-bright hover:underline"
              >
                /docs/llms.txt <ExternalLink className="h-3 w-3" />
              </a>
              <a
                href="/docs/llms-full.txt"
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 text-lime-bright hover:underline"
              >
                /docs/llms-full.txt <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        </aside>

        <article className="rounded-2xl border border-teal-border bg-teal-surface/65 p-8">
          <div className="font-mono text-xs text-lime-bright">
            {doc.category}
          </div>
          <h1 className="mt-2 text-3xl font-bold tracking-[-0.03em] text-ivory">
            {doc.title}
          </h1>
          <p className="mt-2 text-sm text-ivory-muted">{doc.summary}</p>
          <pre className="mt-8 whitespace-pre-wrap rounded-xl border border-teal-border bg-teal-deep p-6 font-mono text-xs leading-relaxed text-ivory">
            {doc.markdown}
          </pre>
        </article>
      </div>
    </div>
  );
}
