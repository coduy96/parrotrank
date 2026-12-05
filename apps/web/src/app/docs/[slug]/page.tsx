import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ChevronRight,
  Clock,
  ExternalLink,
} from "lucide-react";
import { DOC_PAGES, getDocBySlug } from "@/lib/docs-content";
import { FREE_TOOLS } from "@/lib/free-tools";
import { COMPARISONS } from "@/lib/comparisons";
import { MarketingHeader } from "@/components/marketing-header";
import { SiteFooter } from "@/components/marketing/site-footer";
import { escapeJsonLd } from "@/lib/url-safety";

const APP_URL = (
  process.env.NEXT_PUBLIC_APP_URL ?? "https://parrotrank.com"
).replace(/\/+$/, "");

type MarkdownBlock =
  | { type: "h2"; text: string; id: string }
  | { type: "h3"; text: string; id: string }
  | { type: "p"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[] }
  | { type: "code"; lang: string; content: string };

function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function parseDocMarkdown(markdown: string): MarkdownBlock[] {
  const lines = markdown.split(/\r?\n/);
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i] ?? "";
    const trimmed = raw.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (trimmed.startsWith("# ")) {
      i += 1;
      continue;
    }

    if (trimmed.startsWith("```")) {
      const lang = trimmed.slice(3).trim() || "text";
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !(lines[i] ?? "").trim().startsWith("```")) {
        codeLines.push(lines[i] ?? "");
        i += 1;
      }
      i += 1;
      blocks.push({ type: "code", lang, content: codeLines.join("\n") });
      continue;
    }

    if (trimmed.startsWith("### ")) {
      const text = trimmed.slice(4).trim();
      blocks.push({ type: "h3", text, id: slugifyHeading(text) });
      i += 1;
      continue;
    }

    if (trimmed.startsWith("## ")) {
      const text = trimmed.slice(3).trim();
      blocks.push({ type: "h2", text, id: slugifyHeading(text) });
      i += 1;
      continue;
    }

    if (trimmed.startsWith("- ")) {
      const items: string[] = [];
      while (i < lines.length && (lines[i] ?? "").trim().startsWith("- ")) {
        items.push((lines[i] ?? "").trim().slice(2).trim());
        i += 1;
      }
      blocks.push({ type: "ul", items });
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test((lines[i] ?? "").trim())) {
        items.push((lines[i] ?? "").trim().replace(/^\d+\.\s+/, "").trim());
        i += 1;
      }
      blocks.push({ type: "ol", items });
      continue;
    }

    const paraLines: string[] = [];
    while (
      i < lines.length &&
      (lines[i] ?? "").trim() !== "" &&
      !(lines[i] ?? "").trim().startsWith("#") &&
      !(lines[i] ?? "").trim().startsWith("```") &&
      !(lines[i] ?? "").trim().startsWith("- ") &&
      !/^\d+\.\s+/.test((lines[i] ?? "").trim())
    ) {
      paraLines.push((lines[i] ?? "").trim());
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: "p", text: paraLines.join(" ") });
    }
  }

  return blocks;
}

