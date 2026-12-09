# Losłownik

Mała gra na co dzień (PWA do zainstalowania). Raz dziennie losujesz polskie słowo, poznajesz jego znaczenie,
a gra przyznaje odznaki za jego cechy: część mowy i rodzaj, pochodzenie (z łaciny, z niemieckiego…), dziedzinę
i rejestr (potoczne, dawne, zoologia…), frazeologię i przysłowia, homofony, pułapki ortograficzne (ó, rz, ż, ch, h),
sylaby i więcej. Rzadsze odznaki są warte więcej punktów, do tego dochodzą punkty za litery jak w grach słownych
z płytkami. Suma wyznacza rangę słowa, od *Szaraczka* do *Mitycznego*.

Popularne słowa losują się rzadziej. Miarą popularności jest liczba języków, na które Wikisłownik tłumaczy słowo
(woda: 246, kot: 111, kukiriniarz: 0). Wagi poziomów są w `POP` w `badges.js`, a rzadkość odznak i rozkład wyników
liczone są według szansy wylosowania, więc za popularne słowo dostaje się więcej punktów.

## Pliki
- `index.html`: układ i style
- `app.js`: logika gry (losowanie, kolekcja, historia, udostępnianie)
- `fx.js`: efekty losowania: konfetti, fajerwerki, iskry i dźwięki
- `badges.js`: odznaki, rangi i punkty liter, wspólne dla gry i skryptów
- `stats.json`: rzadkość odznak i rozkład wyników (generowane)
- `d/*.json`: słowa z definicjami i odznakami, po 250 w pliku (generowane); gra pobiera tylko plik z wylosowanym słowem
- `tools/`: skrypty budujące dane z Wikisłownika
- `functions/`: serwerowa część głosowania (Cloudflare Pages Functions + D1)
- `sw.js`, `manifest.webmanifest`, `icons/`: instalacja na telefonie i gra offline

## Budowanie danych
Dane powstają ze zrzutu Wikisłownika. Zrzut i pliki pośrednie trzymaj poza repozytorium (ok. 1,5 GB).
1. Pobierz `plwiktionary-latest-pages-articles.xml.bz2` z https://dumps.wikimedia.org/plwiktionary/latest/ i rozpakuj.
2. `node tools/extract.js plwiktionary.xml pl.jsonl`: wycina polskie hasła (pojedyncze słowa małymi literami).
3. `node tools/parse.js pl.jsonl entries.jsonl`: zamienia wikitekst na definicje, części mowy, etymologię, frazeologię.
4. `node tools/build.js entries.jsonl`: liczy odznaki, zapisuje `stats.json` i `d/`, wypisuje statystyki każdej odznaki.

Po zmianie odznak wystarczy krok 4. Potem podbij `VERSION` w `sw.js` i numer `?v=` przy skryptach w `index.html`.

## Głosowanie i ranking słów
Pod słowem dnia można dać 👍 lub 👎, a zakładka *Ranking* pokazuje ulubione i najmniej lubiane słowa. To jedyna część gry,
która potrzebuje serwera: funkcje w `functions/api/` (Cloudflare Pages Functions) i baza Cloudflare D1. Jedno urządzenie
ma jeden głos na słowo (losowy identyfikator w localStorage), a serwer przyjmuje tylko słowa, które naprawdę są w danych gry.
Tabele tworzą się same przy pierwszym głosie. Bez bazy gra działa normalnie, tylko bez głosowania.

Konfiguracja na Cloudflare (jednorazowo):
1. *Storage & Databases → D1 → Create*: baza o nazwie np. `loslownik`.
2. W projekcie Pages: *Settings → Bindings → Add → D1 database*, nazwa zmiennej `DB`, wybierz tę bazę.
3. W `app.js` ustaw `VOTING = true` (teraz głosowanie jest ukryte) i wypchnij zmianę.
4. Upewnij się, że wdrożenie po podpięciu bazy przeszło (np. *Deployments → Retry deployment*).

Lokalnie z głosowaniem: `npx wrangler pages dev . --d1 DB=loslownik-local`.

## Uruchomienie lokalne
Gra wczytuje dane przez `fetch`, więc otwarcie `index.html` z dysku nie zadziała. Uruchom dowolny serwer statyczny,
np. `npx serve .` albo `python -m http.server`, i otwórz podany adres.

## Dane i licencja
Słowa i definicje pochodzą z [Wikisłownika](https://pl.wiktionary.org/) i są udostępniane na licencji
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.pl). Pliki `d/*.json` i `stats.json` to skrócona
i przetworzona wersja tych danych, na tej samej licencji. Wulgaryzmy są w grze (odznaka *Wulgaryzm*). Pomijane są
tylko znaczenia obraźliwe wobec grup ludzi (narodowości, rasy, religii, orientacji, niepełnosprawności), a słowa, którym
nic nie zostaje, nie są losowane.

Historia i kolekcja zapisują się tylko w przeglądarce (localStorage) na danym urządzeniu. Przy głosowaniu serwer dostaje
tylko słowo, głos i losowy identyfikator urządzenia.
