// Step 2: turn the wikitext of each Polish entry into clean data.
// Usage: node tools/parse.js <pl.jsonl from extract.js> <entries.jsonl>
// One JSON line per word:
//   w     word
//   m     meanings grouped by part of speech: [{ p: 'rzeczownik, rodzaj męskozwierzęcy', d: [[qualifiers[], text], ...] }]
//   ety   source languages (normalized names, e.g. 'łac', 'niem'), nat: built from a Polish word
//   fr    phrases from the phraseology section, prov: linked to an appendix of proverbs
//   hom   homophones, ant: has antonyms, syn: number of synonyms, ndecl: indeclinable
//   tr    number of languages it is translated into (how well known the word is)
const fs = require('fs');
const readline = require('readline');

const [, , src, out] = process.argv;
if (!src || !out) { console.error('Usage: node tools/parse.js <pl.jsonl> <entries.jsonl>'); process.exit(1); }

const SECTIONS = ['wymowa', 'znaczenia', 'odmiana', 'przykłady', 'składnia', 'kolokacje', 'synonimy', 'antonimy', 'hiperonimy',
  'hiponimy', 'holonimy', 'meronimy', 'pokrewne', 'frazeologia', 'etymologia', 'uwagi', 'tłumaczenia', 'źródła'];
function sections(s) {
  const re = new RegExp('^\\{\\{(' + SECTIONS.join('|') + ')\\}\\}', 'gm');
  const out = {}, hits = [];
  let m; while ((m = re.exec(s))) hits.push([m[1], m.index, m.index + m[0].length]);
  hits.forEach((h, i) => { out[h[0]] = s.slice(h[2], i + 1 < hits.length ? hits[i + 1][1] : s.length); });
  return out;
}

/* Language names used in etymology templates -> one short code each */
const LANG = {
  'łac': 'łac', 'łaciński': 'łac', 'płac': 'łac', 'śrłac': 'łac', 'nłac': 'łac', 'stłac': 'łac',
  'gr': 'gr', 'grec': 'gr', 'stgr': 'gr', 'greka': 'gr', 'nowogr': 'gr',
  'niem': 'niem', 'niemiecki': 'niem', 'śwn': 'niem', 'swn': 'niem', 'stwn': 'niem', 'dniem': 'niem',
  'franc': 'franc', 'francuski': 'franc', 'stfr': 'franc', 'śrfr': 'franc', 'ang': 'ang', 'angielski': 'ang', 'śrang': 'ang',
  'wł': 'wł', 'włoski': 'wł', 'ros': 'ros', 'rosyjski': 'ros', 'czes': 'czes', 'czeski': 'czes', 'stczes': 'czes',
  'ukr': 'ukr', 'ukraiński': 'ukr', 'białor': 'białor', 'białoruski': 'białor', 'arab': 'arab', 'arabski': 'arab',
  'hiszp': 'hiszp', 'hiszpański': 'hiszp', 'tur': 'tur', 'turecki': 'tur', 'osm': 'tur', 'hebr': 'hebr', 'hebrajski': 'hebr',
  'jidysz': 'jid', 'jid': 'jid', 'jap': 'jap', 'japoński': 'jap', 'węg': 'węg', 'węgierski': 'węg', 'pers': 'pers', 'perski': 'pers',
  'sanskr': 'sanskr', 'niderl': 'niderl', 'hol': 'niderl', 'port': 'port', 'portugalski': 'port', 'chiń': 'chiń', 'chiński': 'chiń',
  'prasł': 'prasł', 'prasłow': 'prasł', 'prasłowiański': 'prasł', 'praindoeur': 'praie', 'praie': 'praie',
  'pol': 'pol', 'pl': 'pol', 'polski': 'pol', 'stpol': 'pol', 'starop': 'pol', 'śrpol': 'pol'
};

/* Templates that never become text or a qualifier */
const DROP = new Set(['wikipedia', 'wikipedia-en', 'zobteż', 'por', 'ref', 'r', 'importSJP.pl', 'źródło', 'cytuj', 'odn']);

/* Templates in definitions that carry text */
function tpl(name, args, q) {
  const a0 = args[0] || '';
  switch (name) {
    case 'nazwa systematyczna': return a0;
    case 'odczasownikowy od': return 'od czasownika: ' + a0;
    case 'dokonany od': return 'aspekt dokonany od: ' + a0;
    case 'niedokonany od': return 'aspekt niedokonany od: ' + a0;
    case 'zob': return 'zob. ' + a0;
    case 'plural': return 'liczba mnoga od: ' + a0;
    case 'skrót': return a0;
    case 'gw-pl': case 'reg-pl': q.push((name === 'gw-pl' ? 'gw.' : 'reg.') + (a0 ? ' (' + a0 + ')' : '')); return '';
    case 'zdrobn': case 'zgrub': q.push(name + '.'); return '';
  }
  if (DROP.has(name)) return '';
  if (!args.length && /^[a-ząćęłńóśźż-]{1,12}$/i.test(name)) { q.push(name === 'gwara' ? 'gw.' : name + '.'); return ''; }
  return ''; // references, links to Wikipedia and anything else that does not read well as text
}

