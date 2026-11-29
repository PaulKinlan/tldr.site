# tldr.site

A web application that summarizes web search and news results using [Breadboard](https://github.com/google/labs-prototypes) graphs, Preact, Vite, and Vercel serverless functions.

## Requirements

- Node.js `>=20`

## Environment Variables

The Breadboard graphs in `graphs/` expect the following secrets at runtime:

- `PALM_KEY`: API key used by `generateText` (and Google Custom Search in `graphs/search-summary.json`)
- `GOOGLE_CSE_ID`: Google Custom Search Engine ID (required by `graphs/search-summary.json`)

## Setup

```sh
npm install
```

## Scripts

- `npm run dev` — start the Vite development server
- `npm run build` — build the frontend bundle into `dist/`
- `npm run preview` — preview the production build locally
- `npm run typecheck` — run `tsc --noEmit`
- `npm test` — run the automated test suite
