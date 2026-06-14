/*
 * Client-side RAG chat widget (framework-free).
 * Runs entirely in the browser:
 *   - loads ./corpus.json (chunks) and, if present, ./vectors.json (embeddings)
 *   - retrieves relevant chunks (cosine if embeddings+key, else keyword overlap)
 *   - generates an answer via the Gemini API if a key is configured, else an honest
 *     offline answer composed from the top chunk.
 *
 * Config is optional: set window.RAG_CONFIG in config.js (copy config.example.js).
 */
(function () {
  const cfg = window.RAG_CONFIG || {};
  const API_KEY = cfg.apiKey;
  const MODEL = cfg.model || 'gemini-2.5-flash';
  const EMBED_MODEL = cfg.embedModel || 'gemini-embedding-001';
  const TOP_K = 3;
  const SESSION_CAP = 12;

  const log = document.getElementById('rag-log');
  const form = document.getElementById('rag-form');
  const input = document.getElementById('rag-input');
  const sendBtn = document.getElementById('rag-send');
  const modeTag = document.getElementById('rag-mode');

  let chunks = [];
  let online = false;
  let sent = 0;
  let busy = false;
  let lastSend = 0;

  function escapeHtml(s) {
    return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }
  function bubble(who, html) {
    const wrap = document.createElement('div');
    wrap.className = who === 'user' ? 'msg user' : 'msg bot';
    wrap.innerHTML = '<div class="bubble">' + html + '</div>';
    log.appendChild(wrap);
    log.scrollTop = log.scrollHeight;
    return wrap.querySelector('.bubble');
  }
  const user = (t) => bubble('user', escapeHtml(t));
  const bot = (t) => bubble('bot', t);

  async function init() {
    try {
      const corpus = await fetch('./corpus.json').then((r) => r.json());
      chunks = corpus.chunks;
    } catch (e) {
      bot("I couldn't load my knowledge base. (Demo data missing.)");
      return;
    }
    try {
      const vec = await fetch('./vectors.json').then((r) => (r.ok ? r.json() : null));
      if (vec && vec.vectors) for (const c of chunks) c.vector = vec.vectors[c.id];
    } catch (e) {
      /* no vectors — keyword fallback */
    }
    online = Boolean(API_KEY);
    if (modeTag) modeTag.textContent = online ? 'live' : 'offline demo';
  }

  function cosine(a, b) {
    let dot = 0, na = 0, nb = 0;
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
      na += a[i] * a[i];
      nb += b[i] * b[i];
    }
    return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
  }
  // Common words that shouldn't count toward relevance.
  const STOPWORDS = new Set(
    ('the and you your our are was were can how does did with for from this that what when ' +
      'where which who why have has had will would about into out get got any all not but its')
      .split(' ')
  );
  function keywordScore(query, text) {
    const q = new Set(
      query
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 2 && !STOPWORDS.has(w))
    );
    if (q.size === 0) return 0;
    const t = text.toLowerCase();
    let hits = 0;
    q.forEach((w) => { if (t.includes(w)) hits++; });
    return hits / q.size;
  }

  async function retrieve(query) {
    const haveVectors = chunks.every((c) => c.vector);
    if (online && haveVectors) {
      const qv = await embed(query);
      return chunks
        .map((chunk) => ({ chunk, score: cosine(qv, chunk.vector) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP_K);
    }
    return chunks
      .map((chunk) => ({ chunk, score: keywordScore(query, chunk.text + ' ' + chunk.source) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, TOP_K);
  }

  async function embed(text) {
    const url =
      'https://generativelanguage.googleapis.com/v1beta/models/' + EMBED_MODEL + ':embedContent?key=' + API_KEY;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: { parts: [{ text }] } }),
    });
    if (!res.ok) throw { status: res.status };
    const data = await res.json();
    return data.embedding.values;
  }

  async function generate(query, context) {
    const url =
      'https://generativelanguage.googleapis.com/v1beta/models/' + MODEL + ':generateContent?key=' + API_KEY;
    const prompt =
      "You are a support assistant for Summit & Ember Coffee Roasters. Answer the customer's " +
      'question using ONLY the context below. If the answer is not in the context, say you ' +
      "don't have that information and suggest they contact the business. Be concise and " +
      'friendly. Cite the source title in parentheses.\n\nCONTEXT:\n' +
      context + '\n\nQUESTION: ' + query;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.2 } }),
    });
    if (!res.ok) throw { status: res.status };
    const data = await res.json();
    return (data.candidates && data.candidates[0].content.parts[0].text) || "Sorry, I couldn't generate a reply.";
  }

  function offlineAnswer(hits) {
    const best = hits[0];
    if (!best || best.score < 0.15) {
      return "I don't have that in the company's docs. For anything beyond hours, shipping, returns, subscriptions, wholesale, or our coffee, please contact the business directly.";
    }
    const cite = hits
      .filter((h) => h.score >= 0.15)
      .map((h) => h.chunk.source)
      .filter((v, i, a) => a.indexOf(v) === i);
    return (
      escapeHtml(best.chunk.text) +
      '<div class="cite">Source: ' + cite.map(escapeHtml).join('; ') +
      ' · <em>offline demo mode — add a Gemini key for conversational answers</em></div>'
    );
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q || busy) return;
    // debounce only between sends — never blocks the first one
    const now = performance.now();
    if (lastSend && now - lastSend < 800) return;
    lastSend = now;

    if (sent >= SESSION_CAP) {
      bot("You've reached this demo's message limit for one session. Refresh to start over.");
      input.disabled = true;
      sendBtn.disabled = true;
      return;
    }

    user(q);
    input.value = '';
    sent++;
    busy = true;
    sendBtn.disabled = true;
    const thinking = bot('…');

    try {
      const hits = await retrieve(q);
      if (online) {
        const context = hits.map((h) => '[' + h.chunk.source + '] ' + h.chunk.text).join('\n\n');
        thinking.innerHTML = escapeHtml(await generate(q, context)).replace(/\n/g, '<br>');
      } else {
        thinking.innerHTML = offlineAnswer(hits);
      }
    } catch (err) {
      if (err && err.status === 429) {
        thinking.innerHTML = "The demo's a bit busy right now (rate limit) — give it a moment and try again.";
        sent--;
      } else {
        thinking.innerHTML = 'Something went wrong reaching the model. Please try again.';
      }
    } finally {
      busy = false;
      sendBtn.disabled = false;
      log.scrollTop = log.scrollHeight;
    }
  });

  init();
})();
