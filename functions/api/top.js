// GET /api/top?o=best|worst  ->  { words: [{ w, up, down }] }, the 50 best or worst liked words
import { db, json } from '../_db.js';

export async function onRequestGet({ request, env }) {
  const worst = new URL(request.url).searchParams.get('o') === 'worst';
  const sql = 'SELECT word AS w, up, down FROM words WHERE up + down > 0 ORDER BY up - down ' +
    (worst ? 'ASC, down DESC' : 'DESC, up DESC') + ', word LIMIT 50';
  const { results } = await (await db(env)).prepare(sql).all();
  return json({ words: results }, 200, 30);
}
