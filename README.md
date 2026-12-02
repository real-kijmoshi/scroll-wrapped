# Scroll Wrapped ✦

**Twój rok na TikToku w stylu Spotify Wrapped.** Wrzucasz eksport danych z TikToka i dostajesz pionowy feed slajdów z muzyką, quizami, konfetti i kartą do wrzucenia na story.

![Scroll Wrapped](public/og.png)

> Nieoficjalny projekt fanowski. Niezwiązany z TikTok ani ByteDance.

## Co jest w środku

- **Twórca nr 1 i top 5:** kogo oglądasz najwięcej (nawet jeśli tego konta nie obserwujesz)
- **Tematy roku:** procent jedzenia, memów, siłowni, gamingu… plus hasztagi
- **TikTokowy BFF:** komu wysyłasz najwięcej filmików i kto pisze więcej
- **Czas oglądania z sesji:** liczony z odstępów między kolejnymi filmami, a nie ze sztywnego szacunku. Do tego najdłuższa sesja, średnia sesja i ile sekund średnio dajesz jednemu filmowi.
- **Złota godzina, rekordowy dzień, najdłuższa seria, miesiące, dni tygodnia**
- **Ty vs reszta:** anonimowe porównanie z innymi („oglądasz więcej niż 87% osób”)
- **Quizy:** zgadnij liczbę filmów i swojego twórcę nr 1
- **Typ scrollera:** np. „Głodny Leniwiec” albo „Kocia Sowa”
- **Muzyka i efekty dźwiękowe** syntezowane na żywo w Web Audio (bez plików audio). Energia muzyki rośnie razem z liczbami.
- **Przewijanie jak na FYP:** przeciągnij w górę albo w dół, kółko myszy, strzałki, tapnięcie, przytrzymaj = pauza, `M` = wycisz
- **Karta PNG 1080×1920** i **publiczny link** do podsumowania

## Uruchomienie

```bash
npm start        # albo: node server.js (Node 18+, zero zależności)
# → http://localhost:3000
```

Docker:

```bash
docker build -t scroll-wrapped .
docker run -p 3000:3000 -v scroll-data:/data scroll-wrapped
```

Działa na każdym hostingu Node (Render, Railway, Fly.io, VPS). Za reverse proxy ustaw `TRUST_PROXY=1`.

## Jak liczymy czas oglądania

Eksport nie zawiera czasu oglądania, ale ma godzinę każdego filmu. Odstęp między filmem A i następnym filmem B to w przybliżeniu czas oglądania A (maks. 3 min na film). Przerwa dłuższa niż 10 minut zamyka sesję, a ostatni film w sesji dostaje medianę odstępów. Jeśli znaczniki czasu są zbyt zgrubne (np. większość ma tę samą sekundę), wracamy do szacunku ~30 s na film i piszemy o tym na slajdzie.

## Skąd wziąć dane

TikTok → Profil → ☰ → Ustawienia i prywatność → Konto → **Pobierz swoje dane** → format **JSON** → Poproś o dane. Po kilku godzinach albo dniach pobierasz plik i wrzucasz go na stronę.

### Instagram Reels (beta)

Instagram → Profil → ☰ → Centrum kont → Twoje informacje i uprawnienia → **Pobierz swoje informacje** → format **JSON** → wrzucasz cały .zip. Instagram podaje autora każdego obejrzanego filmu, więc twórcy są liczeni dokładnie, bez zapytań do zewnętrznych serwisów. Parser nie zależy od języka eksportu i naprawia polskie znaki zapisane przez Instagram jako latin-1. Obsługa jest w wersji beta, bo format eksportu Instagrama często się zmienia.

## Prywatność

- Plik jest czytany i liczony **w przeglądarce**. Nie trafia na serwer.
- Do rozpoznania twórców serwer pyta publiczne oEmbed TikToka o **losową próbkę numerów filmów** (do ok. 400). Można to wyłączyć.
- Porównanie z innymi zapisuje **tylko liczby** (filmy, polubienia, komentarze, wyszukiwania, seria, godzina, temat, top 5 twórców), pod losowym anonimowym tokenem. Można to wyłączyć.
- Link do udostępnienia zawiera samo podsumowanie, **bez wiadomości, osób z czatów i wyszukiwań**.

## API serwera

| Endpoint | Opis |
|---|---|
| `POST /api/oembed` | Proxy do oEmbed TikToka z cache na dysku, kolejką i limitem per IP |
| `POST /api/compare` | Anonimowe porównanie (slajd pojawia się od `MIN_COMPARE` osób w danym roku) |
| `POST /api/share` | Zapisuje podsumowanie, zwraca link `/w/:id` |
| `GET /api/health` | Stan serwera |

## Konfiguracja

| Zmienna | Domyślnie | Opis |
|---|---|---|
| `PORT` | `3000` | Port HTTP |
| `DATA_DIR` | `./data` | Gdzie zapisywać cache, porównania i linki |
| `MIN_COMPARE` | `20` | Od ilu osób pokazywać „Ty vs reszta” |
| `OEMBED_CONCURRENCY` | `8` | Równoległe zapytania do TikToka |
| `TRUST_PROXY` | (brak) | Ustaw `1` za reverse proxy (IP z `X-Forwarded-For`) |

## Struktura

```
server.js            serwer HTTP (statyczne pliki + API), bez zależności
public/index.html    strona startowa i odtwarzacz
public/css/style.css
public/js/core.js    parser eksportu, statystyki, typ scrollera
public/js/slides.js  treść slajdów
public/js/player.js  pionowy feed, gesty, przejścia
public/js/audio.js   muzyka i efekty dźwiękowe (Web Audio)
public/js/fx.js      konfetti, animowane tła, kinetyczna typografia
public/js/net.js     twórcy (oEmbed), porównanie, linki
public/js/card.js    karta PNG do udostępnienia
public/js/instagram.js  parser eksportu Instagrama (beta)
public/js/zip.js     czytnik .zip bez bibliotek (DecompressionStream, ZIP64)
public/vendor/       JSZip (MIT), tylko awaryjnie dla starych przeglądarek
```

## Licencja

MIT
