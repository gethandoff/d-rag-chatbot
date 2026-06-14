// Copy this file to config.js (same folder) to enable live Gemini answers.
// The key WILL be publicly visible in a deployed static site — use a THROWAWAY
// free-tier key only, and rotate it if abused. For a paid client deployment, move
// the call behind a serverless function instead (see ../CUSTOMIZE.md).
// config.js is gitignored so you don't commit a key by accident.
window.RAG_CONFIG = {
  apiKey: 'PASTE_YOUR_THROWAWAY_GEMINI_KEY_HERE',
  model: 'gemini-2.5-flash',
  embedModel: 'gemini-embedding-001',
};
