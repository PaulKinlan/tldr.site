import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  runGraph,
  type GraphDescriptor,
  type InputValues,
  type Kit,
  type NodeHandler,
  type NodeHandlers,
  type OutputValues,
  type Probe,
} from "@google-labs/breadboard";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import jsonata from "jsonata";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function decodeXmlEntities(text: string): string {
  return text
    .replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)));
}

function extractTagText(block: string, tagName: string): string {
  const regex = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)</${tagName}>`, "i");
  const match = block.match(regex);
  return match ? decodeXmlEntities(match[1].trim()) : "";
}

/**
 * Parses an RSS XML string into the nested structure expected by the Breadboard news graph.
 */
export function parseRssXmlToJson(xml: string): {
  rss: { channel: Array<{ item: Array<{ title: Array<{ $t: string }>; link: Array<{ $t: string }> }> }> };
} {
  const items: Array<{ title: Array<{ $t: string }>; link: Array<{ $t: string }> }> = [];
  const itemMatches = xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi);
  for (const match of itemMatches) {
    const content = match[1];
    const title = extractTagText(content, "title");
    const link = extractTagText(content, "link");
    if (title || link) {
      items.push({
        title: [{ $t: title }],
        link: [{ $t: link }],
      });
    }
  }
  return { rss: { channel: [{ item: items }] } };
}

function fillTemplate(template: string, params: Record<string, unknown>, encode: boolean): string {
  return template.replace(/\{\{\s*([^}\s]+)\s*\}\}/g, (_, key: string) => {
    const raw = params[key];
    if (raw == null) return "";
    const str = String(raw);
    return encode ? encodeURIComponent(str) : str;
  });
}

export interface StarterKitOptions {
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  generateEndpoint?: string;
}

/**
 * Creates a Breadboard runtime Kit providing the starter nodes required by `graphs/*.json`.
 */
export function createStarterKit(options: StarterKitOptions = {}): Kit {
  const env = options.env ?? process.env;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const generateEndpoint =
    options.generateEndpoint ??
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent";

  const handlers: Record<string, NodeHandler> = {
    secrets: async (inputs: InputValues) => {
      const keys = Array.isArray(inputs.keys) ? inputs.keys : [];
      const result: OutputValues = {};
      for (const key of keys) {
        if (typeof key !== "string") continue;
        const value = env[key];
        if (!value) {
          throw new Error(`Missing required environment variable: ${key}`);
        }
        result[key] = value;
      }
      return result;
    },
    urlTemplate: async (inputs: InputValues) => {
      const template = typeof inputs.template === "string" ? inputs.template : "";
      return { url: fillTemplate(template, inputs, true) };
    },
    fetch: async (inputs: InputValues) => {
      const url = typeof inputs.url === "string" ? inputs.url : "";
      let parsed: URL;
      try {
        parsed = new URL(url);
      } catch {
        throw new Error(`Invalid fetch URL: ${url}`);
      }
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        throw new Error(`Unsupported fetch protocol: ${parsed.protocol}`);
      }
      const response = await fetchImpl(parsed.toString());
      if (!response.ok) {
        throw new Error(`Upstream fetch failed (${response.status} ${response.statusText})`);
      }
      return {
        response: inputs.raw ? await response.text() : await response.json(),
      };
    },
    xmlToJson: async (inputs: InputValues) => {
      const xml = typeof inputs.xml === "string" ? inputs.xml : "";
      return { json: parseRssXmlToJson(xml) };
    },
    jsonata: async (inputs: InputValues) => {
      const expression = typeof inputs.expression === "string" ? inputs.expression : "";
      const evaluated = await jsonata(expression).evaluate(inputs.json);
      return { result: evaluated == null ? "" : evaluated };
    },
    promptTemplate: async (inputs: InputValues) => {
      const template = typeof inputs.template === "string" ? inputs.template : "";
      return { prompt: fillTemplate(template, inputs, false) };
    },
    generateText: async (inputs: InputValues) => {
      const apiKey = typeof inputs.PALM_KEY === "string" ? inputs.PALM_KEY : "";
      const promptText = typeof inputs.text === "string" ? inputs.text : "";
      if (!apiKey) {
        throw new Error("Missing PALM_KEY for generateText");
      }
      const url = `${generateEndpoint}?key=${encodeURIComponent(apiKey)}`;
      const response = await fetchImpl(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: promptText }] }],
        }),
      });
      if (!response.ok) {
        throw new Error(`LLM request failed (${response.status} ${response.statusText})`);
      }
      const payload = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const completion =
        payload.candidates?.[0]?.content?.parts
          ?.map((part) => part.text ?? "")
          .join("") ?? "";
      return { completion };
    },
  };

  return {
    url: "npm:@google-labs/llm-starter",
    handlers: handlers as unknown as NodeHandlers,
  };
}

/**
 * Loads a Breadboard graph JSON file from `graphs/` and runs it for a given query string.
 */
export async function runBoardGraph(
  graphFileName: string,
  query: string,
  options: StarterKitOptions & { graphsDir?: string; probe?: Probe } = {}
): Promise<OutputValues[]> {
  const candidates = options.graphsDir
    ? [path.join(options.graphsDir, graphFileName)]
    : [
        path.join(process.cwd(), "graphs", graphFileName),
        path.resolve(__dirname, "..", "graphs", graphFileName),
      ];

  let rawGraph: string | null = null;
  for (const candidate of candidates) {
    try {
      rawGraph = await fs.readFile(candidate, "utf8");
      break;
    } catch {
      // Try next path candidate
    }
  }
  if (!rawGraph) {
    throw new Error(`Unable to load graph file: ${graphFileName}`);
  }

  const descriptor = JSON.parse(rawGraph) as GraphDescriptor;
  const kit = createStarterKit(options);
  const probe: Probe =
    options.probe ?? Object.assign(new EventTarget(), { async report() {} });

  const outputs: OutputValues[] = [];
  for await (const result of runGraph(descriptor, { probe, kits: [kit] })) {
    if (result.type === "input") {
      result.inputs = { text: query };
    } else if (result.type === "output") {
      outputs.push(result.outputs);
    }
  }
  return outputs;
}

/**
 * Shared Vercel API route handler for running a named graph with query parameter `q`.
 */
export async function handleGraphRequest(
  req: VercelRequest,
  res: VercelResponse,
  graphFileName: string,
  options?: StarterKitOptions & { graphsDir?: string }
) {
  if (req.method && req.method !== "GET" && req.method !== "HEAD") {
    return res.status(405).json({ error: "Method Not Allowed" });
  }

  const rawQuery = req.query?.q;
  const query = Array.isArray(rawQuery) ? rawQuery[0] : rawQuery;
  if (typeof query !== "string" || !query.trim()) {
    return res.status(400).json({ error: "Query parameter 'q' is required." });
  }

  try {
    const outputs = await runBoardGraph(graphFileName, query.trim(), options);
    return res.status(200).json({ outputs });
  } catch (error) {
    const causeErr = (error as { cause?: { error?: unknown } } | null)?.cause?.error;
    const message =
      causeErr instanceof Error
        ? causeErr.message
        : typeof causeErr === "string"
          ? causeErr
          : error instanceof Error
            ? error.message
            : "Failed to run summary graph.";
    return res.status(500).json({ error: message });
  }
}
