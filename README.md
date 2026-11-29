# tldr.site

A web application that summarizes web search results and news feeds using [Breadboard](https://github.com/google/labs-prototypes) graphs, Preact, Signals, Vite, and Vercel serverless functions.

- **Live site:** [https://tldr-site.vercel.app](https://tldr-site.vercel.app)

## Architecture

```mermaid
flowchart LR
  UI["Preact SPA (src/routes/*)"] -->|"GET /api/run?q=..."| RunAPI["api/run.ts"]
  UI -->|"GET /api/news?q=..."| NewsAPI["api/news.ts"]
  RunAPI --> Runner["api/_board.ts (runBoardGraph)"]
  NewsAPI --> Runner
  Runner --> Graphs["graphs/search-summary.json & graphs/news-summary.json"]
  Runner --> Kit["createStarterKit (fetch, xmlToJson, jsonata, generateText)"]
  Kit --> Upstream["Google CSE / News RSS + Gemini API"]
```

## Features

- **Search summarization (`/` -> `/api/run`):** Runs `graphs/search-summary.json` against Google Custom Search and summarizes the returned items.
- **News summarization (`/news` -> `/api/news`):** Runs `graphs/news-summary.json` against RSS XML (`parseRssXmlToJson`) and summarizes headlines.
- **About view (`/about`):** Explains the Breadboard graph architecture; `vercel.json` rewrites `/about` and `/news` to `/index.html`.
- **Safe result rendering (`src/lib/summary.ts`):** Validates extracted item URLs (`sanitizeHttpUrl` allows only `http:` and `https:`) before rendering links.

## Requirements

- Node.js `>=20.0.0`
- npm

## Environment Variables

The Breadboard graphs in `graphs/` and `api/_board.ts` require the following environment variables at runtime:

- `PALM_KEY` — API key used by `generateText` (Gemini `gemini-2.0-flash:generateContent`) and Google Custom Search in `graphs/search-summary.json`
- `GOOGLE_CSE_ID` — Google Custom Search Engine ID required by `graphs/search-summary.json`

## Quick Start

```sh
npm install
npm run dev
```

### Scripts

- `npm run dev` — Start the Vite development server
- `npm run build` — Build the production frontend bundle into `dist/`
- `npm run preview` — Preview the production build locally
- `npm run typecheck` — Run TypeScript type checking (`tsc --noEmit`)
- `npm test` — Run the automated test suite (`node --test test/*.test.mjs`)

## Project Layout

- `index.html`, `src/main.tsx` — SPA entry point and `preact-router` routes (`/`, `/news`, `/about`)
- `src/components/` — Shared `Header`, `Footer`, and `SummaryPage` UI components
- `src/lib/summary.ts` — Payload extraction and URL sanitization helpers
- `api/_board.ts`, `api/run.ts`, `api/news.ts` — Breadboard runtime `createStarterKit` and Vercel serverless handlers
- `graphs/search-summary.json`, `graphs/news-summary.json` — Declarative Breadboard processing graphs
- `test/tldr.test.mjs` — Unit and API handler tests (also compiles frontend sources via `esbuild`)

## License

Licensed under the [Apache License 2.0](LICENSE).
