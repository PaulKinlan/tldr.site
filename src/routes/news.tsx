import { SummaryPage } from "../components/summary-page.js";
import { extractNewsItems } from "../lib/summary.js";

export function News() {
  return (
    <SummaryPage
      subtitle="Summarize the news results."
      endpoint="/api/news"
      detailsLabel="News Results"
      extractItems={extractNewsItems}
    />
  );
}
