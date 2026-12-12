/* Losłownik: jedno losowe polskie słowo dziennie, jego znaczenie i odznaki za jego cechy. */
(function () {
  'use strict';
  // Ukryty tryb bez limitu (adres z ?bezlimitu): losowanie w kółko, z osobnym zapisem, żeby nie ruszać prawdziwej gry.
  var DEMO = /[?&]bezlimitu(=|&|$)/.test(location.search);
  var KEY = DEMO ? 'loslownik-bezlimitu' : 'loslownik';
  var START = '2026-12-09'; // dzień #1
  // Udostępniony wynik zawsze prowadzi do głównej strony, także gdy gra działa gdzie indziej (np. na itch.io).
  var GAME_URL = 'https://loslownik.pages.dev/';
  // Głosowanie i ranking: włącz (true), gdy na Cloudflare jest podpięta baza D1 jako DB (zob. README).
  var VOTING = false;
  var B = window.Badges, FX = window.FX;
  var BY_ID = {}; B.BADGES.forEach(function (b) { BY_ID[b.id] = b; });
  var TIER_HEX = { t0: '#8a7a6a', t1: '#b9b4c7', t2: '#4fd18b', t3: '#4ea8ff', t4: '#b76bff', t5: '#ff9b3d', t6: '#ff4d6d' };

  var stats = null, cdf = null, earnable = [];
  var S = load();
  if (!S.id) { S.id = uuid(); save(); }
  if (!S.votes) S.votes = {};
  var V = { tab: 'today', anim: false, busy: false, rank: 'best', top: null };
  var run = 0; // numer trwającej animacji losowania (0 = brak)
  var app = document.getElementById('app');
  FX.sound.setMuted(!!S.mute);

  /* ---------- Zapis ---------- */
  function load() {
    try {
      var o = JSON.parse(localStorage.getItem(KEY));
      if (o && Array.isArray(o.hist)) {
        // Odznaki usunięte z gry znikają też z historii
        o.hist.forEach(function (h) { h.b = h.b.filter(function (id) { return BY_ID[id]; }); if (h.nw) h.nw = h.nw.filter(function (id) { return BY_ID[id]; }); });
        return o;
      }
    } catch (e) {}
    return { v: 1, hist: [] };
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  /* Losowy identyfikator urządzenia: jeden głos na słowo z jednego urządzenia. Nic więcej o graczu nie wysyłamy. */
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var a = new Uint8Array(16); crypto.getRandomValues(a); a[6] = a[6] & 15 | 64; a[8] = a[8] & 63 | 128;
    var h = [].map.call(a, function (x) { return (x + 256).toString(16).slice(1); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }

  /* ---------- Daty (czas lokalny) ---------- */
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dayStr(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function today() { return dayStr(new Date()); }
  function dayNo(s) {
    var a = s.split('-'), b = START.split('-');
    return Math.round((Date.UTC(+a[0], a[1] - 1, +a[2]) - Date.UTC(+b[0], b[1] - 1, +b[2])) / 864e5) + 1;
  }
  function prevDay(s) { var a = s.split('-'); return dayStr(new Date(+a[0], a[1] - 1, a[2] - 1)); }
  function fmtDate(s) { var a = s.split('-'); return new Date(+a[0], a[1] - 1, +a[2]).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short', year: 'numeric' }); }
  function todayEntry() { if (DEMO) return V.cur; var t = today(); return S.hist.find(function (h) { return h.d === t; }); }
  function streak() {
    var have = {}; S.hist.forEach(function (h) { have[h.d] = 1; });
    var d = today(); if (!have[d]) d = prevDay(d);
    var n = 0; while (have[d]) { n++; d = prevDay(d); }
    return n;
  }
  function bestStreak() {
    var ds = S.hist.map(function (h) { return h.d; }).sort(), best = 0, cur = 0, prev = null;
    ds.forEach(function (d) { cur = prev && prevDay(d) === prev ? cur + 1 : 1; prev = d; if (cur > best) best = cur; });
    return best;
  }

  /* ---------- Statystyki słownika ---------- */
  function boot() {
    fetch('stats.json').then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (st) {
      stats = st;
      earnable = B.BADGES.filter(function (b) { return stats.counts[b.id] > 0; });
      var keys = Object.keys(stats.hist).map(Number).sort(function (a, b) { return a - b; }), c = 0;
      cdf = {}; keys.forEach(function (k) { cdf[k] = c / stats.words; c += stats.hist[k]; });
      render();
    }).catch(function () {
      app.innerHTML = '<div class="load">Nie udało się wczytać słownika. Sprawdź połączenie i odśwież stronę.</div>';
    });
  }
  function prob(id) { return Math.max(1, stats.counts[id] || 0) / stats.words; }
  function pts(id) { return B.points(prob(id)); }
  function tierOf(id) { return B.badgeTier(prob(id)); }
  function tierNum(t) { return +t.cls.slice(1); }
  /* Jaka część słów ma niższy wynik */
  function beat(score) {
    if (cdf[score] != null) return cdf[score];
    var lower = 0; Object.keys(stats.hist).forEach(function (k) { if (+k < score) lower += stats.hist[k]; });
    return lower / stats.words;
  }
  function randInt(n) {
    var a = new Uint32Array(1);
    if (window.crypto && crypto.getRandomValues) { crypto.getRandomValues(a); return a[0] % n; }
    return Math.floor(Math.random() * n);
  }
  function byPtsDesc(a, b) { return pts(b) - pts(a); }
  /* Popularne słowa losują się rzadziej: najpierw poziom popularności według jego łącznej wagi, potem dowolne słowo z niego */
  function pickIndex() {
    var L = stats.levels, total = 0, off = 0;
    L.forEach(function (l) { total += l.n * l.w; });
    var r = randInt(1e9) / 1e9 * total;
    for (var k = 0; k < L.length; k++) {
      if (r < L[k].n * L[k].w || k === L.length - 1) return off + randInt(L[k].n);
      r -= L[k].n * L[k].w; off += L[k].n;
    }
  }

  /* ---------- Losowanie ---------- */
  function roll() {
    if ((!DEMO && todayEntry()) || V.anim || V.busy) return;
    FX.sound.unlock();
    V.busy = true;
    var i = pickIndex(), file = Math.floor(i / stats.chunk);
    fetch('d/' + file + '.json').then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (part) {
      V.busy = false;
      var x = part[i % stats.chunk];
      if (location.hostname === '127.0.0.1' && window.__forceWord) x = window.__forceWord; // tylko do testów lokalnych
      if (!DEMO && todayEntry()) return;
      var ids = x.b.filter(function (id) { return stats.counts[id] > 0; }).sort(byPtsDesc);
      var lv = B.value(x.w);
      var score = ids.reduce(function (s, id) { return s + pts(id); }, 0) + lv;
      var had = {}; S.hist.forEach(function (h) { h.b.forEach(function (id) { had[id] = 1; }); });
      var info = { m: x.m };
      if (x.fr) info.fr = x.fr; if (x.hom) info.hom = x.hom; if (x.ety) info.ety = x.ety; if (x.tr) info.tr = x.tr;
      var e = { d: today(), i: i, w: x.w, b: ids, s: score, lv: lv, p: beat(score), nw: ids.filter(function (id) { return !had[id]; }), x: info };
      S.hist.push(e); save();
      if (DEMO) V.cur = e;
      play(e);
    }).catch(function () {
      V.busy = false;
      toast('Nie udało się wylosować słowa. Sprawdź połączenie.');
    });
  }

  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function center(el) { var r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }
  function countTo(el, from, to, ms, fmt) {
    var t0 = performance.now();
    (function f(now) {
      var k = Math.min(1, (now - t0) / ms), v = from + (to - from) * (1 - Math.pow(1 - k, 3));
      el.textContent = fmt ? fmt(v) : Math.round(v);
      if (k < 1) requestAnimationFrame(f);
    })(t0);
  }

  /* ---------- Animacja losowania ---------- */
  // Poświata karty rośnie: biała > niebieska > fioletowa > złota > tęczowa, w miarę jak litery się odsłaniają.
  var AURA = ['#e8ecff', '#4ea8ff', '#b76bff', '#ffcf4a', 'rainbow'];
  function gradeHTML(wt, starsShown) {
    var st = '';
    for (var i = 0; i < wt.g + 1; i++) st += '<span class="st' + (i < starsShown ? '' : ' off') + '">★</span>';
    return '<div class="grade gr' + wt.g + '">' + wt.grade + '</div><div class="stars">' + st + '</div>';
  }
  function ring(parent, color) {
    var r = document.createElement('div'); r.className = 'ring'; r.style.setProperty('--rc', color === 'rainbow' ? '#ffffff' : color);
    parent.appendChild(r); setTimeout(function () { r.remove(); }, 900);
  }
  function aura(stage, col) {
    stage.classList.toggle('prism', col === 'rainbow');
    stage.style.setProperty('--aura', col === 'rainbow' ? '#ffffff' : col);
  }

  async function play(e) {
    var id = ++run;
    var alive = function () { return run === id; };
    var wt = B.wordTier(e.p), gi = wt.g, level = Math.min(4, gi), n = e.w.length;
    V.anim = true; render();
    var stage = document.getElementById('stage'), box = document.getElementById('tiles');
    aura(stage, AURA[0]);

    var ups = [];
    for (var u = 1; u <= level; u++) ups.push(Math.min(n - 1, Math.floor(n * u / (level + 1))));

    var letters = B.ALPHA;
    var spin = setInterval(function () {
      [].forEach.call(box.querySelectorAll('.spin'), function (t) { t.textContent = letters[randInt(letters.length)]; });
      if (Math.random() < .5) FX.sound.tick();
    }, 60);
    var stop = function () { clearInterval(spin); };
    var lvl = 0;
    await wait(300); if (!alive()) return stop();
    var cur = box.querySelector('.tile');
    for (var i = 0; i < n; i++) {
      // Pierwsza litera szybko, każda następna coraz szybciej (długie słowa pędzą do końca)
      await wait(i === 0 ? 450 : Math.max(170, Math.round(720 * Math.pow(0.86, i - 1)))); if (!alive()) return stop();
      cur.innerHTML = tileInner(e.w[i]); cur.classList.remove('spin', 'in'); cur.classList.add('lock');
      var c = center(cur); FX.burst(c[0], c[1], FX.GOLD, 14, 4);
      FX.sound.lock(i);
      while (lvl < ups.length && ups[lvl] <= i) {
        lvl++;
        await wait(120); if (!alive()) return stop();
        aura(stage, AURA[lvl]); ring(stage, AURA[lvl]); FX.sound.upgrade(lvl);
        var sc0 = center(stage); FX.burst(sc0[0], sc0[1], AURA[lvl] === 'rainbow' ? FX.RAINBOW : [AURA[lvl], '#ffffff'], 16 + lvl * 8, 4 + lvl);
        if (lvl >= 3) { stage.classList.remove('shake'); void stage.offsetWidth; stage.classList.add('shake'); }
      }
      await wait(i < 5 ? 140 : 80); if (!alive()) return stop();
      tileLayout(box, i + 2);
      box.insertAdjacentHTML('beforeend', '<div class="tile spin in">?</div>'); // jeszcze jedna litera?
      cur = box.lastElementChild;
    }
    await wait(800); if (!alive()) return stop();
    cur.classList.remove('spin', 'in'); cur.textContent = '✕'; cur.classList.add('gone');
    FX.sound.end();
    await wait(380); if (!alive()) return stop();
    cur.remove(); tileLayout(box, n); stop();
    [].forEach.call(box.querySelectorAll('.tile'), function (t, k) { t.classList.remove('lock'); t.style.animationDelay = (k * 0.04) + 's'; t.classList.add('win'); });
    await wait(500 + n * 40); if (!alive()) return;

    // Ranga wpada z hukiem, gwiazdki zapalają się po kolei
    var sg = document.getElementById('sgrade');
    sg.innerHTML = gradeHTML(wt, 0); sg.querySelector('.grade').classList.add('slam');
    FX.sound.slam(); stage.classList.remove('shake'); void stage.offsetWidth; stage.classList.add('shake');
    stage.classList.remove('prism'); stage.style.removeProperty('--aura'); stage.classList.add('glow', wt.cls, 'gr' + wt.g, 'gcard');
    if (gi >= 2) { var ry = document.getElementById('rays'); ry.style.setProperty('--rc', gradeColor(gi)); ry.classList.add('on'); if (gi >= 4) ry.classList.add('rb'); }
    var gc = center(sg.querySelector('.grade'));
    FX.burst(gc[0], gc[1], gi >= 4 ? FX.RAINBOW : [gradeColor(gi), '#ffffff'], 30 + gi * 14, 5 + gi);
    await wait(450); if (!alive()) return;
    var stars = sg.querySelectorAll('.st');
    for (var s = 0; s < stars.length; s++) {
      stars[s].classList.remove('off'); stars[s].classList.add('lit');
      var scc = center(stars[s]); FX.burst(scc[0], scc[1], ['#ffcf4a', '#fff6cf'], 10, 3); FX.sound.star(s);
      await wait(200); if (!alive()) return;
    }
    var tierEl = document.getElementById('tier'); tierEl.classList.remove('hide'); tierEl.classList.add('pop');
    countTo(document.getElementById('sc-p'), 0, e.p * 100, 900, function (v) { return pct(v / 100) + '%'; });
    FX.sound.rank(gi);
    if (gi >= 2) FX.confetti(40 + gi * 30);
    if (gi >= 3) FX.cannon(40 + gi * 25);
    if (gi >= 5) FX.fireworks(gi === 6 ? 10 : 5);
    if (gi === 6) setTimeout(function () { FX.confetti(200, FX.GOLD); }, 1200);
    await wait(900); if (!alive()) return;

    // Najpierw definicja i punkty za litery, potem odznaki: od najczęstszej do najrzadszej
    var ptsEl = document.getElementById('sc-pts'), nEl = document.getElementById('sc-n'), total = e.lv || 0;
    var def = document.getElementById('def'); def.classList.remove('later'); def.classList.add('pop');
    countTo(ptsEl, 0, total, 500);
    await wait(900); if (!alive()) return;
    var list = document.getElementById('blist');
    var order = e.b.slice().reverse();
    for (var j = 0; j < order.length; j++) {
      var bid = order[j], bt = tierOf(bid), tn = tierNum(bt);
      list.insertAdjacentHTML('beforeend', badgeHTML(bid, (tn >= 3 ? 'pop big' : 'pop'), e.nw && e.nw.indexOf(bid) >= 0));
      var el = list.lastElementChild;
      var r = el.getBoundingClientRect();
      if (r.bottom > innerHeight - 80) window.scrollBy({ top: r.bottom - innerHeight + 100, behavior: 'smooth' });
      await wait(60); if (!alive()) return;
      var ic = center(el.querySelector('.ic'));
      FX.burst(ic[0], ic[1], [TIER_HEX[bt.cls], '#ffffff'], tn >= 4 ? 50 : tn >= 3 ? 34 : 14, tn >= 3 ? 6 : 4);
      FX.sound.badge(tn);
      var from = total; total += pts(bid);
      countTo(ptsEl, from, total, 300); ptsEl.classList.remove('bump'); void ptsEl.offsetWidth; ptsEl.classList.add('bump');
      nEl.textContent = j + 1;
      await wait(tn >= 5 ? 1000 : tn >= 4 ? 800 : tn >= 3 ? 600 : 340); if (!alive()) return;
    }
    await wait(300); if (!alive()) return;
    window.scrollTo({ top: 0, behavior: 'smooth' });
    [].forEach.call(document.querySelectorAll('.later'), function (x) { x.classList.remove('later'); x.classList.add('pop'); });
    var sk = document.getElementById('skip'); if (sk) sk.remove();
    V.anim = false; run = 0;
    var hd = document.querySelector('.head'); if (hd) { hd.outerHTML = header(); }
  }

  function skip() {
    if (!V.anim) return;
    run = 0; V.anim = false;
    render();
  }

  /* ---------- Widoki ---------- */
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function pct(p) { var v = p * 100; return String(v >= 1 ? Math.floor(v * 10) / 10 : Math.floor(v * 100) / 100).replace('.', ','); }
  function num(n) { return n.toLocaleString('pl-PL'); }
  /* Polska odmiana po liczebniku: 1 słowo, 2 słowa, 5 słów */
  function pl(n, one, few, many) {
    if (n === 1) return one;
    var d = n % 10, h = n % 100;
    return d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many;
  }
  function plural(n, one, few, many) { return n + ' ' + pl(n, one, few, many); }
  function oneIn(id) { var p = prob(id); return p > 0.25 ? Math.round(p * 100) + '% losowań' : '1 na ' + num(Math.round(1 / p)) + ' losowań'; }
  function iconHTML(b) { return b.tile ? '<span class="mt">' + esc(b.tile) + '</span>' : b.icon; }

  /* Rzadkość odznaki w gwiazdkach: pospolita 1 … mityczna 6 */
  function bstars(t) { return new Array(7 - B.BADGE_TIERS.indexOf(t)).join('★'); }
  function badgeHTML(id, cls, isNew) {
    var b = BY_ID[id], t = tierOf(id);
    return '<div class="badge ' + t.cls + (cls ? ' ' + cls : '') + '">' + (isNew ? '<span class="new">NOWA!</span>' : '') + '<div class="ic">' + iconHTML(b) + '</div><div class="tx"><b>' + esc(b.name) + '</b><span class="mute sm">' + esc(b.desc) + ' · ' + oneIn(id) + '</span></div>' +
      '<div class="pt">+' + pts(id) + '<small class="rtag ' + t.cls + '">' + t.name + '</small><span class="bst">' + bstars(t) + '</span></div></div>';
  }

  /* Rozmiar płytek dla n liter: jeden rząd, jeśli się mieszczą, w przeciwnym razie dwa równe rzędy */
  function tileStyle(n) {
    var gap = n > 10 ? 3 : 4, avail = Math.min(560, innerWidth) - 32 - 38;
    var per = n, s = Math.floor((avail - (n - 1) * gap) / n);
    if (s < 22) { per = Math.ceil(n / 2); s = Math.floor((avail - (per - 1) * gap) / per); }
    if (s < 18) { per = Math.ceil(n / 3); s = Math.floor((avail - (per - 1) * gap) / per); }
    s = Math.min(50, s);
    return '--s:' + s + 'px;--g:' + gap + 'px;max-width:' + (per * s + (per - 1) * gap) + 'px;margin-left:auto;margin-right:auto';
  }
  function tileLayout(box, n) { box.setAttribute('style', tileStyle(n)); }
  function tileInner(c) { return esc(c); }
  function tilesHTML(w, spinning) {
    if (spinning) return '<div class="tiles" id="tiles" style="' + tileStyle(1) + '"><div class="tile spin in">?</div></div>';
    var h = '<div class="tiles" id="tiles" style="' + tileStyle(w.length) + '">';
    for (var i = 0; i < w.length; i++) h += '<div class="tile">' + tileInner(w[i]) + '</div>';
    return h + '</div>';
  }

  /* Karta ze znaczeniem: części mowy, definicje, frazeologia, homofony, pochodzenie */
  var ETY_NAME = {}; B.BADGES.forEach(function (b) { if (b.id.indexOf('ety_') === 0) ETY_NAME[b.id.slice(4)] = b.name.toLowerCase(); });
  function defHTML(e, cls) {
    var w = e.w, x = e.x || { m: [] };
    var syl = B.syllables(w), vw = B.vowels(w), cons = B.consonants(w);
    var h = '<div class="card def' + (cls ? ' ' + cls : '') + '" id="def"><div class="facts">' +
      '<span><b>' + plural(syl, 'sylaba', 'sylaby', 'sylab') + '</b></span>' +
      '<span><b>' + vw + '</b> ' + pl(vw, 'samogłoska', 'samogłoski', 'samogłosek') + '</span>' +
      '<span><b>' + cons + '</b> ' + pl(cons, 'spółgłoska', 'spółgłoski', 'spółgłosek') + '</span>' +
      '<span>🎯 <b>' + B.value(w) + '</b> pkt za litery</span>' +
      '<span>🌍 tłumaczenia na <b>' + (x.tr || 0) + '</b> ' + pl(x.tr || 0, 'język', 'języki', 'języków') + '</span></div>';
    x.m.forEach(function (g) {
      h += '<div class="pos">' + esc(g.p) + '</div><ol>';
      g.d.forEach(function (d) { h += '<li>' + (d[0].length ? '<i>' + esc(d[0].join(' ')) + '</i>' : '') + esc(d[1]) + '</li>'; });
      h += '</ol>';
    });
    var ex = '';
    if (x.fr) ex += '<div><span class="k">🗣️ Frazeologia:</span> ' + x.fr.map(function (f) { return '„' + esc(f) + '”'; }).join(' · ') + '</div>';
    if (x.hom) ex += '<div><span class="k">👂 Brzmi jak:</span> ' + x.hom.map(esc).join(', ') + '</div>';
    if (x.ety) ex += '<div><span class="k">🌍 Pochodzenie:</span> ' + x.ety.map(function (l) { return esc(ETY_NAME[l] || l); }).join(', ') + '</div>';
    ex += '<div><a href="https://pl.wiktionary.org/wiki/' + encodeURIComponent(w) + '" target="_blank" rel="noopener">📖 Pełne hasło w Wikisłowniku</a></div>';
    return h + '<div class="ex">' + ex + '</div>' + (e.i != null ? voteHTML(w) : '') + '</div>';
  }

  /* ---------- Głosowanie i ranking (wymaga serwera: Cloudflare Pages Functions + D1) ---------- */
  var tally = {};
  function voteHTML(w) {
    if (!VOTING) return '';
    var my = S.votes[w] || 0, t = tally[w];
    return '<div class="vote" id="vote"><span>Podoba ci się to słowo?</span>' +
      '<button class="vb' + (my === 1 ? ' on' : '') + '" data-a="up" aria-label="Podoba mi się">👍 <b>' + (t ? t.up : '·') + '</b></button>' +
      '<button class="vb' + (my === -1 ? ' on' : '') + '" data-a="down" aria-label="Nie podoba mi się">👎 <b>' + (t ? t.down : '·') + '</b></button></div>';
  }
  function refreshVote(w) { var el = document.getElementById('vote'); if (el) el.outerHTML = voteHTML(w); }
  function loadTally(w) {
    if (!VOTING) return;
    fetch('api/word?w=' + encodeURIComponent(w)).then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (t) { tally[w] = t; refreshVote(w); }).catch(function () {});
  }
  function vote(dir) {
    var e = todayEntry(); if (!e || e.i == null) return;
    var w = e.w, prev = S.votes[w] || 0, v = prev === dir ? 0 : dir;
    var t = tally[w] || { up: 0, down: 0 };
    if (prev === 1) t.up--; if (prev === -1) t.down--; if (v === 1) t.up++; if (v === -1) t.down++;
    tally[w] = { up: Math.max(0, t.up), down: Math.max(0, t.down) };
    if (v) S.votes[w] = v; else delete S.votes[w];
    save(); refreshVote(w);
    fetch('api/vote', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ w: w, i: e.i, v: v, id: S.id }) })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (t2) { tally[w] = t2; V.top = null; refreshVote(w); })
      .catch(function () {
        if (prev) S.votes[w] = prev; else delete S.votes[w];
        save(); delete tally[w]; refreshVote(w); loadTally(w);
        toast('Nie udało się zapisać głosu. Spróbuj za chwilę.');
      });
  }
  function rankView() {
    var h = '<h1>Ranking słów</h1><p class="sub">Słowa, które gracze lubią najbardziej i najmniej. Głosuj kciukiem pod swoim słowem dnia.</p>';
    h += '<div class="seg"><button data-a="rank-best"' + (V.rank === 'best' ? ' class="on"' : '') + '>👍 Ulubione</button><button data-a="rank-worst"' + (V.rank === 'worst' ? ' class="on"' : '') + '>👎 Najmniej lubiane</button></div>';
    var list = V.top && V.top[V.rank];
    if (!list) { loadTop(); return h + '<div class="load">Wczytuję ranking…</div>'; }
    if (list === 'err') return h + '<div class="card mute">Ranking jest dostępny tylko na stronie gry (potrzebuje połączenia z serwerem).</div>';
    if (!list.length) return h + '<div class="card mute">Nikt jeszcze nie głosował. Bądź pierwszy!</div>';
    h += '<div class="card">' + list.map(function (r, k) {
      var mine = S.votes[r.w];
      return '<div class="hist"><div><span class="rk">' + (k + 1) + '.</span> <b>' + esc(r.w) + '</b>' + (mine ? ' <span class="mute sm">(' + (mine > 0 ? 'twój 👍' : 'twój 👎') + ')</span>' : '') + '</div>' +
        '<div class="r"><b>' + (r.up - r.down > 0 ? '+' : '') + (r.up - r.down) + '</b><div class="mute">👍 ' + r.up + ' · 👎 ' + r.down + '</div></div></div>';
    }).join('') + '</div>';
    return h;
  }
  function loadTop() {
    var which = V.rank;
    V.top = V.top || {};
    if (V.top[which + '_loading']) return;
    V.top[which + '_loading'] = 1;
    fetch('api/top?o=' + which).then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (d) { V.top[which] = d.words; }).catch(function () { V.top[which] = 'err'; })
      .then(function () { delete V.top[which + '_loading']; if (V.tab === 'rank') render(); });
  }

  var GRADE_HEX = ['#9aa0b5', '#4ea8ff', '#b76bff', '#ffcf4a', '#ff6bd5', '#ff7a3d', '#ffffff'];
  function gradeColor(g) { return GRADE_HEX[g]; }
  /* W trakcie losowania nagłówek nie może zdradzić dzisiejszego wyniku */
  function shownHist() { var t = today(); return V.anim ? S.hist.filter(function (x) { return DEMO ? x !== V.cur : x.d !== t; }) : S.hist; }
  function collected() { var got = {}; shownHist().forEach(function (x) { x.b.forEach(function (id) { got[id] = 1; }); }); return Object.keys(got).length; }
  function header() {
    return '<div class="head"><h1 class="logo">Los<span>łownik</span></h1><div class="chips">' + (DEMO ? '<span class="chip" title="Tryb bez limitu: osobny zapis, prawdziwa gra bez zmian">∞</span>' : '') +
      '<span class="chip" title="Dni z rzędu">🔥 ' + (V.anim ? Math.max(0, streak() - 1) : streak()) + '</span><span class="chip" title="Zebrane odznaki">💎 ' + collected() + '</span>' +
      '<button class="ib" data-a="mute" aria-label="' + (S.mute ? 'Włącz dźwięk' : 'Wycisz') + '">' + (S.mute ? '🔇' : '🔊') + '</button></div></div>';
  }
  /* Szanse wprost z progów rang */
  function ratesHTML() {
    var T = B.WORD_TIERS, out = [];
    for (var i = 0; i < T.length && T[i].g >= 3; i++) {
      var hi = i ? T[i - 1].min : 1, r = (hi - T[i].min) * 100;
      out.unshift('<span><b class="gmini gr' + T[i].g + '">' + T[i].grade + '</b> ' + String(Math.round(r * 10) / 10).replace('.', ',') + '%</span>');
    }
    return '<div class="rates">' + out.join('') + '</div>';
  }

  function todayView() {
    var e = todayEntry(), h = header();
    if (!e) {
      h += '<div class="banner"><div class="sparkles"></div><div class="bn-top"><span class="pill">✦ Słowo dnia</span><span class="day">Dzień #' + dayNo(today()) + '</span></div>';
      h += '<div class="bn-q">?</div><div class="bn-title">Wylosuj polskie słowo.<br>Poznaj jego tajemnice.</div>' + ratesHTML();
      h += '<button class="roll" data-a="roll"><span>✦ Losuj ×1</span></button><div class="free">' + (DEMO ? '∞ tryb bez limitu · osobny zapis, prawdziwa gra bez zmian' : '1 darmowe losowanie dziennie · nowe o północy') + '</div></div>';
      return h + statsHTML();
    }
    var a = !!V.anim, wt = B.wordTier(e.p);
    if (a) {
      h += '<div class="card stage rolling" id="stage"><div class="rays" id="rays"></div>' + tilesHTML(e.w, true) + '<div id="sgrade" class="sgrade"></div><div class="tier hide ' + wt.cls + '" id="tier">' + wt.name + '</div>';
    } else {
      h += '<div class="card stage glow ' + wt.cls + ' gcard gr' + wt.g + '" id="stage"><div class="rays' + (wt.g >= 2 ? ' on' : '') + (wt.g >= 4 ? ' rb' : '') + '" id="rays" style="--rc:' + gradeColor(wt.g) + '"></div>' + tilesHTML(e.w, false);
      h += '<div id="sgrade" class="sgrade">' + gradeHTML(wt, wt.g + 1) + '</div><div class="tier ' + wt.cls + '" id="tier">' + wt.name + '</div>';
    }
    h += '<div class="score"><div><b id="sc-pts">' + (a ? 0 : e.s) + '</b><span>punktów</span></div><div><b id="sc-p">' + (a ? '0%' : pct(e.p) + '%') + '</b><span>słów pokonanych</span></div><div><b id="sc-n">' + (a ? 0 : e.b.length) + '</b><span>odznak</span></div></div>';
    if (a) h += '<div class="skip" id="skip">Dotknij, aby pominąć</div>';
    h += '</div>' + defHTML(e, a ? 'later' : '');
    h += '<div id="blist">' + (a ? '' : e.b.map(function (id) { return badgeHTML(id, '', e.nw && e.nw.indexOf(id) >= 0); }).join('')) + '</div>';
    var L = a ? ' later' : '';
    h += '<div class="row' + L + '"><button class="btn" data-a="share">📋 Kopiuj wynik</button></div>';
    h += DEMO ? '<button class="roll' + L + '" data-a="roll"><span>✦ Losuj jeszcze raz</span></button>'
      : '<button class="roll used' + L + '" disabled><span>Następne losowanie za <b id="cd">' + countdown() + '</b></span></button>';
    return h + '<div class="' + L + '">' + statsHTML() + '</div>';
  }

  function statsHTML() {
    var got = {}; S.hist.forEach(function (x) { x.b.forEach(function (id) { got[id] = 1; }); });
    return '<h2>Twoje statystyki</h2><div class="stats"><div><b>' + streak() + '</b><span>dni z rzędu 🔥</span></div><div><b>' + S.hist.length + '</b><span>wylosowanych słów</span></div><div><b>' + Object.keys(got).length + '/' + earnable.length + '</b><span>odznak</span></div></div>';
  }

  var BIG = { grammar: 1, origin: 1, popularity: 1, phrase: 1, register: 1, spelling: 1, tiles: 1 };
  function collectionView() {
    var cnt = {}; S.hist.forEach(function (x) { x.b.forEach(function (id) { cnt[id] = (cnt[id] || 0) + 1; }); });
    var total = earnable.filter(function (b) { return cnt[b.id]; }).length;
    var h = '<h1>Kolekcja</h1><p class="sub">Zebrano ' + total + ' z ' + earnable.length + ' odznak.</p>';
    B.GROUPS.forEach(function (g) {
      var list = earnable.filter(function (b) { return b.group === g.id; });
      if (BIG[g.id] || g.id === 'parts') list.sort(function (a, b) { return prob(b.id) - prob(a.id); });
      var have = list.filter(function (b) { return cnt[b.id]; }).length;
      h += '<h2>' + g.name + '<small>' + have + '/' + list.length + '</small></h2><div class="grid' + (BIG[g.id] ? '' : ' small') + '">';
      h += list.map(function (b) {
        var t = tierOf(b.id), c = cnt[b.id];
        var ic = c ? iconHTML(b) : (b.tile ? '<span class="mt">' + esc(b.tile) + '</span>' : '🔒');
        return '<div class="cb ' + t.cls + (c ? '' : ' lock') + '">' + (c > 1 ? '<span class="dup">×' + c + '</span>' : '') + '<div class="ic">' + ic + '</div><b>' + (c || b.tile ? esc(b.name) : '???') + '</b>' + (BIG[g.id] ? '<div class="d">' + esc(b.desc) + '</div>' : '') + '<div class="bst">' + bstars(t) + '</div><div class="n">' + t.name + ' · ' + oneIn(b.id) + '</div></div>';
      }).join('');
      h += '</div>';
    });
    return h;
  }

  function historyView() {
    var h = '<h1>Historia</h1>';
    if (!S.hist.length) return h + '<p class="sub">Jeszcze nic tu nie ma. Wylosuj pierwsze słowo w zakładce Dziś.</p>';
    var best = S.hist.reduce(function (a, b) { return b.s > a.s ? b : a; });
    var bt = B.wordTier(best.p);
    h += '<p class="sub">Najdłuższa seria: ' + plural(bestStreak(), 'dzień', 'dni', 'dni') + ' · najlepsze słowo: <b class="' + bt.cls + '">' + esc(best.w) + '</b> (' + best.s + ' pkt)</p><div class="card">';
    h += S.hist.slice().reverse().map(function (e) {
      var t = B.wordTier(e.p);
      var first = e.x && e.x.m[0] ? e.x.m[0].p.split(',')[0] : '';
      var icons = e.b.filter(function (id) { return BY_ID[id] && !BY_ID[id].tile; }).slice(0, 6).map(function (id) { return BY_ID[id].icon; }).join(' ');
      return '<div class="hist"><div><b>' + esc(e.w) + '</b>' + (first ? ' <span class="mute sm">' + esc(first) + '</span>' : '') + '<div class="mute sm">#' + dayNo(e.d) + ' · ' + fmtDate(e.d) + ' · ' + plural(e.b.length, 'odznaka', 'odznaki', 'odznak') + (icons ? ' · ' + icons : '') + '</div></div><div class="r"><span class="gmini gr' + t.g + '">' + t.grade + '</span><div class="mute">' + t.name + ' · ' + e.s + ' pkt</div></div></div>';
    }).join('');
    return h + '</div>';
  }

  function rulesView() {
    var h = '<h1>Jak grać</h1><div class="card"><p style="margin-top:0">Masz <b>jedno losowanie dziennie</b>. Gra wybiera losowe słowo spośród ' + num(stats.words) + ' polskich słów z Wikisłownika i pokazuje, co znaczy, a potem sprawdza jego cechy: jaką jest częścią mowy, skąd pochodzi, ile ma sylab, czy kryje ortograficzne pułapki, czy występuje w przysłowiach i tak dalej.</p>';
    h += '<p>Za każdą cechę dostajesz <b>odznakę</b>. Im rzadsza odznaka, tym więcej punktów: 10 punktów za każde dwukrotne zmniejszenie szans. Rzadkość to szansa, że odznaka wypadnie w losowaniu.</p><p><b>Popularne słowa losują się rzadziej.</b> Dziwne i zapomniane słowa (jak „gżegżółka” czy „łabęć”) wypadają najczęściej, a słowa znane każdemu (jak „woda” czy „kot”) nawet kilka razy rzadziej. Dlatego za popularne słowo dostajesz odznakę popularności, a jego pozostałe odznaki są warte więcej. Do tego dochodzą <b>punkty za litery</b>, jak w grach słownych z płytkami: od 1 punktu za A czy O do 9 za Ź.</p>';
    h += '<p style="margin-bottom:0">Suma punktów wyznacza <b>rangę</b> słowa: jaka część losowań daje niższy wynik. Losuj dzień po dniu, żeby budować serię, i zbieraj całą kolekcję.</p></div>';
    h += '<h2>Rangi słów</h2><div class="card legend">';
    var prev = 1;
    h += B.WORD_TIERS.map(function (t) {
      var lo = Math.max(0, t.min), txt = t.min < 0 ? 'najsłabsze ' + pct(prev) + '%' : 'lepsze niż ' + pct(lo) + '% losowań';
      prev = lo; return '<div><b><span class="gmini gr' + t.g + '">' + t.grade + '</span> ' + t.name + ' <span class="mute sm">' + new Array(t.g + 2).join('★') + '</span></b><span class="mute">' + txt + '</span></div>';
    }).join('');
    h += '</div><h2>Rzadkość odznak</h2><div class="card legend">';
    var lab = ['rzadziej niż 1 na 6600 losowań', '1 na 1700 do 6600', '1 na 500 do 1700', '1 na 100 do 500', '1 na 10 do 100', 'częściej niż 1 na 10'];
    h += B.BADGE_TIERS.map(function (t, i) { return '<div><b class="' + t.cls + '">' + t.name + '</b><span class="mute">' + lab[i] + '</span></div>'; }).join('');
    h += '</div><h2>Punkty za litery</h2><div class="card legend">';
    var byVal = {}; Object.keys(B.VAL).forEach(function (c) { (byVal[B.VAL[c]] = byVal[B.VAL[c]] || []).push(c.toUpperCase()); });
    h += Object.keys(byVal).map(Number).sort(function (a, b) { return a - b; }).map(function (v) { return '<div><b>' + v + ' pkt</b><span class="mute">' + byVal[v].join(' ') + '</span></div>'; }).join('');
    h += '</div><p class="mute sm">Słowa i definicje pochodzą z <a href="https://pl.wiktionary.org/" target="_blank" rel="noopener">Wikisłownika</a> (licencja <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.pl" target="_blank" rel="noopener">CC BY-SA 4.0</a>), skrócone i uproszczone na potrzeby gry. Twój postęp zapisuje się tylko na tym urządzeniu.' + (VOTING ? ' Gdy zagłosujesz na słowo, serwer gry zapisuje tylko słowo, głos i losowy identyfikator tego urządzenia, żeby każdy mógł zagłosować raz.' : '') + '</p>';
    return h;
  }

  function countdown() {
    var n = new Date(), m = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1), s = Math.max(0, Math.floor((m - n) / 1000));
    return pad(Math.floor(s / 3600)) + ':' + pad(Math.floor(s / 60) % 60) + ':' + pad(s % 60);
  }

  /* Pierwsza prawdziwa definicja do udostępnienia: pomija odsyłacze typu „od czasownika: …” i przycina długie */
  function shareDef(e) {
    var all = e.x && e.x.m ? [].concat.apply([], e.x.m.map(function (g) { return g.d; })) : [];
    var ref = /^(od |zob\.|zdrobn\.|zgrub\.|aspekt |forma |rzeczownik od|przymiotnik od|przysłówek od|imiesłów)|\bos\.,|, od \S+$/i;
    var d = all.find(function (d) { return d[1] && !ref.test(d[1]); });
    if (!d) return '';
    var s = d[1].trim().replace(/^ob\.\s*/, '');
    if (s.length > 140) s = s.slice(0, 140).replace(/[\s,;:–-]+\S*$/, '') + '…';
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  function shareText(e) {
    var t = B.wordTier(e.p);
    var stars = new Array(t.g + 2).join('★') + new Array(7 - t.g).join('☆');
    var pos = e.x && e.x.m[0] ? e.x.m[0].p.split(',')[0] : '';
    var lines = [
      '🎲 Losłownik #' + dayNo(e.d),
      '',
      new Array(e.w.length + 1).join(t.emoji) + '  ' + e.w.toUpperCase() + (pos ? ' (' + pos + ')' : ''),
      stars + '  ' + t.grade + ' · ' + t.name,
      ''
    ];
    var def = shareDef(e);
    if (def) lines.push('📖 ' + def, '');
    e.b.slice(0, 3).forEach(function (id) { var b = BY_ID[id]; lines.push((b.tile ? '🏷️' : b.icon) + ' ' + b.name); });
    if (e.b.length > 3) lines.push('➕ jeszcze ' + (e.b.length - 3));
    if (e.b.length) lines.push('');
    lines.push('⭐ ' + e.s + ' pkt · lepsze niż ' + pct(e.p) + '% słów');
    var k = streak(); if (k > 1) lines.push('🔥 ' + plural(k, 'dzień', 'dni', 'dni') + ' z rzędu');
    lines.push('', 'Wylosuj swoje 👉 ' + GAME_URL);
    return lines.join('\n');
  }
  // Zawsze kopiuje do schowka (bez systemowego menu udostępniania), żeby wynik dało się wkleić wszędzie.
  function share() {
    var txt = shareText(todayEntry());
    copyText(txt).then(function () { toast('✅ Skopiowano, wklej gdzie chcesz'); }, function () { prompt('Skopiuj swój wynik:', txt); });
  }
  function copyText(txt) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(txt).catch(function () { return legacyCopy(txt); });
    return legacyCopy(txt);
  }
  function legacyCopy(txt) {
    var ta = document.createElement('textarea'); ta.value = txt; ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, txt.length);
    var ok = false; try { ok = document.execCommand('copy'); } catch (err) {}
    ta.remove();
    return ok ? Promise.resolve() : Promise.reject();
  }
  function toast(msg) {
    var d = document.createElement('div'); d.className = 'toast'; d.textContent = msg; document.body.appendChild(d);
    setTimeout(function () { d.remove(); }, 2200);
  }

  var TABS = [['today', '🎲', 'Dziś']].concat(VOTING ? [['rank', '🏆', 'Ranking']] : [], [['col', '🏅', 'Kolekcja'], ['hist', '📜', 'Historia'], ['rules', '❔', 'Jak grać']]);
  /* Stopka z profilami autora: mała i przygaszona, na dole każdej zakładki */
  var ICO = {
    ig: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>',
    tt: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16.5 3c.4 2.3 1.9 3.8 4.2 4v3.2c-1.6 0-3-.5-4.2-1.3v6.4a6 6 0 1 1-6-6c.3 0 .7 0 1 .1v3.3a2.8 2.8 0 1 0 1.8 2.6V3h3.2z"/></svg>',
    yt: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M22 8.2c-.2-1.6-1-2.6-2.6-2.8C17 5 12 5 12 5s-5 0-7.4.4C3 5.6 2.2 6.6 2 8.2 1.8 9.6 1.8 12 1.8 12s0 2.4.2 3.8c.2 1.6 1 2.6 2.6 2.8C7 19 12 19 12 19s5 0 7.4-.4c1.6-.2 2.4-1.2 2.6-2.8.2-1.4.2-3.8.2-3.8s0-2.4-.2-3.8zM10 15.2V8.8l5.2 3.2-5.2 3.2z"/></svg>'
  };
  var FOOT = '<footer class="foot">' + [
    ['ig', 'https://www.instagram.com/xeros.adrian', 'Instagram'],
    ['tt', 'https://www.tiktok.com/@xeros_z_polski', 'TikTok'],
    ['yt', 'https://www.youtube.com/@XerosPL', 'YouTube']
  ].map(function (s) { return '<a href="' + s[1] + '" target="_blank" rel="noopener" title="' + s[2] + '" aria-label="' + s[2] + '">' + ICO[s[0]] + '</a>'; }).join('') + '</footer>';

  function render() {
    if (!stats) return;
    app.innerHTML = (V.tab === 'today' ? todayView() : V.tab === 'rank' ? rankView() : V.tab === 'col' ? collectionView() : V.tab === 'hist' ? historyView() : rulesView()) + FOOT;
    var te = V.tab === 'today' && todayEntry(); if (te && te.i != null && !tally[te.w]) loadTally(te.w);
    document.getElementById('nav').innerHTML = TABS.map(function (t) {
      return '<button data-tab="' + t[0] + '"' + (V.tab === t[0] ? ' class="on"' : '') + '><i>' + t[1] + '</i>' + t[2] + '</button>';
    }).join('');
  }

  document.addEventListener('click', function (ev) {
    if (V.anim && ev.target.closest('#stage')) { skip(); return; }
    var el = ev.target.closest('[data-a],[data-tab]'); if (!el) return;
    if (el.dataset.tab) { if (V.anim) skip(); V.tab = el.dataset.tab; render(); window.scrollTo(0, 0); return; }
    var a = el.dataset.a;
    if (a === 'roll') roll();
    else if (a === 'share') share();
    else if (a === 'up') vote(1);
    else if (a === 'down') vote(-1);
    else if (a === 'rank-best' || a === 'rank-worst') { V.rank = a.slice(5); if (V.top) { delete V.top[V.rank]; } render(); }
    else if (a === 'mute') { S.mute = !S.mute; save(); FX.sound.setMuted(S.mute); el.textContent = S.mute ? '🔇' : '🔊'; }
  });

  /* Odliczanie i zmiana dnia */
  var shownDay = today();
  setInterval(function () {
    if (today() !== shownDay) { shownDay = today(); if (!V.anim) render(); return; }
    var cd = document.getElementById('cd'); if (cd) cd.textContent = countdown();
  }, 1000);

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () {});
  boot();
})();
