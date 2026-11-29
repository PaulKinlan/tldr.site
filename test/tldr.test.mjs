import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import esbuild from "esbuild";
import {
  createStarterKit,
  handleGraphRequest,
  parseRssXmlToJson,
  runBoardGraph,
} from "../api/_board.ts";
import {
  extractNewsItems,
  extractSearchItems,
  extractSummaryText,
  sanitizeHttpUrl,
} from "../src/lib/summary.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

function createMockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

test("sanitizeHttpUrl allows only http and https URLs", () => {
  assert.equal(sanitizeHttpUrl("https://example.com/path?a=1"), "https://example.com/path?a=1");
  assert.equal(sanitizeHttpUrl("http://example.com"), "http://example.com/");
  assert.equal(sanitizeHttpUrl("javascript:alert(1)"), null);
  assert.equal(sanitizeHttpUrl("data:text/html,<script>alert(1)</script>"), null);
  assert.equal(sanitizeHttpUrl("not a url"), null);
  assert.equal(sanitizeHttpUrl(""), null);
});

test("extractSearchItems, extractNewsItems, and extractSummaryText safely handle missing/malformed payloads", () => {
  assert.deepEqual(extractSearchItems([]), []);
  assert.deepEqual(
    extractSearchItems([
      {
        json: {
          items: [
            { title: "Valid", link: "https://example.com", snippet: "Hello" },
            { title: "Unsafe", link: "javascript:alert(1)" },
          ],
        },
      },
      { text: "Summary text" },
    ]),
    [
      { title: "Valid", link: "https://example.com/", snippet: "Hello" },
      { title: "Unsafe", link: null, snippet: undefined },
    ]
  );

  assert.deepEqual(
    extractNewsItems([
      {
        json: [
          {},
          {
            rss: {
              channel: [
                {
                  item: [
                    { title: [{ $t: "Headline 1" }], link: [{ $t: "https://news.example/1" }] },
                  ],
                },
              ],
            },
          },
        ],
      },
    ]),
    [{ title: "Headline 1", link: "https://news.example/1" }]
  );

  assert.deepEqual(
    extractNewsItems([
      {
        json: {
          rss: {
            channel: [
              {
                item: [{ title: [{ $t: "Direct" }], link: [{ $t: "https://news.example/2" }] }],
              },
            ],
          },
        },
      },
    ]),
    [{ title: "Direct", link: "https://news.example/2" }]
  );

  assert.equal(extractSummaryText([{ json: {} }, { text: "Final TL;DR" }]), "Final TL;DR");
});

test("parseRssXmlToJson decodes CDATA and XML entities cleanly", () => {
  const rss = `<?xml version="1.0"?><rss><channel><item><title><![CDATA[AI & Web 2026]]></title><link>https://example.com/a?x=1&amp;y=2</link></item></channel></rss>`;
  const parsed = parseRssXmlToJson(rss);
  assert.deepEqual(parsed.rss.channel[0].item, [
    {
      title: [{ $t: "AI & Web 2026" }],
      link: [{ $t: "https://example.com/a?x=1&y=2" }],
    },
  ]);
});

test("runBoardGraph executes graphs/news-summary.json end-to-end with mocked fetch", async () => {
  const seenUrls = [];
  const mockFetch = async (url, init) => {
    seenUrls.push(String(url));
    if (String(url).startsWith("https://news.google.com/rss/search")) {
      return new Response(
        `<rss><channel>
          <item><title>Headline One</title><link>https://news.example/1</link></item>
          <item><title>Headline Two</title><link>https://news.example/2</link></item>
        </channel></rss>`,
        { status: 200, headers: { "Content-Type": "application/xml" } }
      );
    }
    if (String(url).startsWith("https://generativelanguage.googleapis.com/")) {
      const body = JSON.parse(String(init.body));
      assert.match(body.contents[0].parts[0].text, /Headline One/);
      assert.match(body.contents[0].parts[0].text, /web & dev/);
      return new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: "News TL;DR!" }] } }] }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  const outputs = await runBoardGraph("news-summary.json", "web & dev", {
    graphsDir: path.join(repoRoot, "graphs"),
    env: { PALM_KEY: "test-palm-key" },
    fetchImpl: mockFetch,
  });

  assert.equal(seenUrls[0], "https://news.google.com/rss/search?q=web%20%26%20dev&hl=en-US&gl=US&ceid=US:en");
  assert.equal(extractSummaryText(outputs), "News TL;DR!");
  assert.equal(extractNewsItems(outputs).length, 2);
});

test("runBoardGraph executes graphs/search-summary.json end-to-end with mocked fetch", async () => {
  const seenUrls = [];
  const mockFetch = async (url) => {
    seenUrls.push(String(url));
    if (String(url).startsWith("https://www.googleapis.com/customsearch/v1")) {
      return new Response(
        JSON.stringify({
          items: [
            { title: "Doc 1", link: "https://example.com/1", snippet: "Snippet one." },
            { title: "Doc 2", link: "https://example.com/2", snippet: "Snippet two." },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (String(url).startsWith("https://generativelanguage.googleapis.com/")) {
      return new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: "Search TL;DR!" }] } }] }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  const outputs = await runBoardGraph("search-summary.json", "preact signals", {
    graphsDir: path.join(repoRoot, "graphs"),
    env: { PALM_KEY: "key-123", GOOGLE_CSE_ID: "cse-456" },
    fetchImpl: mockFetch,
  });

  assert.match(seenUrls[0], /key=key-123&cx=cse-456&q=preact%20signals/);
  assert.equal(extractSummaryText(outputs), "Search TL;DR!");
  assert.equal(extractSearchItems(outputs).length, 2);
});

test("handleGraphRequest validates method and query parameter", async () => {
  const postRes = createMockRes();
  await handleGraphRequest({ method: "POST", query: { q: "test" } }, postRes, "news-summary.json");
  assert.equal(postRes.statusCode, 405);

  const missingQRes = createMockRes();
  await handleGraphRequest({ method: "GET", query: {} }, missingQRes, "news-summary.json");
  assert.equal(missingQRes.statusCode, 400);
  assert.match(missingQRes.body.error, /'q' is required/);

  const missingSecretRes = createMockRes();
  await handleGraphRequest(
    { method: "GET", query: { q: "hello" } },
    missingSecretRes,
    "news-summary.json",
    { graphsDir: path.join(repoRoot, "graphs"), env: {} }
  );
  assert.equal(missingSecretRes.statusCode, 500);
  assert.match(missingSecretRes.body.error, /PALM_KEY/);
});

test("api/news.ts and api/run.ts bundle cleanly and createStarterKit rejects invalid URLs", async () => {
  const kit = createStarterKit();
  await assert.rejects(
    () => kit.handlers.fetch({ url: "file:///etc/passwd" }),
    /Invalid fetch URL|Unsupported fetch protocol/
  );

  for (const entry of ["api/news.ts", "api/run.ts"]) {
    const built = await esbuild.build({
      entryPoints: [path.join(repoRoot, entry)],
      bundle: true,
      platform: "node",
      format: "esm",
      write: false,
      packages: "external",
    });
    assert.ok(built.outputFiles[0].text.length > 0);
  }
});
