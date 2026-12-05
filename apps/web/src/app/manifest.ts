import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ParrotRank — Open-Source Agentic AI Search & SEO Engine",
    short_name: "ParrotRank",
    description:
      "Track ChatGPT, Perplexity, Claude & Google AI Overview citations daily, uncover off-site citation gaps, serve dynamic /llms.txt, and ship verified AEO fixes via AI agents.",
    start_url: "/",
    display: "standalone",
    background_color: "#09090B",
    theme_color: "#09090B",
    categories: ["business", "developer tools", "marketing", "productivity"],
    icons: [
      {
        src: "/brand/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/brand/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/brand/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
