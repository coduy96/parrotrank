import type { MetadataRoute } from "next";
import { AGENT_INTEGRATIONS } from "@/lib/agents-content";
import { DOC_PAGES } from "@/lib/docs-content";
import { FREE_TOOLS } from "@/lib/free-tools";
import { COMPARISONS } from "@/lib/comparisons";

const SITE_UPDATED_AT = new Date("2026-04-15T00:00:00.000Z");

export default function sitemap(): MetadataRoute.Sitemap {
  const base = (
    process.env.NEXT_PUBLIC_APP_URL ?? "https://parrotrank.com"
  ).replace(/\/+$/, "");

  return [
    {
      url: `${base}/`,
      lastModified: SITE_UPDATED_AT,
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${base}/pricing`,
      lastModified: SITE_UPDATED_AT,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${base}/privacy`,
      lastModified: SITE_UPDATED_AT,
      changeFrequency: "monthly",
      priority: 0.4,
    },
    {
      url: `${base}/terms`,
      lastModified: SITE_UPDATED_AT,
      changeFrequency: "monthly",
      priority: 0.4,
    },
    {
      url: `${base}/tools`,
      lastModified: SITE_UPDATED_AT,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    ...FREE_TOOLS.map((tool) => ({
      url: `${base}/tools/${tool.slug}`,
      lastModified: SITE_UPDATED_AT,
      changeFrequency: "weekly" as const,
      priority: 0.85,
    })),
    {
      url: `${base}/docs`,
      lastModified: SITE_UPDATED_AT,
      changeFrequency: "weekly",
      priority: 0.85,
    },
    ...DOC_PAGES.map((doc) => ({
      url: `${base}/docs/${doc.slug}`,
      lastModified: new Date(`${doc.updatedAt}T00:00:00.000Z`),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    {
      url: `${base}/agents`,
      lastModified: new Date("2026-12-05T00:00:00.000Z"),
      changeFrequency: "weekly",
      priority: 0.9,
    },
    ...AGENT_INTEGRATIONS.map((agent) => ({
      url: `${base}/agents/${agent.slug}`,
      lastModified: new Date(`${agent.updatedAt}T00:00:00.000Z`),
      changeFrequency: "weekly" as const,
      priority: 0.85,
    })),
    ...COMPARISONS.map((cmp) => ({
      url: `${base}/vs/${cmp.slug}`,
      lastModified: new Date(`${cmp.updatedAt}T00:00:00.000Z`),
      changeFrequency: "weekly" as const,
      priority: 0.85,
    })),
    {
      url: `${base}/llms.txt`,
      lastModified: SITE_UPDATED_AT,
      changeFrequency: "weekly",
      priority: 0.7,
    },
    {
      url: `${base}/llms-full.txt`,
      lastModified: SITE_UPDATED_AT,
      changeFrequency: "weekly",
      priority: 0.65,
    },
    {
      url: `${base}/docs/llms.txt`,
      lastModified: SITE_UPDATED_AT,
      changeFrequency: "weekly",
      priority: 0.65,
    },
    {
      url: `${base}/docs/llms-full.txt`,
      lastModified: SITE_UPDATED_AT,
      changeFrequency: "weekly",
      priority: 0.6,
    },
  ];
}