function renderInline(text: string): React.ReactNode[] {
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  const parts = text.split(tokenRegex);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-ink">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded border border-white/[0.08] bg-recessed px-1.5 py-0.5 font-mono text-[12px] text-ink"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function generateStaticParams() {
  return DOC_PAGES.map((doc) => ({ slug: doc.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const doc = getDocBySlug(slug);
  if (!doc) return { title: "Documentation" };

  const canonicalPath = `/docs/${doc.slug}`;
  return {
    title: `${doc.title} — Docs`,
    description: doc.summary,
    keywords: doc.keywords,
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      type: "article",
      locale: "en_US",
      siteName: "ParrotRank",
      url: `${APP_URL}${canonicalPath}`,
      title: `${doc.title} | ParrotRank Docs`,
      description: doc.summary,
      modifiedTime: `${doc.updatedAt}T00:00:00.000Z`,
      section: doc.category,
      images: [
        {
          url: "/opengraph-image",
          width: 1200,
          height: 630,
          alt: `${doc.title} — ParrotRank Documentation`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      creator: "@parrotrank",
      title: `${doc.title} | ParrotRank Docs`,
      description: doc.summary,
      images: ["/twitter-image"],
    },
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

  const currentIdx = DOC_PAGES.findIndex((d) => d.slug === doc.slug);
  const prevDoc = currentIdx > 0 ? DOC_PAGES[currentIdx - 1] : null;
  const nextDoc =
    currentIdx >= 0 && currentIdx < DOC_PAGES.length - 1
      ? DOC_PAGES[currentIdx + 1]
      : null;

  const blocks = parseDocMarkdown(doc.markdown);
  const canonicalUrl = `${APP_URL}/docs/${doc.slug}`;

  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "TechArticle",
        "@id": `${canonicalUrl}#article`,
        headline: doc.title,
        description: doc.summary,
        articleSection: doc.category,
        keywords: doc.keywords.join(", "),
        datePublished: "2026-03-01T00:00:00.000Z",
        dateModified: `${doc.updatedAt}T00:00:00.000Z`,
        inLanguage: "en-US",
        url: canonicalUrl,
        mainEntityOfPage: {
          "@type": "WebPage",
          "@id": canonicalUrl,
        },
        author: { "@id": `${APP_URL}/#organization` },
        publisher: { "@id": `${APP_URL}/#organization` },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Home",
            item: `${APP_URL}/`,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Documentation",
            item: `${APP_URL}/docs`,
          },
          {
            "@type": "ListItem",
            position: 3,
            name: doc.title,
            item: canonicalUrl,
          },
        ],
      },
    ],
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <MarketingHeader />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: escapeJsonLd(structuredData) }}
      />

      <div className="mx-auto grid w-full max-w-6xl flex-1 gap-8 px-4 py-10 sm:px-6 md:grid-cols-[240px_1fr] lg:px-8">
        <aside className="space-y-4">
          <Link
            href="/docs"
            className="flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-wider text-ink-subtle hover:text-ink"
          >
            <BookOpen className="h-3.5 w-3.5" />
            Documentation
          </Link>
          <nav aria-label="Documentation pages" className="space-y-1">
            {DOC_PAGES.map((item) => (
              <Link
                key={item.slug}
                href={`/docs/${item.slug}`}
                aria-current={item.slug === doc.slug ? "page" : undefined}
                className={`block rounded-lg px-3 py-2 text-xs font-medium transition ${
                  item.slug === doc.slug
                    ? "border border-primary/35 bg-primary/[0.08] text-ink"
                    : "text-ink-muted hover:bg-white/[0.04] hover:text-ink"
                }`}
              >
                {item.title}
              </Link>
            ))}
          </nav>

          <div className="rounded-xl border border-white/[0.08] bg-recessed p-3.5 text-xs">
            <div className="font-medium text-ink">AI-Readable Docs</div>
            <p className="mt-1 text-ink-muted">
              Feed directly to Claude Code, Cursor, or ChatGPT:
            </p>
            <div className="mt-2 space-y-1 font-mono text-[11px]">
              <a
                href="/docs/llms.txt"
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 text-ink hover:underline"
              >
                /docs/llms.txt <ExternalLink className="h-3 w-3 text-ink-subtle" />
              </a>
              <a
                href="/docs/llms-full.txt"
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 text-ink hover:underline"
              >
                /docs/llms-full.txt <ExternalLink className="h-3 w-3 text-ink-subtle" />
              </a>
            </div>
          </div>
        </aside>

        <main id="main-content" className="min-w-0 space-y-8">
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-xs text-ink-muted"
          >
            <Link href="/" className="hover:text-ink">
              Home
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-ink-subtle" />
            <Link href="/docs" className="hover:text-ink">
              Docs
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-ink-subtle" />
            <span className="font-medium text-ink">{doc.title}</span>
          </nav>

          <article className="rounded-2xl border border-white/[0.08] bg-surface/65 p-6 sm:p-8">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-mono text-ink-muted">{doc.category}</span>
              <span className="text-ink-subtle">·</span>
              <span className="inline-flex items-center gap-1 text-ink-subtle">
                <Clock className="h-3.5 w-3.5" />
                {doc.readingTimeMinutes} min read
              </span>
              <span className="text-ink-subtle">·</span>
              <time dateTime={doc.updatedAt} className="text-ink-subtle">
                Updated {doc.updatedAt}
              </time>
            </div>

            <h1 className="heading-display mt-3 text-3xl font-semibold text-ink sm:text-4xl">
              {doc.title}
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-ink-muted">
              {doc.summary}
            </p>

            {/* Answer-first AEO summary */}
            <section
              aria-label="Quick answer"
              className="mt-6 rounded-xl border border-white/[0.08] bg-recessed p-4"
            >
              <div className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-subtle">
                Quick Summary
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-ink">
                {doc.quickAnswer}
              </p>
            </section>

            {/* Semantic Markdown Content */}
            <div className="mt-8 space-y-5">
              {blocks.map((block, index) => {
                if (block.type === "h2") {
                  return (
                    <h2
                      key={index}
                      id={block.id}
                      className="pt-4 text-xl font-semibold tracking-tight text-ink"
                    >
                      {block.text}
                    </h2>
                  );
                }
                if (block.type === "h3") {
                  return (
                    <h3
                      key={index}
                      id={block.id}
                      className="pt-2 text-base font-medium text-ink"
                    >
                      {block.text}
                    </h3>
                  );
                }
                if (block.type === "p") {
                  return (
                    <p
                      key={index}
                      className="text-sm leading-relaxed text-ink-muted"
                    >
                      {renderInline(block.text)}
                    </p>
                  );
                }
                if (block.type === "ul") {
                  return (
                    <ul
                      key={index}
                      className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-ink-muted marker:text-ink-subtle"
                    >
                      {block.items.map((item, idx) => (
                        <li key={idx}>{renderInline(item)}</li>
                      ))}
                    </ul>
                  );
                }
                if (block.type === "ol") {
                  return (
                    <ol
                      key={index}
                      className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-ink-muted marker:font-mono marker:text-ink"
                    >
                      {block.items.map((item, idx) => (
                        <li key={idx}>{renderInline(item)}</li>
                      ))}
                    </ol>
                  );
                }
                return (
                  <div
                    key={index}
                    className="overflow-hidden rounded-xl border border-white/[0.08] bg-recessed"
                  >
                    <div className="border-b border-white/[0.07] bg-surface/60 px-4 py-1.5 font-mono text-[11px] uppercase tracking-wider text-ink-subtle">
                      {block.lang}
                    </div>
                    <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-ink">
                      <code>{block.content}</code>
                    </pre>
                  </div>
                );
              })}
            </div>
          </article>

          {/* Prev / Next Doc Navigation */}
          <nav
            aria-label="Adjacent documentation"
            className="grid gap-4 sm:grid-cols-2"
          >
            {prevDoc ? (
              <Link
                href={`/docs/${prevDoc.slug}`}
                className="rounded-xl border border-white/[0.08] bg-surface/60 p-4 transition hover:border-white/20"
              >
                <div className="inline-flex items-center gap-1 text-[11px] text-ink-subtle">
                  <ArrowLeft className="h-3 w-3" /> Previous
                </div>
                <div className="mt-1 text-sm font-medium text-ink">
                  {prevDoc.title}
                </div>
              </Link>
            ) : (
              <div />
            )}
            {nextDoc ? (
              <Link
                href={`/docs/${nextDoc.slug}`}
                className="rounded-xl border border-white/[0.08] bg-surface/60 p-4 text-right transition hover:border-white/20"
              >
                <div className="inline-flex items-center gap-1 text-[11px] text-ink-subtle">
                  Next <ArrowRight className="h-3 w-3" />
                </div>
                <div className="mt-1 text-sm font-medium text-ink">
                  {nextDoc.title}
                </div>
              </Link>
            ) : null}
          </nav>

          {/* Internal Links Footer Card */}
          <section className="rounded-2xl border border-white/[0.08] bg-surface/50 p-6">
            <h2 className="text-base font-semibold text-ink">
              Related AEO Resources
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <h3 className="font-mono text-xs font-medium uppercase tracking-wider text-ink-subtle">
                  Free AEO Tools
                </h3>
                <ul className="mt-2 space-y-1.5 text-xs text-ink-muted">
                  {FREE_TOOLS.slice(0, 3).map((tool) => (
                    <li key={tool.slug}>
                      <Link
                        href={`/tools/${tool.slug}`}
                        className="hover:text-ink hover:underline"
                      >
                        {tool.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="font-mono text-xs font-medium uppercase tracking-wider text-ink-subtle">
                  Platform Comparisons &amp; Plans
                </h3>
                <ul className="mt-2 space-y-1.5 text-xs text-ink-muted">
                  {COMPARISONS.slice(0, 2).map((cmp) => (
                    <li key={cmp.slug}>
                      <Link
                        href={`/vs/${cmp.slug}`}
                        className="hover:text-ink hover:underline"
                      >
                        ParrotRank vs. {cmp.competitor}
                      </Link>
                    </li>
                  ))}
                  <li>
                    <Link
                      href="/pricing"
                      className="hover:text-ink hover:underline"
                    >
                      ParrotRank Cloud Pricing &amp; Self-Host Comparison
                    </Link>
                  </li>
                </ul>
              </div>
            </div>
          </section>
        </main>
      </div>

      <SiteFooter />
    </div>
  );
}
