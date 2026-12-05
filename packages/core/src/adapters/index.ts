import type { AiEngine, VisibilityProbeAdapter } from "../providers.js";
import { openAiVisibilityAdapter } from "./openai.js";
import { perplexityVisibilityAdapter } from "./perplexity.js";
import { anthropicVisibilityAdapter } from "./anthropic.js";
import {
  googleAioDataForSeoAdapter,
  googleFirecrawlSearchAdapter,
  googleSerperAdapter,
} from "./google-aio.js";

export * from "./analyzer.js";
export * from "./openai.js";
export * from "./perplexity.js";
export * from "./anthropic.js";
export * from "./google-aio.js";

/**
 * Returns ordered candidate adapters for a target AI engine (primary + fallback).
 */
export function getAdaptersForEngine(
  engine: AiEngine
): VisibilityProbeAdapter[] {
  switch (engine) {
    case "chatgpt":
      return [openAiVisibilityAdapter];
    case "perplexity":
      return [perplexityVisibilityAdapter];
    case "claude":
      return [anthropicVisibilityAdapter];
    case "google_aio":
      return [
        googleAioDataForSeoAdapter,
        googleSerperAdapter,
        googleFirecrawlSearchAdapter,
      ];
  }
}
