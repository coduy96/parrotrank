import { ChevronDown } from "lucide-react";

export interface FaqItem {
  question: string;
  answer: string;
}

interface FaqAccordionProps {
  items: readonly FaqItem[];
  defaultOpenIndex?: number;
}

/**
 * SSR-native, zero-JS accessible FAQ accordion using <details>/<summary>.
 * Every answer remains directly readable in static HTML for SEO & AI search crawlers
 * while offering crisp expand/collapse interactivity for users.
 */
export function FaqAccordion({
  items,
  defaultOpenIndex = 0,
}: FaqAccordionProps) {
  return (
    <div className="divide-y divide-white/[0.07] overflow-hidden rounded-2xl border border-white/[0.08] bg-surface/70">
      {items.map((item, idx) => (
        <details
          key={item.question}
          open={idx === defaultOpenIndex}
          className="group transition-colors open:bg-surface"
        >
          <summary className="flex cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left text-sm font-medium text-ink transition hover:text-white sm:px-6 sm:py-5 sm:text-[15px]">
            <span>{item.question}</span>
            <span
              aria-hidden="true"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-white/[0.08] bg-canvas text-ink-muted transition-transform duration-200 group-open:rotate-180 group-open:border-white/20 group-open:text-ink"
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </span>
          </summary>
          <div className="px-5 pb-5 pr-12 text-sm leading-relaxed text-ink-muted sm:px-6 sm:pb-6">
            {item.answer}
          </div>
        </details>
      ))}
    </div>
  );
}
