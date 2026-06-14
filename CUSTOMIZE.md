# Customizing this for a client

### 1. The knowledge base — `docs/`
Replace the demo Markdown with the client's real FAQ / policies / product docs. Keep one
topic per `##` section — `ingest.py` chunks on `##` headings, and the heading becomes the
citation label. Re-run `python ingest.py` to regenerate `corpus.json` (+ `vectors.json`).

### 2. The widget branding — `widget/index.html`
Change the business name, colors (`--accent`), greeting, and placeholder. To embed in the
client's existing site, copy the `#rag-widget` markup + `chat.js` and drop it into their page.

### 3. The system prompt — `widget/chat.js` (`generate()`)
Tune tone, the "I don't know" behavior, and how sources are cited.

### 4. Retrieval tuning
`TOP_K` and the offline score threshold (`0.15`) live in `chat.js`. For larger corpora,
increase chunking granularity in `ingest.py` and consider `TOP_K` 4–6.

### 5. PRODUCTION: move the key off the client
The demo calls Gemini directly from the browser with a throwaway key. For a paid client:
- Add a tiny serverless function (Netlify/Cloudflare Function) that holds the key server-side
  and proxies the `embedContent` / `generateContent` calls.
- Point `chat.js` at that function URL instead of `generativelanguage.googleapis.com`.
- Switch to the client's paid key (pay-per-use; cost is a transparent pass-through line item).
- This also removes the free-tier rate limit. The widget's 429 handling stays as a safety net.

### 6. Model swap
The Gemini endpoints are the only provider-specific code in `chat.js` (and `ingest.py` for
embeddings). To use a different model, change those calls; the retrieval logic is unchanged.

### Notes
- The per-session message cap (`SESSION_CAP = 12`) protects the free-tier quota — keep it for
  any public demo.
- Never put real customer PII in `docs/` — these become public static files.
