import { DOC_PAGES } from "@/lib/docs-content";

export function GET() {
  const base = (
    process.env.NEXT_PUBLIC_APP_URL ?? "https://parrotrank.com"
  ).replace(/\/+$/, "");

  const header = [
    `# ParrotRank Documentation — Complete Markdown Context (${base}/docs)`,
    "",
    "> Open-source (AGPLv3), agent-first AI Search Visibility (AEO/GEO) & SEO Growth Engine.",
    `> Index: ${base}/docs/llms.txt | Site Context: ${base}/llms.txt`,
  ].join("\n");

  const body = DOC_PAGES.map(
    (doc) =>
      `<!-- ${doc.slug} | ${base}/docs/${doc.slug} | updated ${doc.updatedAt} -->\n${doc.markdown}\n`
  ).join("\n---\n\n");

  return new Response(`${header}\n\n---\n\n${body}`, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "all",
      "Cache-Control":
        "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
