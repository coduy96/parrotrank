import type { MetadataRoute } from "next";

const PUBLIC_ALLOW = [
  "/",
  "/pricing",
  "/tools",
  "/docs",
  "/vs",
  "/llms.txt",
  "/llms-full.txt",
  "/docs/llms.txt",
  "/docs/llms-full.txt",
];

const PRIVATE_DISALLOW = ["/app", "/app/", "/auth", "/auth/", "/oauth", "/oauth/", "/api/"];

export default function robots(): MetadataRoute.Robots {
  const base = (
    process.env.NEXT_PUBLIC_APP_URL ?? "https://parrotrank.com"
  ).replace(/\/+$/, "");

  return {
    rules: [
      {
        userAgent: "*",
        allow: PUBLIC_ALLOW,
        disallow: PRIVATE_DISALLOW,
      },
      {
        userAgent: [
          "GPTBot",
          "OAI-SearchBot",
          "ChatGPT-User",
          "PerplexityBot",
          "Perplexity-User",
          "ClaudeBot",
          "Claude-Web",
          "Claude-SearchBot",
          "Google-Extended",
          "Applebot-Extended",
        ],
        allow: "/",
        disallow: PRIVATE_DISALLOW,
      },
    ],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
