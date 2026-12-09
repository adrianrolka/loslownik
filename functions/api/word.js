// GET /api/word?w=kot  ->  { up, down }
import { db, json, WORD } from '../_db.js';

export async function onRequestGet({ request, env }) {
  const w = new URL(request.url).searchParams.get('w') || '';
  if (!WORD.test(w)) return json({ error: 'bad request' }, 400);
  const row = await (await db(env)).prepare('SELECT up, down FROM words WHERE word = ?1').bind(w).first();
  return json({ up: row ? row.up : 0, down: row ? row.down : 0 });
}
