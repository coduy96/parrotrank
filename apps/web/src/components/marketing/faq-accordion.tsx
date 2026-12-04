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
    <div className="divide-y divide-teal-border/80 overflow-hidden rounded-2xl border border-teal-border bg-teal-surface/65">
      {items.map((item, idx) => (
        <details
          key={item.question}
          open={idx === defaultOpenIndex}
          className="group transition-colors open:bg-teal-surface/90"
        >
          <summary className="flex cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-ivory transition hover:text-lime-bright sm:px-6 sm:py-5 sm:text-base">
            <span>{item.question}</span>
            <span
              aria-hidden="true"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-teal-border bg-teal-deep text-ivory-muted transition-transform duration-200 group-open:rotate-180 group-open:border-lime-core/40 group-open:text-lime-bright"
            >
              <ChevronDown className="h-4 w-4" />
            </span>
          </summary>
          <div className="px-5 pb-5 pr-12 text-sm leading-relaxed text-ivory-muted sm:px-6 sm:pb-6">
            {item.answer}
          </div>
        </details>
      ))}
    </div>
  );
}
