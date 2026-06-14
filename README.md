# Project D — Support Chatbot (RAG over docs)

> An embeddable chat widget that answers customer questions from a business's own
> docs only — with citations and an honest "I don't know" when the answer isn't there.

**Client hook:** *A chatbot that actually knows your business — and admits when it doesn't.*

This is the **always-on $0 demo**: it runs entirely in the browser as static files. No
backend, no serverless function, no second host. A live copy is embedded on the marketing
site at `/work/rag-chatbot`.

![demo](docs/demo.png) <!-- live widget: answers a paraphrased subscription question, then declines an off-topic one -->

## How the $0 architecture works

```
docs/*.md ──[ingest.py, build time]──▶ corpus.json (+ vectors.json)
                                              │  (static files)
                                              ▼
   browser:  load JSON ─▶ retrieve top chunks ─▶ Gemini API (direct) ─▶ answer + citation
             (cosine if embeddings exist, else keyword overlap)
```

- **Retrieval** runs in JS over a small static corpus (brute-force cosine is fine at this size).
- **Generation** calls the Gemini free tier directly from the browser. The key is a throwaway,
  rate-limited free-tier key — acceptable to expose for a demo (see the security note below).
- **Graceful $0 fallback:** with no key configured, the widget still works — it retrieves by
  keyword overlap and answers straight from the most relevant doc chunk, clearly labeled
  "offline demo mode." So the demo is genuinely always-on even before you add a key.

## Quick start

The widget is static — just serve the `widget/` folder.

```bash
# 1. (Re)build the corpus from docs (no key needed)
python ingest.py

# 2. Serve the widget locally
cd widget
python -m http.server 8000
# open http://localhost:8000
```

It answers in **offline mode** out of the box. To enable conversational Gemini answers:

```bash
# add a free key from https://aistudio.google.com/apikey
cp .env.example .env          # put GEMINI_API_KEY in .env
python ingest.py              # now also writes vectors.json (real embeddings)

cp widget/config.example.js widget/config.js   # paste the same throwaway key here
# reload http://localhost:8000 — mode flips to "live"
```

## Updating the site's embedded demo

```bash
python ingest.py --site   # copies corpus.json (+ vectors.json) into ../../site/public/rag/
```

The site widget (`site/src/components/ChatWidget.astro`) reads those same files plus an
optional `site/public/rag/config.json` for the live key.

## Security note (important for paid clients)

Exposing a key in the browser is fine for a **throwaway, rate-limited demo key only**. For a
real paid deployment, move the Gemini call behind a serverless function so the key stays
private — see [CUSTOMIZE.md](CUSTOMIZE.md).

## Customize for a client

See [CUSTOMIZE.md](CUSTOMIZE.md).

## License

MIT
