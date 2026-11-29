import { batch, useSignal } from "@preact/signals";
import { useId, useRef } from "preact/hooks";
import type { BoardOutput, SummaryItem } from "../lib/summary.js";
import { extractSummaryText } from "../lib/summary.js";

export interface SummaryPageProps {
  subtitle: string;
  endpoint: string;
  detailsLabel: string;
  extractItems: (outputs: BoardOutput[]) => SummaryItem[];
}

export function SummaryPage({
  subtitle,
  endpoint,
  detailsLabel,
  extractItems,
}: SummaryPageProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const summary = useSignal("");
  const items = useSignal<SummaryItem[]>([]);
  const loading = useSignal(false);
  const errorMessage = useSignal("");
  const hasResult = useSignal(false);

  const onSubmit = async (event: Event) => {
    event.preventDefault();
    const queryValue = inputRef.current?.value.trim() ?? "";
    if (!queryValue) {
      batch(() => {
        errorMessage.value = "Please enter a topic to summarize.";
        summary.value = "";
        items.value = [];
        hasResult.value = true;
      });
      return;
    }

    batch(() => {
      loading.value = true;
      errorMessage.value = "";
      summary.value = "";
      items.value = [];
      hasResult.value = true;
    });

    try {
      const response = await fetch(`${endpoint}?q=${encodeURIComponent(queryValue)}`);
      const data = (await response.json().catch(() => null)) as {
        outputs?: BoardOutput[];
        error?: string;
      } | null;

      if (!response.ok) {
        throw new Error(data?.error || `Request failed with status ${response.status}`);
      }

      const outputs = Array.isArray(data?.outputs) ? data.outputs : [];
      const extractedItems = extractItems(outputs);
      const extractedSummary = extractSummaryText(outputs);

      if (outputs.length === 0 || (!extractedSummary && extractedItems.length === 0)) {
        batch(() => {
          summary.value = "No data found";
          items.value = [];
        });
      } else {
        batch(() => {
          items.value = extractedItems;
          summary.value = extractedSummary || "Summary unavailable for this query.";
        });
      }
    } catch (error) {
      batch(() => {
        errorMessage.value = error instanceof Error ? error.message : String(error);
        summary.value = "";
        items.value = [];
      });
    } finally {
      loading.value = false;
    }
  };

  return (
    <>
      <section class="query">
        <h1>TL;DR</h1>
        <p>{subtitle}</p>
        <form class="search-form" onSubmit={onSubmit}>
          <label for={inputId}>Topic</label>
          <div class="search-row">
            <input
              id={inputId}
              type="search"
              name="q"
              ref={inputRef}
              placeholder="Enter a topic"
              required
            />
            <button type="submit" disabled={loading.value}>
              {loading.value ? "Loading..." : "Go"}
            </button>
          </div>
        </form>
      </section>

      <section class="result" aria-live="polite" aria-busy={loading.value}>
        {hasResult.value ? (
          <div class={`result-card${errorMessage.value ? " error" : ""}`}>
            {loading.value ? (
              <p>Summarizing results...</p>
            ) : errorMessage.value ? (
              <p role="alert">{errorMessage.value}</p>
            ) : (
              <>
                <p>{summary.value}</p>
                {items.value.length > 0 ? (
                  <details>
                    <summary>{detailsLabel}</summary>
                    <ul>
                      {items.value.map((item, idx) => (
                        <li key={item.link ?? `${item.title}-${idx}`}>
                          {item.link ? (
                            <a href={item.link} rel="noopener noreferrer">
                              {item.title}
                            </a>
                          ) : (
                            <span>{item.title}</span>
                          )}
                          {item.snippet ? <> &mdash; <span>{item.snippet}</span></> : null}
                        </li>
                      ))}
                    </ul>
                  </details>
                ) : null}
              </>
            )}
          </div>
        ) : null}
      </section>
    </>
  );
}
