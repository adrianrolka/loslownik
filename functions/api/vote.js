// POST /api/vote  { w: word, i: its index in the data files, v: 1 | -1 | 0, id: device id }
// One vote per word per device: voting again replaces the vote, v = 0 removes it. Returns the word's new totals.
import { db, json, WORD } from '../_db.js';

export async function onRequestPost({ request, env }) {
  let b;
  try { b = await request.json(); } catch (e) { return json({ error: 'bad request' }, 400); }
  const w = String(b.w || ''), i = Number(b.i), v = Number(b.v), id = String(b.id || '');
  if (!WORD.test(w) || !Number.isInteger(i) || i < 0 || [1, -1, 0].indexOf(v) < 0 || !/^[0-9a-f-]{36}$/.test(id)) {
    return json({ error: 'bad request' }, 400);
  }

  // Only real words from the game: the word must sit at the index the game rolled it from
  const asset = (p) => env.ASSETS.fetch(new URL(p, request.url)).then((r) => (r.ok ? r.json() : null));
  const stats = await asset('/stats.json');
  const part = stats && await asset('/d/' + Math.floor(i / stats.chunk) + '.json');
  if (!part || !part[i % stats.chunk] || part[i % stats.chunk].w !== w) return json({ error: 'unknown word' }, 400);

  const DB = await db(env);
  await DB.batch([
    v === 0
      ? DB.prepare('DELETE FROM votes WHERE word = ?1 AND device = ?2').bind(w, id)
      : DB.prepare('INSERT INTO votes (word, device, v) VALUES (?1, ?2, ?3) ON CONFLICT (word, device) DO UPDATE SET v = excluded.v').bind(w, id, v),
    DB.prepare('INSERT INTO words (word, up, down) SELECT ?1, COALESCE(SUM(v = 1), 0), COALESCE(SUM(v = -1), 0) FROM votes WHERE word = ?1 ' +
      'ON CONFLICT (word) DO UPDATE SET up = excluded.up, down = excluded.down').bind(w)
  ]);
  const row = await DB.prepare('SELECT up, down FROM words WHERE word = ?1').bind(w).first();
  return json({ up: row ? row.up : 0, down: row ? row.down : 0 });
}
