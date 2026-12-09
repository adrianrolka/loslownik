// Shared helpers for the voting API (Cloudflare Pages Functions + D1 database bound as DB).
// Tables are created on first use, so a fresh database needs no manual setup.
let ready = false;

export async function db(env) {
  if (!env.DB) throw new Error('No D1 database bound as DB');
  if (!ready) {
    await env.DB.batch([
      env.DB.prepare('CREATE TABLE IF NOT EXISTS votes (word TEXT NOT NULL, device TEXT NOT NULL, v INTEGER NOT NULL, PRIMARY KEY (word, device))'),
      env.DB.prepare('CREATE TABLE IF NOT EXISTS words (word TEXT PRIMARY KEY, up INTEGER NOT NULL DEFAULT 0, down INTEGER NOT NULL DEFAULT 0)'),
      env.DB.prepare('CREATE INDEX IF NOT EXISTS words_score ON words (up - down)')
    ]);
    ready = true;
  }
  return env.DB;
}

export function json(data, status = 200, maxAge = 0) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': maxAge ? 'public, max-age=' + maxAge : 'no-store' }
  });
}

export const WORD = /^[a-ząćęłńóśźż]{1,40}$/;
