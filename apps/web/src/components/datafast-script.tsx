"use client";

import Script from "next/script";

declare global {
  interface Window {
    datafast?: (goal: string, metadata?: Record<string, string>) => void;
  }
}

export function trackDataFastGoal(
  goal: string,
  metadata?: Record<string, string>
) {
  if (typeof window !== "undefined" && typeof window.datafast === "function") {
    try {
      window.datafast(goal, metadata);
    } catch {
      // Ignore analytics errors
    }
  }
}

export function DataFastScript() {
  const websiteId = process.env.NEXT_PUBLIC_DATAFAST_WEBSITE_ID?.trim();
  if (!websiteId) return null;

  return (
    <Script
      id="datafast-analytics"
      data-website-id={websiteId}
      data-domain={process.env.NEXT_PUBLIC_APP_DOMAIN ?? "parrotrank.com"}
      src="https://datafa.st/js/script.js"
      strategy="lazyOnload"
    />
  );
}
