export interface SummaryItem {
  title: string;
  link: string | null;
  snippet?: string;
}

export interface BoardOutput {
  text?: unknown;
  json?: unknown;
}

/**
 * Validates that a URL string uses http: or https: and returns its normalized string.
 */
export function sanitizeHttpUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Extracts normalized search result items from Breadboard `/api/run` outputs.
 */
export function extractSearchItems(outputs: BoardOutput[]): SummaryItem[] {
  for (const output of outputs) {
    const json = output?.json as { items?: unknown } | undefined;
    if (Array.isArray(json?.items)) {
      return json.items
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
        .map((item) => ({
          title: typeof item.title === "string" && item.title.trim() ? item.title : "Untitled",
          link: sanitizeHttpUrl(item.link),
          snippet: typeof item.snippet === "string" ? item.snippet : undefined,
        }));
    }
  }
  return [];
}

/**
 * Extracts normalized RSS items from Breadboard `/api/news` outputs.
 */
export function extractNewsItems(outputs: BoardOutput[]): SummaryItem[] {
  const readRssItems = (candidate: unknown): unknown[] | null => {
    if (!candidate || typeof candidate !== "object") return null;
    const obj = candidate as { rss?: { channel?: Array<{ item?: unknown }> } };
    const items = obj.rss?.channel?.[0]?.item;
    return Array.isArray(items) ? items : null;
  };

  for (const output of outputs) {
    const json = output?.json;
    let rawItems: unknown[] | null = null;

    if (Array.isArray(json)) {
      for (const entry of json) {
        rawItems = readRssItems(entry);
        if (rawItems) break;
      }
    } else {
      rawItems = readRssItems(json);
    }

    if (rawItems) {
      return rawItems
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
        .map((item) => {
          const titleField = Array.isArray(item.title)
            ? (item.title[0] as { $t?: unknown } | undefined)?.$t
            : item.title;
          const linkField = Array.isArray(item.link)
            ? (item.link[0] as { $t?: unknown } | undefined)?.$t
            : item.link;

          return {
            title: typeof titleField === "string" && titleField.trim() ? titleField : "Untitled",
            link: sanitizeHttpUrl(linkField),
          };
        });
    }
  }
  return [];
}

/**
 * Extracts the summary text from Breadboard outputs.
 */
export function extractSummaryText(outputs: BoardOutput[]): string {
  for (const output of outputs) {
    if (typeof output?.text === "string" && output.text.trim()) {
      return output.text;
    }
  }
  return "";
}
