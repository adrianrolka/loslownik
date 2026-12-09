/* Odznaki: wspólne dla gry (przeglądarka) i tools/build.js (Node).
   Testy dostają słowo w, dane hasła e (z Wikisłownika) i kontekst x (cały słownik). Liczy je tylko build.js;
   przeglądarka używa tylko nazw, opisów i ikon. */
(function (root) {
  var ALPHA = 'aąbcćdeęfghijklłmnńoóprsśtuwyzźż';
  var VOW = 'aąeęioóuy';
  var DIA = 'ąćęłńóśźż';
  /* Punkty liter jak w polskich grach słownych z płytkami */
  var VAL = { a: 1, e: 1, i: 1, n: 1, o: 1, r: 1, s: 1, w: 1, z: 1, c: 2, d: 2, k: 2, l: 2, m: 2, p: 2, t: 2, y: 2,
    b: 3, g: 3, h: 3, j: 3, 'ł': 3, u: 3, 'ą': 5, 'ę': 5, f: 5, 'ó': 5, 'ś': 5, 'ż': 5, 'ć': 6, 'ń': 7, 'ź': 9 };

  /* Słowa, które nigdy nie są losowane: obelgi rasowe, których Wikisłownik nie oznacza jako obraźliwe.
     Wulgaryzmy są w grze; obraźliwe znaczenia o grupach ludzi wycina tools/build.js. */
  var BLOCK = /^(murzyn|czarnuch|negr|żydek|żydziak|ciapat)/;

  function isV(c) { return VOW.indexOf(c) >= 0; }
  function rev(w) { return w.split('').reverse().join(''); }
  function sortKey(w) { return w.split('').sort().join(''); }
  function count(w, set) { var n = 0; for (var i = 0; i < w.length; i++) if (set.indexOf(w[i]) >= 0) n++; return n; }
  function maxRun(w, f) { var m = 0, c = 0; for (var i = 0; i < w.length; i++) { c = f(w[i]) ? c + 1 : 0; if (c > m) m = c; } return m; }
  function maxSame(w) { var c = {}, m = 0; for (var i = 0; i < w.length; i++) { c[w[i]] = (c[w[i]] || 0) + 1; if (c[w[i]] > m) m = c[w[i]]; } return m; }
  function ascending(w) { for (var i = 1; i < w.length; i++) if (ALPHA.indexOf(w[i]) < ALPHA.indexOf(w[i - 1])) return false; return true; }
  function value(w) { var s = 0; for (var i = 0; i < w.length; i++) s += VAL[w[i]] || 0; return s; }
  /* Sylaby: każda samogłoska to jedna sylaba, oprócz „i” między spółgłoską a samogłoską (nie, się, pia-ni-no) */
  function syllables(w) {
    var n = 0;
    for (var i = 0; i < w.length; i++) {
      if (!isV(w[i])) continue;
      if (w[i] === 'i' && i > 0 && i + 1 < w.length && !isV(w[i - 1]) && isV(w[i + 1])) continue;
      n++;
    }
    return n;
  }
  /* Spółgłoski liczone jak głoski w piśmie: dwuznaki (sz, cz, rz, ch, dz, dź, dż) to jedna spółgłoska */
  function consonants(w) { return w.replace(/sz|cz|rz|ch|dz|dź|dż/g, 'X').replace(/[aąeęioóuy]/g, '').length; }

  /* Dane hasła */
  function allPos(e) { var s = []; e.m.forEach(function (g) { s.push(g.p); }); return s; }
  function hasPos(e, re) { return allPos(e).some(function (p) { return re.test(p); }); }
  function quals(e) { var q = {}; e.m.forEach(function (g) { g.d.forEach(function (d) { d[0].forEach(function (k) { q[k.split(' ')[0]] = 1; }); }); }); return q; }
  function hasQ(e, list) { var q = quals(e); for (var i = 0; i < list.length; i++) if (q[list[i] + '.']) return true; return false; }
  function meanings(e) { var n = 0; e.m.forEach(function (g) { n += g.d.length; }); return n; }
  function posKinds(e) {
    var k = {}; allPos(e).forEach(function (p) { k[p.split(/[ ,]/)[0]] = 1; }); return Object.keys(k).length;
  }

  var BADGES = [];
  function add(group, list) { list.forEach(function (b) { b.group = group; BADGES.push(b); }); }

  /* ---------- Gramatyka ---------- */
  add('grammar', [
    { id: 'noun', name: 'Rzeczownik', desc: 'Nazywa osobę, rzecz, zwierzę lub zjawisko: kto? co?', icon: '📦', test: function (w, e) { return hasPos(e, /^rzeczownik/); } },
    { id: 'adj', name: 'Przymiotnik', desc: 'Opisuje cechę: jaki? jaka? jakie?', icon: '🌈', test: function (w, e) { return hasPos(e, /^przymiotnik/); } },
    { id: 'verb', name: 'Czasownik', desc: 'Nazywa czynność lub stan: co robi? co się z nim dzieje?', icon: '🏃', test: function (w, e) { return hasPos(e, /^czasownik/); } },
    { id: 'adv', name: 'Przysłówek', desc: 'Określa czasownik: jak? gdzie? kiedy?', icon: '💨', test: function (w, e) { return hasPos(e, /^przysłówek/); } },
    { id: 'num', name: 'Liczebnik', desc: 'Mówi o liczbie lub kolejności: ile? który?', icon: '🔢', test: function (w, e) { return hasPos(e, /^liczebnik/); } },
    { id: 'pron', name: 'Zaimek', desc: 'Zastępuje inną część mowy: on, tamten, ktoś', icon: '👉', test: function (w, e) { return hasPos(e, /^zaimek/); } },
    { id: 'prep', name: 'Przyimek', desc: 'Łączy się z rzeczownikiem: na, pod, przed', icon: '🔗', test: function (w, e) { return hasPos(e, /^przyimek/); } },
    { id: 'conj', name: 'Spójnik', desc: 'Łączy słowa i zdania: i, ale, więc', icon: '🪢', test: function (w, e) { return hasPos(e, /^spójnik/); } },
    { id: 'part', name: 'Partykuła', desc: 'Dodaje odcień znaczenia: niech, by, właśnie', icon: '✨', test: function (w, e) { return hasPos(e, /^partykuła/); } },
    { id: 'interj', name: 'Wykrzyknik', desc: 'Wyraża emocje lub naśladuje dźwięki: ach! bęc!', icon: '❗', test: function (w, e) { return hasPos(e, /^wykrzyknik/); } },
    { id: 'g_mos', name: 'Męskoosobowy', desc: 'Rzeczownik rodzaju męskoosobowego (ci dobrzy …)', icon: '🧔', test: function (w, e) { return hasPos(e, /rodzaj męskoosobowy/); } },
    { id: 'g_mzw', name: 'Męskozwierzęcy', desc: 'Rzeczownik rodzaju męskozwierzęcego (widzę tego …)', icon: '🐕', test: function (w, e) { return hasPos(e, /rodzaj męskozwierzęcy/); } },
    { id: 'g_mrz', name: 'Męskorzeczowy', desc: 'Rzeczownik rodzaju męskorzeczowego (widzę ten …)', icon: '🪑', test: function (w, e) { return hasPos(e, /rodzaj męskorzeczowy/); } },
    { id: 'g_f', name: 'Rodzaj żeński', desc: 'Rzeczownik rodzaju żeńskiego (ta …)', icon: '👩', test: function (w, e) { return hasPos(e, /rodzaj żeński/); } },
    { id: 'g_n', name: 'Rodzaj nijaki', desc: 'Rzeczownik rodzaju nijakiego (to …)', icon: '👶', test: function (w, e) { return hasPos(e, /rodzaj nijaki/); } },
    { id: 'plt', name: 'Tylko mnoga', desc: 'Rzeczownik bez liczby pojedynczej, jak „drzwi” czy „nożyczki”', icon: '👥', test: function (w, e) { return hasPos(e, /^rzeczownik.*liczba mnoga/); } },
    { id: 'perf', name: 'Dokonany', desc: 'Czasownik aspektu dokonanego: co zrobić?', icon: '✅', test: function (w, e) { return hasPos(e, /^czasownik.*(?:^|\s)dokonany/); } },
    { id: 'imperf', name: 'Niedokonany', desc: 'Czasownik aspektu niedokonanego: co robić?', icon: '🔄', test: function (w, e) { return hasPos(e, /^czasownik.*niedokonany/); } },
    { id: 'biasp', name: 'Dwuaspektowy', desc: 'Czasownik dokonany i niedokonany naraz, jak „aresztować”', icon: '☯️', test: function (w, e) { return hasPos(e, /dwuaspektowy/); } },
    { id: 'trans', name: 'Przechodni', desc: 'Czasownik, który łączy się z dopełnieniem w bierniku: kogo? co?', icon: '➡️', test: function (w, e) { return hasPos(e, /^czasownik przechodni/); } },
    { id: 'ndecl', name: 'Nieodmienne', desc: 'Nie odmienia się przez przypadki', icon: '🧊', test: function (w, e) { return !!e.ndecl && !hasPos(e, /^(przyimek|spójnik|partykuła|wykrzyknik)/); } },
    { id: 'verbal', name: 'Odczasownikowy', desc: 'Rzeczownik utworzony od czasownika, jak „bieganie”', icon: '⚙️', test: function (w, e) { return e.m.some(function (g) { return g.d.some(function (d) { return /^od czasownika:/.test(d[1]); }); }); } },
    { id: 'dimin', name: 'Zdrobnienie', desc: 'Forma zdrobniała, jak „kotek” od „kot”', icon: '🧸', test: function (w, e) { return hasQ(e, ['zdrobn']); } },
    { id: 'augm', name: 'Zgrubienie', desc: 'Forma zgrubiała, jak „kocisko” od „kot”', icon: '🐘', test: function (w, e) { return hasQ(e, ['zgrub']); } },
    { id: 'multipos', name: 'Wiele twarzy', desc: 'Bywa dwiema lub więcej częściami mowy', icon: '🎭', test: function (w, e) { return posKinds(e) >= 2; } },
    { id: 'multimeaning', name: 'Wieloznaczne', desc: '4 do 7 różnych znaczeń', icon: '🔮', test: function (w, e) { var n = meanings(e); return n >= 4 && n < 8; } },
    { id: 'polysemy', name: 'Słownikowy olbrzym', desc: '8 lub więcej znaczeń', icon: '📖', test: function (w, e) { return meanings(e) >= 8; } }
  ]);

  /* ---------- Pochodzenie ---------- */
  var ETY = [
    ['łac', 'Z łaciny', 'Pochodzi z łaciny', '🦅'], ['gr', 'Z greki', 'Pochodzi z greki', '🏛️'], ['niem', 'Z niemieckiego', 'Pochodzi z języka niemieckiego', '🇩🇪'],
    ['franc', 'Z francuskiego', 'Pochodzi z języka francuskiego', '🇫🇷'], ['ang', 'Z angielskiego', 'Pochodzi z języka angielskiego', '🇬🇧'],
    ['wł', 'Z włoskiego', 'Pochodzi z języka włoskiego', '🇮🇹'], ['ros', 'Z rosyjskiego', 'Pochodzi z języka rosyjskiego', '🇷🇺'],
    ['czes', 'Z czeskiego', 'Pochodzi z języka czeskiego', '🇨🇿'], ['ukr', 'Z ukraińskiego', 'Pochodzi z języka ukraińskiego', '🇺🇦'],
    ['białor', 'Z białoruskiego', 'Pochodzi z języka białoruskiego', '🇧🇾'], ['hiszp', 'Z hiszpańskiego', 'Pochodzi z języka hiszpańskiego', '🇪🇸'],
    ['port', 'Z portugalskiego', 'Pochodzi z języka portugalskiego', '🇵🇹'], ['niderl', 'Z niderlandzkiego', 'Pochodzi z języka niderlandzkiego', '🇳🇱'],
    ['węg', 'Z węgierskiego', 'Pochodzi z języka węgierskiego', '🇭🇺'], ['tur', 'Z tureckiego', 'Pochodzi z tureckiego lub osmańskiego', '🇹🇷'],
    ['arab', 'Z arabskiego', 'Pochodzi z języka arabskiego', '🌙'], ['pers', 'Z perskiego', 'Pochodzi z języka perskiego', '🧞'],
    ['hebr', 'Z hebrajskiego', 'Pochodzi z języka hebrajskiego', '🕎'], ['jid', 'Z jidysz', 'Pochodzi z jidysz', '🎻'],
    ['sanskr', 'Z sanskrytu', 'Pochodzi z sanskrytu', '🕉️'], ['jap', 'Z japońskiego', 'Pochodzi z języka japońskiego', '🇯🇵'],
    ['chiń', 'Z chińskiego', 'Pochodzi z języka chińskiego', '🇨🇳'], ['prasł', 'Prasłowiańskie', 'Sięga czasów prasłowiańskich', '🌲'],
    ['praie', 'Praindoeuropejskie', 'Sięga języka praindoeuropejskiego', '🗿']
  ];
  add('origin', ETY.map(function (x) {
    return { id: 'ety_' + x[0], name: x[1], desc: x[2], icon: x[3], test: function (w, e) { return !!e.ety && e.ety.indexOf(x[0]) >= 0; } };
  }).concat([
    { id: 'native', name: 'Rodzime słowotwórstwo', desc: 'Utworzone od innego polskiego słowa', icon: '🌱', test: function (w, e) { return !!e.nat; } },
    { id: 'loanword', name: 'Obieżyświat', desc: 'Przywędrowało z dwóch lub więcej języków', icon: '🧳', test: function (w, e) { return !!e.ety && e.ety.filter(function (l) { return l !== 'prasł' && l !== 'praie'; }).length >= 2; } }
  ]));

  /* ---------- Rejestr i dziedzina ---------- */
  var QUAL = [
    ['pot', ['pot'], 'Potoczne', 'Używane w mowie potocznej', '🗨️'], ['daw', ['daw'], 'Dawne', 'Znaczenie dawne', '📜'],
    ['przest', ['przest'], 'Przestarzałe', 'Wychodzi z użycia', '🕰️'], ['ksiazk', ['książk'], 'Książkowe', 'Używane głównie w tekstach pisanych', '📚'],
    ['zart', ['żart'], 'Żartobliwe', 'Używane żartobliwie', '😄'], ['slang', ['slang', 'środ'], 'Slang', 'Slang lub żargon jakiegoś środowiska', '🗯️'],
    ['mlodz', ['młodz', 'uczn'], 'Slang młodzieżowy', 'Z języka młodzieży i uczniów', '🛹'], ['wiez', ['więz'], 'Grypsera', 'Z gwary więziennej', '⛓️'],
    ['wulg', ['wulg'], 'Wulgaryzm', 'Słowo lub znaczenie wulgarne, nie przy babci', '🤬'], ['obelga', ['obraź', 'obraźl'], 'Obelga', 'Używane, żeby kogoś obrazić', '💢'],
    ['neol', ['neol'], 'Neologizm', 'Nowe słowo, niedawno w polszczyźnie', '🆕'], ['archaizm', ['daw', 'przest', 'stpol', 'śrpol'], 'Archaizm', 'Słowo lub znaczenie dawne, przestarzałe albo staropolskie', '🪶'],
    ['gwara', ['gw', 'reg', 'gwara'], 'Gwarowe', 'Z gwary lub regionalizm', '🏡'], ['przen', ['przen'], 'Przenośnia', 'Ma znaczenie przenośne', '🎈'],
    ['rzad', ['rzad'], 'Rzadkie', 'Rzadko używane', '🦄'], ['stpol', ['stpol', 'śrpol'], 'Staropolskie', 'Z języka staropolskiego', '🏰'],
    ['pieszcz', ['pieszcz'], 'Pieszczotliwe', 'Używane pieszczotliwie', '🥰'], ['iron', ['iron'], 'Ironiczne', 'Używane ironicznie', '🙃'],
    ['med', ['med', 'farm', 'anat', 'fizj'], 'Medycyna', 'Termin z medycyny lub anatomii', '🩺'], ['bot', ['bot', 'ogrod'], 'Botanika', 'Ze świata roślin', '🌿'],
    ['zool', ['zool', 'zootechn'], 'Zoologia', 'Ze świata zwierząt', '🐾'], ['ornit', ['ornit'], 'Ornitologia', 'O ptakach', '🐦'],
    ['ent', ['ent'], 'Entomologia', 'O owadach', '🐞'], ['icht', ['icht'], 'Ichtiologia', 'O rybach', '🐟'],
    ['kulin', ['kulin', 'spoż'], 'Kuchnia', 'Z kuchni i spożywki', '🍲'], ['muz', ['muz'], 'Muzyka', 'Termin muzyczny', '🎵'],
    ['chem', ['chem', 'biochem'], 'Chemia', 'Termin chemiczny', '⚗️'], ['fiz', ['fiz'], 'Fizyka', 'Termin z fizyki', '⚛️'],
    ['mat', ['mat', 'geom'], 'Matematyka', 'Termin matematyczny', '➗'], ['sport', ['sport'], 'Sport', 'Ze świata sportu', '⚽'],
    ['wojsk', ['wojsk'], 'Wojsko', 'Termin wojskowy', '🎖️'], ['polit', ['polit', 'adm'], 'Polityka', 'Z polityki i administracji', '🗳️'],
    ['inform', ['inform'], 'Informatyka', 'Termin informatyczny', '💻'], ['praw', ['praw'], 'Prawo', 'Termin prawniczy', '⚖️'],
    ['rel', ['rel', 'kośc'], 'Religia', 'Z religii lub Kościoła', '🙏'], ['hist', ['hist'], 'Historia', 'Termin historyczny', '🏺'],
    ['techn', ['techn', 'rzem', 'włók'], 'Technika', 'Z techniki lub rzemiosła', '⚙️'], ['geol', ['geol', 'miner'], 'Geologia', 'O skałach i minerałach', '🪨'],
    ['archit', ['archit', 'bud'], 'Architektura', 'Z architektury i budownictwa', '🏗️'], ['roln', ['roln'], 'Rolnictwo', 'Z rolnictwa', '🚜'],
    ['zegl', ['żegl'], 'Żegluga', 'Z żeglarstwa i morza', '⛵'], ['ekon', ['ekon', 'hand'], 'Ekonomia', 'Z ekonomii i handlu', '💰'],
    ['filoz', ['filoz'], 'Filozofia', 'Termin filozoficzny', '🤔'], ['mot', ['mot'], 'Motoryzacja', 'Ze świata samochodów', '🚗'],
    ['geogr', ['geogr', 'meteorol'], 'Geografia', 'Z geografii i pogody', '🗺️'], ['low', ['łow'], 'Łowiectwo', 'Z gwary myśliwskiej', '🏹'],
    ['astr', ['astr'], 'Astronomia', 'O kosmosie', '🪐'], ['film', ['film', 'teatr'], 'Film i teatr', 'Ze sceny i ekranu', '🎬'],
    ['szt', ['szt'], 'Sztuka', 'Ze sztuk pięknych', '🎨'], ['psych', ['psych'], 'Psychologia', 'Termin psychologiczny', '🧠'],
    ['jez', ['jęz'], 'Językoznawstwo', 'Termin językoznawczy', '🔤'], ['biol', ['biol'], 'Biologia', 'Termin biologiczny', '🧬'],
    ['karc', ['karc'], 'Karty', 'Z gier karcianych', '🃏'], ['liter', ['liter'], 'Literatura', 'Termin literacki', '✒️'],
    ['kraw', ['kraw', 'kosmet'], 'Moda', 'Z krawiectwa i kosmetyki', '👗']
  ];
  add('register', QUAL.map(function (x) {
    return { id: 'q_' + x[0], name: x[2], desc: x[3], icon: x[4], test: function (w, e) { return hasQ(e, x[1]); } };
  }));

  /* ---------- Frazeologia i znaczenia ---------- */
  add('phrase', [
    { id: 'idiom', name: 'Frazeologizm', desc: 'Występuje w 1 do 4 związkach frazeologicznych', icon: '🗣️', test: function (w, e) { return !!e.fr && e.fr.length < 5; } },
    { id: 'idioms', name: 'Złota myśl', desc: 'Występuje w 5 do 14 związkach frazeologicznych', icon: '💡', test: function (w, e) { return !!e.fr && e.fr.length >= 5 && e.fr.length < 15; } },
    { id: 'idiomstar', name: 'Gwiazda frazeologii', desc: 'Występuje w 15 lub więcej związkach frazeologicznych', icon: '🌟', test: function (w, e) { return !!e.fr && e.fr.length >= 15; } },
    { id: 'proverb', name: 'Przysłowiowe', desc: 'Bohater polskich przysłów', icon: '🦉', test: function (w, e) { return !!e.prov; } },
    { id: 'homophone', name: 'Homofon', desc: 'Brzmi tak samo jak inne słowo, choć pisze się inaczej (kot / kod)', icon: '👂', test: function (w, e) { return !!e.hom && e.hom.length > 0; } },
    { id: 'antonym', name: 'Ma przeciwieństwo', desc: 'Ma antonim, czyli słowo o przeciwnym znaczeniu', icon: '↔️', test: function (w, e) { return !!e.ant; } },
    { id: 'synonyms', name: 'Bogactwo synonimów', desc: 'Ma 8 lub więcej synonimów', icon: '🎁', test: function (w, e) { return (e.syn || 0) >= 8; } }
  ]);

  /* ---------- Pisownia i brzmienie ---------- */
  add('spelling', [
    { id: 'o_kreska', name: 'Ó kreskowane', desc: 'Zawiera „ó”', icon: '✏️', test: function (w) { return w.indexOf('ó') >= 0; } },
    { id: 'rz', name: 'Rz', desc: 'Zawiera dwuznak „rz”', icon: '🌀', test: function (w) { return w.indexOf('rz') >= 0; } },
    { id: 'zkropka', name: 'Ż z kropką', desc: 'Zawiera „ż”', icon: '🔘', test: function (w) { return w.indexOf('ż') >= 0; } },
    { id: 'ch', name: 'Ch', desc: 'Zawiera dwuznak „ch”', icon: '🌬️', test: function (w) { return w.indexOf('ch') >= 0; } },
    { id: 'h', name: 'Samotne H', desc: 'Zawiera „h”, które nie jest częścią „ch”', icon: '🪶', test: function (w) { return /(^|[^c])h/.test(w); } },
    { id: 'ortho', name: 'Ortograficzny tor przeszkód', desc: 'Zawiera trzy z pięciu pułapek: ó, rz, ż, ch, h', icon: '🚧', test: function (w) {
      return [/ó/, /rz/, /ż/, /ch/, /(^|[^c])h/].filter(function (r) { return r.test(w); }).length >= 3; } },
    { id: 'ogonki', name: 'Dwa ogonki', desc: 'Zawiera i „ą”, i „ę”', icon: '🦆', test: function (w) { return w.indexOf('ą') >= 0 && w.indexOf('ę') >= 0; } },
    { id: 'nodia', name: 'Bez ogonków', desc: 'Żadnej polskiej litery (ą, ć, ę, ł, ń, ó, ś, ź, ż)', icon: '🔤', test: function (w) { return count(w, DIA) === 0; } },
    { id: 'dia3', name: 'Diakrytyczny zawrót głowy', desc: '3 lub 4 polskie litery ze znakami (ą, ć, ę, ł, ń, ó, ś, ź, ż)', icon: '💫', test: function (w) { var n = count(w, DIA); return n >= 3 && n < 5; } },
    { id: 'dia5', name: 'Polszczyzna pełną gębą', desc: '5 lub więcej polskich liter ze znakami', icon: '🇵🇱', test: function (w) { return count(w, DIA) >= 5; } },
    { id: 'szcz', name: 'Szczebrzeszyn', desc: 'Zawiera „szcz”', icon: '🪗', test: function (w) { return w.indexOf('szcz') >= 0; } },
    { id: 'cluster', name: 'Gąszcz spółgłosek', desc: '4 litery spółgłoskowe z rzędu', icon: '🌳', test: function (w) { return maxRun(w, function (c) { return !isV(c); }) === 4; } },
    { id: 'twister', name: 'Łamaniec językowy', desc: '5 lub więcej liter spółgłoskowych z rzędu, jak w „chrząszcz”', icon: '👅', test: function (w) { return maxRun(w, function (c) { return !isV(c); }) >= 5; } },
    { id: 'vowelrun', name: 'Samogłoskowy ciąg', desc: '3 lub więcej samogłosek z rzędu', icon: '🎶', test: function (w) { return maxRun(w, isV) >= 3; } },
    { id: 'melodic', name: 'Śpiewne', desc: '5+ liter, z czego co najmniej połowa to samogłoski', icon: '🎤', test: function (w) { return w.length >= 5 && count(w, VOW) * 2 >= w.length; } },
    { id: 'hard', name: 'Twardy orzech', desc: '7+ liter, a samogłosek najwyżej co czwarta', icon: '🥜', test: function (w) { return w.length >= 7 && count(w, VOW) * 4 <= w.length; } },
    { id: 'palindrome', name: 'Palindrom', desc: 'Czytany wspak brzmi tak samo, jak „kajak”', icon: '🛶', test: function (w) { return w.length >= 3 && w === rev(w); } },
    { id: 'mirror', name: 'Lustro', desc: 'Czytany wspak daje inne słowo, jak „kit” i „tik”', icon: '🪞', test: function (w, e, x) { var r = rev(w); return r !== w && x.has(r); } },
    { id: 'anagram', name: 'Anagram', desc: 'Z jego liter da się ułożyć inne słowo', icon: '🔀', test: function (w, e, x) { var n = x.anagrams(w); return n > 1 && n < 4; } },
    { id: 'anagrammaster', name: 'Mistrz anagramów', desc: 'Z jego liter da się ułożyć co najmniej 3 inne słowa', icon: '🎲', test: function (w, e, x) { return x.anagrams(w) >= 4; } },
    { id: 'matryoshka', name: 'Matrioszka', desc: 'Ukrywa w środku inne słowo z 6+ liter (nie na początku)', icon: '🪆', test: function (w, e, x) {
      for (var L = w.length - 1; L >= 6; L--) for (var i = 1; i + L <= w.length; i++) if (x.has(w.substr(i, L))) return true;
      return false; } },
    { id: 'twoinone', name: 'Dwa w jednym', desc: 'Dzieli się na dwa słowa po 4+ litery, jak „samo + chód”', icon: '🧬', test: function (w, e, x) {
      for (var i = 4; i <= w.length - 4; i++) if (x.has(w.slice(0, i)) && x.has(w.slice(i))) return true; return false; } },
    { id: 'twins', name: 'Bliźniaki', desc: 'Ta sama litera dwa razy z rzędu', icon: '👯', test: function (w) { return /(.)\1/.test(w); } },
    { id: 'stubborn', name: 'Uparta litera', desc: 'Jedna litera występuje 4 razy lub więcej', icon: '🔂', test: function (w) { return maxSame(w) >= 4; } },
    { id: 'isogram', name: 'Bez powtórzeń', desc: '9+ liter i żadna się nie powtarza', icon: '❄️', test: function (w) { return w.length >= 9 && new Set(w).size === w.length; } },
    { id: 'abc', name: 'Alfabetycznie', desc: '4+ liter ułożonych w kolejności alfabetu', icon: '📈', test: function (w) { return w.length >= 4 && ascending(w); } },
    { id: 'bookends', name: 'Klamra', desc: 'Zaczyna się i kończy tą samą literą', icon: '📚', test: function (w) { return w.length > 1 && w[0] === w[w.length - 1]; } }
  ]);

  /* ---------- Punkty literowe ---------- */
  add('tiles', [
    { id: 'v_gold', name: 'Złota litera Ź', desc: 'Zawiera „ź”, najcenniejszą płytkę (9 pkt)', icon: '🥇', test: function (w) { return w.indexOf('ź') >= 0; } },
    { id: 'v_n', name: 'Srebrne Ń', desc: 'Zawiera „ń” (7 pkt)', icon: '🥈', test: function (w) { return w.indexOf('ń') >= 0; } },
    { id: 'v_c', name: 'Brązowe Ć', desc: 'Zawiera „ć” (6 pkt)', icon: '🥉', test: function (w) { return w.indexOf('ć') >= 0; } },
    { id: 'ones', name: 'Same jedynki', desc: '5+ liter i każda warta 1 punkt (a, e, i, n, o, r, s, w, z)', icon: '1️⃣', test: function (w) { return w.length >= 5 && /^[aeinorswz]+$/.test(w); } },
    { id: 'v_25', name: 'Cenne słowo', desc: 'Litery warte 25 do 34 punktów', icon: '💰', test: function (w) { var v = value(w); return v >= 25 && v < 35; } },
    { id: 'v_35', name: 'Skarbiec', desc: 'Litery warte 35 do 49 punktów', icon: '🏦', test: function (w) { var v = value(w); return v >= 35 && v < 50; } },
    { id: 'v_50', name: 'Złoty strzał', desc: 'Litery warte 50 punktów lub więcej', icon: '👑', test: function (w) { return value(w) >= 50; } }
  ]);

  /* ---------- Popularność ----------
     Miarą jest liczba języków, na które Wikisłownik tłumaczy słowo (woda: 246, kot: 111, kukiriniarz: 0).
     Im słowo popularniejsze, tym rzadziej się losuje (waga w), a odznaka za nie jest warta więcej punktów. */
  var POP = [
    { min: 0, w: 1 }, { min: 1, w: 0.8 }, { min: 5, w: 0.55 },
    { min: 15, w: 0.35, id: 'pop_known' }, { min: 30, w: 0.2, id: 'pop_popular' }, { min: 60, w: 0.12, id: 'pop_core' }
  ];
  function popLevel(tr) { var l = 0; for (var i = 0; i < POP.length; i++) if ((tr || 0) >= POP[i].min) l = i; return l; }
  add('popularity', [
    { id: 'pop_known', name: 'Znane słowo', desc: 'Przetłumaczone na 15–29 języków, więc losuje się rzadziej', icon: '📣', test: function (w, e) { return popLevel(e.tr) === 3; } },
    { id: 'pop_popular', name: 'Popularne', desc: 'Przetłumaczone na 30–59 języków: losuje się kilka razy rzadziej niż dziwolągi', icon: '🏆', test: function (w, e) { return popLevel(e.tr) === 4; } },
    { id: 'pop_core', name: 'Podstawa języka', desc: 'Przetłumaczone na 60+ języków, jak „woda” czy „kot”: najrzadsze losowanie', icon: '🗝️', test: function (w, e) { return popLevel(e.tr) === 5; } }
  ]);

  /* ---------- Rodziny: sylaby, przedrostki i przyrostki ---------- */
  var SYL = ['', 'Jedna sylaba', 'Dwie sylaby', 'Trzy sylaby', 'Cztery sylaby', 'Pięć sylab', 'Sześć sylab', 'Siedem sylab', 'Osiem sylab', 'Dziewięć+ sylab'];
  for (var s = 1; s <= 9; s++) (function (s) {
    BADGES.push({ id: 'syl_' + s, group: 'syllables', name: SYL[s], desc: s === 9 ? '9 sylab lub więcej' : 'Dokładnie ' + s + ' ' + (s === 1 ? 'sylaba' : s < 5 ? 'sylaby' : 'sylab'), tile: s === 9 ? '9+' : String(s),
      test: function (w) { var n = syllables(w); return s === 9 ? n >= 9 : n === s; } });
  })(s);
  ['nie', 'prze', 'przy', 'wy', 'za', 'roz', 'od', 'po', 'na', 'do', 'pod', 'nad', 'przed', 'współ', 'bez', 'anty', 'super', 'mikro', 'samo', 'arcy'].forEach(function (p) {
    BADGES.push({ id: 'pre_' + p, group: 'parts', name: p.charAt(0).toUpperCase() + p.slice(1) + '-', desc: 'Zaczyna się od „' + p + '-”', tile: p + '-',
      test: function (w) { return w.length >= p.length + 3 && w.slice(0, p.length) === p; } });
  });
  ['ość', 'anie', 'enie', 'cie', 'arz', 'nik', 'ka', 'ek', 'isko', 'stwo', 'owy', 'ski', 'cki', 'ować', 'ić', 'ać', 'eć', 'nąć', 'izm', 'acja', 'ista', 'ówka', 'alny', 'uszek'].forEach(function (x) {
    BADGES.push({ id: 'suf_' + x, group: 'parts', name: '-' + x, desc: 'Kończy się na „-' + x + '”', tile: '-' + x,
      test: function (w) { return w.length >= x.length + 3 && w.slice(-x.length) === x; } });
  });

  var GROUPS = [
    { id: 'grammar', name: 'Gramatyka' },
    { id: 'origin', name: 'Pochodzenie' },
    { id: 'popularity', name: 'Popularność' },
    { id: 'phrase', name: 'Frazeologia i znaczenia' },
    { id: 'register', name: 'Rejestr i dziedzina' },
    { id: 'spelling', name: 'Pisownia i brzmienie' },
    { id: 'tiles', name: 'Punkty literowe' },
    { id: 'syllables', name: 'Sylaby' },
    { id: 'parts', name: 'Przedrostki i przyrostki' }
  ];

  /* Rzadkość odznaki: jaka część słów ją ma */
  var BADGE_TIERS = [
    { max: 1.5e-4, name: 'Mityczna', cls: 't6' },
    { max: 6e-4, name: 'Legendarna', cls: 't5' },
    { max: 2e-3, name: 'Epicka', cls: 't4' },
    { max: 1e-2, name: 'Rzadka', cls: 't3' },
    { max: 1e-1, name: 'Niepospolita', cls: 't2' },
    { max: 2, name: 'Pospolita', cls: 't1' }
  ];
  /* Ranga słowa: jaką część słów pokonuje */
  var WORD_TIERS = [
    { min: 0.995, name: 'Mityczne', cls: 't6', emoji: '🟥', grade: 'EX', g: 6 },
    { min: 0.97, name: 'Legendarne', cls: 't5', emoji: '🟧', grade: 'LR', g: 5 },
    { min: 0.9, name: 'Epickie', cls: 't4', emoji: '🟪', grade: 'UR', g: 4 },
    { min: 0.75, name: 'Rzadkie', cls: 't3', emoji: '🟦', grade: 'SSR', g: 3 },
    { min: 0.5, name: 'Niepospolite', cls: 't2', emoji: '🟩', grade: 'SR', g: 2 },
    { min: 0.3, name: 'Pospolite', cls: 't1', emoji: '⬜', grade: 'R', g: 1 },
    { min: -1, name: 'Szaraczek', cls: 't0', emoji: '🟫', grade: 'N', g: 0 }
  ];

  function badgeTier(p) { for (var i = 0; i < BADGE_TIERS.length; i++) if (p <= BADGE_TIERS[i].max) return BADGE_TIERS[i]; }
  function wordTier(beat) { for (var i = 0; i < WORD_TIERS.length; i++) if (beat >= WORD_TIERS[i].min) return WORD_TIERS[i]; }
  /* Punkty: 10 za każde dwukrotne zmniejszenie szans */
  function points(p) { return Math.max(1, Math.round(-Math.log2(p) * 10)); }

  function analyze(w, e, ctx) {
    return BADGES.filter(function (b) { return b.test(w, e, ctx); }).map(function (b) { return b.id; });
  }

  var api = { POP: POP, popLevel: popLevel, BLOCK: BLOCK, BADGES: BADGES, GROUPS: GROUPS, BADGE_TIERS: BADGE_TIERS, WORD_TIERS: WORD_TIERS, ALPHA: ALPHA, VAL: VAL,
    analyze: analyze, sortKey: sortKey, badgeTier: badgeTier, wordTier: wordTier, points: points,
    value: value, syllables: syllables, consonants: consonants, vowels: function (w) { return count(w, VOW); } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Badges = api;
})(this);
