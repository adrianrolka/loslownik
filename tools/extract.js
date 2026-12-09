// Step 1: pull the Polish sections out of a Wikisłownik (pl.wiktionary) XML dump.
// Usage: node tools/extract.js <plwiktionary-pages-articles.xml> <out.jsonl>
// Writes one JSON line per page: { t: title, s: wikitext of the "język polski" section }.
// Only single lowercase words made of Polish letters are kept (no phrases, names or abbreviations).
const fs = require('fs');
const readline = require('readline');

const [, , src, out] = process.argv;
if (!src || !out) { console.error('Usage: node tools/extract.js <dump.xml> <out.jsonl>'); process.exit(1); }

const WORD = /^[a-ząćęłńóśźż]+$/;
const dec = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');

const rl = readline.createInterface({ input: fs.createReadStream(src, { encoding: 'utf8' }), crlfDelay: Infinity });
const w = fs.createWriteStream(out, { encoding: 'utf8' });
let title = null, ns = null, inText = false, buf = [], pages = 0, kept = 0;

rl.on('line', (line) => {
  if (!inText) {
    let m;
    if ((m = line.match(/<title>(.*)<\/title>/))) { title = dec(m[1]); ns = null; return; }
    if ((m = line.match(/<ns>(\d+)<\/ns>/))) { ns = m[1]; return; }
    const i = line.indexOf('<text');
    if (i < 0) return;
    pages++;
    if (ns !== '0' || !WORD.test(title)) { if (!/<text[^>]*\/>/.test(line) && line.indexOf('</text>') < 0) inText = 'skip'; return; }
    const start = line.indexOf('>', i) + 1;
    const rest = line.slice(start);
    const end = rest.indexOf('</text>');
    if (end >= 0) { finish(rest.slice(0, end)); return; }
    inText = true; buf = [rest];
    return;
  }
  const end = line.indexOf('</text>');
  if (end >= 0) {
    if (inText === true) { buf.push(line.slice(0, end)); finish(buf.join('\n')); }
    inText = false; buf = [];
    return;
  }
  if (inText === true) buf.push(line);
});

function finish(raw) {
  const text = dec(raw);
  const m = text.match(/^==[^\n]*\(\{\{język polski\}\}\)\s*==[^\n]*$/m);
  if (!m) return;
  const from = m.index + m[0].length;
  const next = text.slice(from).search(/^==[^=]/m);
  const sec = next < 0 ? text.slice(from) : text.slice(from, from + next);
  w.write(JSON.stringify({ t: title, s: sec }) + '\n');
  kept++;
}

rl.on('close', () => { w.end(); console.log(`Pages scanned: ${pages}, Polish words kept: ${kept}`); });
