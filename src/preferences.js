// Embedded games and private windows may deny access to browser storage.
// Keep the same settings for retries and bridge changes in this tab.
const session = new Map();

export function preference(key) {
  if (session.has(key)) return session.get(key);
  try { return localStorage.getItem(key); }
  catch { return null; }
}

export function remember(key, value) {
  session.set(key, String(value));
  try { localStorage.setItem(key, value); }
  catch { /* The in-memory value still applies. */ }
}