function clean(s, q) {
  s = s.replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^>]*\/>/g, '').replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, '').replace(/<[^>]+>/g, '');
  for (let guard = 0; guard < 20 && /\{\{/.test(s); guard++) {
    s = s.replace(/\{\{([^{}]*)\}\}/g, (_, body) => {
      const parts = body.split('|').map((x) => x.trim());
      const args = parts.slice(1).filter((x) => x.indexOf('=') < 0);
      return tpl(parts[0], args, q);
    });
  }
  s = s.replace(/\[\[(?:Plik|File|Grafika|Kategoria):[^\]]*\]\]/gi, '')
    .replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, '$1').replace(/\[\[([^\]]*)\]\]/g, '$1')
    .replace(/\[https?:\S+ ([^\]]*)\]/g, '$1')
    .replace(/'''?/g, '').replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ').replace(/\s+([,;.:)])/g, '$1').replace(/\(\s+/g, '(').replace(/\(\)/g, '')
    .replace(/^[\s,;:]+|[\s,;:]+$/g, '');
  return s;
}

function parse(t, s) {
  const S = sections(s), e = { w: t, m: [] };
  let cur = null;
  (S.znaczenia || '').split('\n').forEach((line) => {
    let m;
    if ((m = line.match(/^''(.+?)''(.*)$/)) && !/^: /.test(line)) {
      const head = clean(m[1], []);
      cur = /forma|^\s*$/.test(m[1]) || /^(symbol|skrót|skrótowiec|fraza|morfem|przedrostek|przyrostek|cząstka)/.test(head) ? null : { p: head, d: [] };
      if (cur) e.m.push(cur);
      return;
    }
    if (cur && (m = line.match(/^:\s*\((\d+)\.(\d+)\)(.*)$/))) {
      const q = [];
      const d = clean(m[3], q);
      if (d || q.length) cur.d.push([q, d]);
    }
  });
  e.m = e.m.filter((g) => g.d.length);
  if (!e.m.length) return null;

  // Etymology: the first source named on each line. Lines that only compare with other languages ("por.") are skipped.
  const ety = new Set(); let nat = false;
  (S.etymologia || '').split('\n').forEach((line) => {
    if (/^:\s*(\(\d[^)]*\)\s*)?(\{\{por\}\}|por\.)/.test(line) || /źródłosłów dla/.test(line)) return;
    const x = line.match(/\{\{(etym2?n?|etymn2?)\|([^|}]+)/);
    if (!x) return;
    const L = LANG[x[2].trim()];
    if (!L) return;
    if (L === 'pol') { if (/n/.test(x[1])) nat = true; } else ety.add(L);
  });
  if (ety.size) e.ety = [...ety];
  if (nat) e.nat = 1;

  const fr = [];
  for (const x of (S.frazeologia || '').matchAll(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g)) {
    const p = x[1].trim();
    if (/^Aneks:/i.test(p)) continue;
    if (p.indexOf(' ') > 0 && fr.indexOf(p) < 0) fr.push(p);
  }
  if (fr.length) e.fr = fr;
  if (/Przysłowia polskie/i.test(S.frazeologia || '') || /Przysłowia polskie/i.test(S.uwagi || '')) e.prov = 1;

  const hom = (s.match(/\{\{homofony\|([^}]*)\}\}/) || [])[1];
  if (hom) e.hom = hom.split('|').map((x) => clean(x, [])).filter((x) => x && x.indexOf('=') < 0);
  if (/^:\s*\(\d/m.test(S.antonimy || '')) e.ant = 1;
  const syn = (S.synonimy || '').match(/\[\[[^\]]+\]\]/g);
  if (syn) e.syn = syn.length;
  if (/\{\{nieodm/.test(S.odmiana || '')) e.ndecl = 1;
  const tr = (S['tłumaczenia'] || '').match(/^\* /gm);
  if (tr) e.tr = tr.length;
  return e;
}

const rl = readline.createInterface({ input: fs.createReadStream(src, { encoding: 'utf8' }), crlfDelay: Infinity });
const w = fs.createWriteStream(out, { encoding: 'utf8' });
let n = 0, kept = 0;
rl.on('line', (line) => {
  if (!line) return;
  n++;
  const { t, s } = JSON.parse(line);
  const e = parse(t, s);
  if (e) { w.write(JSON.stringify(e) + '\n'); kept++; }
});
rl.on('close', () => { w.end(); console.log(`Entries: ${n}, with real meanings: ${kept}`); });
