import { SummaryPage } from "../components/summary-page.js";
import { extractSearchItems } from "../lib/summary.js";

export function Home() {
  return (
    <SummaryPage
      subtitle="Summarize the search results."
      endpoint="/api/run"
      detailsLabel="Search Results"
      extractItems={extractSearchItems}
    />
  );
}
