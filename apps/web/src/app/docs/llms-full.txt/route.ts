import { DOC_PAGES } from "@/lib/docs-content";

export function GET() {
  const body = DOC_PAGES.map(
    (doc) => `<!-- ${doc.slug} -->\n${doc.markdown}\n`
  ).join("\n---\n\n");

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
