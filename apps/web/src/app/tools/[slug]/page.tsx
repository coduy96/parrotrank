import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { FREE_TOOLS, getFreeTool } from "@/lib/free-tools";
import { MarketingHeader } from "@/components/marketing-header";
import { FreeToolWorkbench } from "@/components/tools/free-tool-workbench";

export function generateStaticParams() {
  return FREE_TOOLS.map((t) => ({ slug: t.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const tool = getFreeTool(slug);
  if (!tool) return { title: "Free AEO Tools — ParrotRank" };
  return {
    title: `${tool.name} (Free Tool) — ParrotRank`,
    description: tool.description,
  };
}

export default async function FreeToolPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const tool = getFreeTool(slug);
  if (!tool) notFound();

  return (
    <div className="min-h-screen bg-teal-canvas bg-teal-radial text-ivory">
      <MarketingHeader />
      <main className="mx-auto max-w-4xl px-6 py-12">
        <Link
          href="/tools"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-ivory-muted hover:text-ivory"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All Free AEO Tools
        </Link>

        <div className="mt-4">
          <span className="rounded-full border border-lime-core/35 bg-lime-core/10 px-2.5 py-0.5 font-mono text-[11px] text-lime-bright">
            {tool.badge}
          </span>
          <h1 className="mt-3 text-3xl font-bold tracking-[-0.03em] text-ivory">
            {tool.name}
          </h1>
          <p className="mt-2 text-sm text-ivory-muted">{tool.tagline}</p>
        </div>

        <div className="mt-8">
          <FreeToolWorkbench tool={tool} />
        </div>
      </main>
    </div>
  );
}
