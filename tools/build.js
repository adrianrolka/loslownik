// Step 3: compute every word's badges, how rare each badge is, and write the data the game loads.
// Usage: node tools/build.js <entries.jsonl from parse.js>
// Writes stats.json (badge counts, score histogram) and d/<n>.json (the words, CHUNK per file, with definitions and badges).
const fs = require('fs');
const path = require('path');
const B = require('../badges.js');

const CHUNK = 250;   // words per data file
const MAX_DEFS = 4;  // meanings kept per word
const MAX_LEN = 220; // characters per meaning
/* Vulgar words are in the game. Slurs against groups of people are not: a meaning marked as offensive or
   derogatory whose definition is about a nation, race, religion, sexual orientation or disability is dropped. */
const HOSTILE = /^(obraź|obraźl|pogard|pejor|wulg|grub|lekcew|posp|slang|iron|żart)./;
const GROUP = /murzyn|czarnosk|rasy|rasow|mieszaniec|żyd|rom(a|ów|owie|ka)?|cygan|homoseksual|gej|lesbij|transpłc|ukrai|rosjan|rosyj|wielkorus|moskal|niemiec|niemc|niemieck|chińcz|azjat|arab|muzułm|islam|indii|pakistan|wietnam|ormian|białorus|litwin|czech|turek|turc|katolik|niepełnospr|upośledz/i;
const slur = (d) => d[0].some((q) => HOSTILE.test(q)) && GROUP.test(d[1]);

const src = process.argv[2];
if (!src) { console.error('Usage: node tools/build.js <entries.jsonl>'); process.exit(1); }
const root = path.join(__dirname, '..');
const all = fs.readFileSync(src, 'utf8').split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l));

/* The dictionary for anagrams, mirrors and hidden words: every word, offensive ones included */
const dict = new Set(all.map((e) => e.w));
const keys = new Map();
for (const w of dict) { const k = B.sortKey(w); keys.set(k, (keys.get(k) || 0) + 1); }
const ctx = { has: (w) => dict.has(w), anagrams: (w) => keys.get(B.sortKey(w)) || 0 };

/* Slur meanings are dropped; a word with nothing left is never rolled */
const words = [];
for (const e of all) {
  if (B.BLOCK.test(e.w)) continue;
  e.m = e.m.map((g) => ({ p: g.p, d: g.d.filter((d) => !slur(d)) })).filter((g) => g.d.length);
  if (e.m.length) words.push(e);
}
/* Popular words are drawn less often. Words are grouped by popularity level (rarest draws last), so the game
   can pick a level by its total weight and then any word inside it. */
words.forEach((e) => { e.lvl = B.popLevel(e.tr); });
words.sort((a, b) => a.lvl - b.lvl || a.w.localeCompare(b.w, 'pl'));
const N = words.length;
const levels = B.POP.map((p, i) => ({ n: words.filter((e) => e.lvl === i).length, w: p.w }));
const W = levels.reduce((a, l) => a + l.n * l.w, 0);
/* Each word's share of draws, scaled so that all words add up to N (an average word counts as 1) */
const share = (e) => B.POP[e.lvl].w * N / W;

const counts = {};
for (const b of B.BADGES) counts[b.id] = 0;
const found = words.map((e) => {
  const ids = B.analyze(e.w, e, ctx);
  for (const id of ids) counts[id] += share(e);
  return ids;
});
for (const id in counts) counts[id] = Math.round(counts[id] * 100) / 100;
const pts = (id) => B.points(Math.max(1, counts[id]) / N);

/* Score = badge points + letter values */
const hist = {};
found.forEach((ids, i) => {
  const s = ids.reduce((a, id) => a + pts(id), 0) + B.value(words[i].w);
  hist[s] = (hist[s] || 0) + share(words[i]);
});
for (const k in hist) hist[k] = Math.round(hist[k] * 1000) / 1000;

/* Data files */
const dir = path.join(root, 'd');
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir);
const cut = (s) => (s.length > MAX_LEN ? s.slice(0, MAX_LEN - 1).replace(/\s+\S*$/, '') + '…' : s);
function compact(e, ids) {
  let left = MAX_DEFS;
  const m = [];
  for (const g of e.m) {
    if (!left) break;
    const d = g.d.slice(0, left).map((x) => [x[0], cut(x[1])]);
    left -= d.length;
    m.push({ p: g.p, d });
  }
  const o = { w: e.w, m, b: ids };
  if (e.fr) o.fr = e.fr.slice().sort((a, b) => a.length - b.length).slice(0, 3);
  if (e.hom) o.hom = e.hom.slice(0, 3);
  if (e.ety) o.ety = e.ety;
  if (e.tr) o.tr = e.tr;
  return o;
}
let bytes = 0;
for (let c = 0; c * CHUNK < N; c++) {
  const part = [];
  for (let i = c * CHUNK; i < Math.min(N, (c + 1) * CHUNK); i++) part.push(compact(words[i], found[i]));
  const json = JSON.stringify(part);
  bytes += Buffer.byteLength(json);
  fs.writeFileSync(path.join(dir, c + '.json'), json);
}

fs.writeFileSync(path.join(root, 'stats.json'), JSON.stringify({ words: N, chunk: CHUNK, levels, counts, hist }));

console.log(`Words: ${all.length}, rollable: ${N}, data files: ${Math.ceil(N / CHUNK)} (${(bytes / 1e6).toFixed(1)} MB)`);
levels.forEach((l, i) => console.log(`Popularity ${i} (${B.POP[i].min}+ translations): ${l.n} words, weight ${l.w}, ${(l.n * l.w / W * 100).toFixed(2)}% of draws, one word 1 in ${Math.round(W / l.w)}`));
for (const b of B.BADGES) {
  const p = counts[b.id] / N;
  const ex = words.filter((e, i) => found[i].includes(b.id)).slice(-4).map((e) => e.w).join(', ');
  console.log(`${b.id.padEnd(16)} ${String(counts[b.id]).padStart(6)} ${(p * 100).toFixed(3).padStart(7)}% ${String(counts[b.id] ? pts(b.id) : '-').padStart(4)} pts ${(counts[b.id] ? B.badgeTier(p).name : 'BRAK').padEnd(12)} | ${ex}`);
}
const zero = found.filter((f) => !f.length).length;
console.log(`Words with no badge: ${zero}`);
let c = 0;
const cdf = Object.keys(hist).map(Number).sort((a, b) => a - b).map((k) => { const r = [k, c / N]; c += hist[k]; return r; });
for (const t of B.WORD_TIERS.slice().reverse()) {
  const f = cdf.find((x) => x[1] >= t.min);
  if (f) console.log(`${t.name.padEnd(12)} from ${f[0]} pts (beats ${(f[1] * 100).toFixed(1)}%)`);
}
