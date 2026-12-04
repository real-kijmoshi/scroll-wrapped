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
- **Ty vs reszta:** anonimowe porównanie z innymi („oglądasz więcej niż 87% osób”), opcjonalne
- **Quizy:** zgadnij liczbę filmów i swojego twórcę nr 1
- **Typ scrollera:** np. „Głodny Leniwiec” albo „Kocia Sowa”
- **Spokojna muzyka i delikatne efekty** syntezowane na żywo w Web Audio (bez plików audio)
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

## TikTok i Instagram razem

Po wczytaniu jednego eksportu można dodać drugi („Dodaj drugi plik”) i wybrać: **Razem**, **Tylko TikTok** albo **Tylko Instagram**. W trybie „Razem”:
- filmy, czas, kalendarz i wiadomości liczone są wspólnie;
- sesje są łączone: przeskok z TikToka na Instagram bez przerwy to jedna sesja;
- twórców z obu aplikacji łączymy po nazwie konta (TikTok z próbki, Instagram dokładnie);
- dochodzi quiz „Gdzie spędzasz więcej czasu?” i slajd „TikTok vs Instagram” z podziałem czasu i złotą godziną każdej aplikacji;
- porównanie z innymi jest wyłączone, bo suma z dwóch aplikacji nie jest porównywalna z wynikami z jednej.

## Jak liczymy czas oglądania

Eksport nie zawiera czasu oglądania, ale ma godzinę każdego filmu. Odstęp między filmem A i następnym filmem B to w przybliżeniu czas oglądania A (maks. 3 min na film). Przerwa dłuższa niż 10 minut zamyka sesję, a ostatni film w sesji dostaje medianę odstępów. Jeśli znaczniki czasu są zbyt zgrubne (np. większość ma tę samą sekundę), wracamy do szacunku ~30 s na film i piszemy o tym na slajdzie.

## Skąd wziąć dane

TikTok → Profil → ☰ → Ustawienia i prywatność → Konto → **Pobierz swoje dane** → format **JSON** → Poproś o dane. Po kilku godzinach albo dniach pobierasz plik i wrzucasz go na stronę.

### Instagram

Instagram → Profil → ☰ → Centrum kont → Twoje informacje i uprawnienia → **Pobierz swoje informacje** → wszystkie informacje, cały okres, format **JSON** → wrzucasz cały .zip bez rozpakowywania. Na stronie startowej jest przełącznik TikTok / Instagram (link bezpośredni: `/#instagram`), ale rodzaj pliku i tak jest rozpoznawany automatycznie.

Na Instagramie twórcy są liczeni **dokładnie i bez serwera**, bo eksport zawiera autora każdej obejrzanej rolki. Dodatkowe slajdy tylko dla Instagrama:
- polubione relacje i u kogo najczęściej;
- reklamy w feedzie, najczęstsi reklamodawcy i obejrzane posty;
- Twoje posty, relacje i rolki oraz odobserwowane konta.

Parser obsługuje starszy (`string_map_data`) i nowszy (`label_values` z zagnieżdżonym `dict`) format eksportu, nie zależy od języka konta, pomija rozmowy grupowe i naprawia polskie znaki zapisane przez Instagram jako latin-1. Instagram trzyma w eksporcie tylko część historii oglądania, więc liczby mogą być niższe niż w rzeczywistości.

## Prywatność i RODO

- Plik z eksportem jest czytany **w przeglądarce** i nie trafia na serwer.
- Funkcje korzystające z serwera (rozpoznawanie twórców, porównanie z innymi) są **dobrowolne i domyślnie wyłączone**. Użytkownik włącza je po wybraniu pliku (zgoda, art. 6 ust. 1 lit. a RODO). Liczbę filmów do rozpoznania wybiera suwakiem (100–3000).
- Brak ciasteczek, analityki i zewnętrznych zasobów: fonty są hostowane lokalnie, a CSP pozwala tylko na `'self'`.
- Porównanie zapisuje tylko liczby i top 5 twórców pod skrótem losowego identyfikatora. Linki do udostępnienia nie zawierają nazwy konta, wiadomości ani wyszukiwań i mają `noindex`.
- **Prawo do usunięcia:** `POST /api/forget` oraz przycisk na stronie `/privacy.html` usuwają dane porównania i linki utworzone w danej przeglądarce.
- **Retencja:** dane porównań są kasowane po `COMPARE_RETENTION_DAYS` (domyślnie 400 dni), linki po `SHARE_RETENTION_DAYS` (domyślnie 365 dni). Sprzątanie działa automatycznie raz na dobę.
- Adresy IP trzymamy tylko w pamięci, do 1 godziny, na potrzeby limitów zapytań.

**Przed publicznym uruchomieniem ustaw `CONTROLLER_NAME` i `CONTACT_EMAIL`.** Polityka prywatności musi podawać administratora danych i kontakt. Bez nich serwer wypisuje ostrzeżenie, a strona oznacza brakujące pola. Polityka jest szablonem przygotowanym w dobrej wierze, a nie poradą prawną. Jeśli serwis ma mieć dużo użytkowników, warto dać ją do przejrzenia prawnikowi.

## API serwera

| Endpoint | Opis |
|---|---|
| `POST /api/oembed` | Proxy do oEmbed TikToka z cache na dysku, kolejką i limitem per IP |
| `POST /api/compare` | Anonimowe porównanie (slajd pojawia się od `MIN_COMPARE` osób w danym roku) |
| `POST /api/share` | Zapisuje podsumowanie (bez nazwy konta), zwraca link `/w/:id` i klucz do usunięcia |
| `POST /api/forget` | Usuwa dane porównania i linki danej przeglądarki (RODO art. 17) |
| `GET /api/health` | Stan serwera |

## Panel administratora

Ustaw `ADMIN_PASSWORD` (długie, losowe hasło) i wejdź na `/admin`. Panel pokazuje anonimowe statystyki z wybranego okresu (dziś, 7 dni, 30 dni, rok):
- unikalnych odwiedzających i wyświetlenia;
- wgrane pliki i konwersję;
- platformę, urządzenia i skąd ludzie przychodzą;
- jak często włączane są opcje i średnią wielkość próbki;
- listę utworzonych linków z możliwością usunięcia.

Celowo **nie pokazuje, kim są użytkownicy**: serwer nie zapisuje adresów IP ani nazw kont. Unikalni odwiedzający są liczeni skrótem z dzienną losową solą trzymaną tylko w pamięci, jak w Plausible. Po 10 błędnych hasłach z jednego IP logowanie jest blokowane na godzinę.

## Konfiguracja

| Zmienna | Domyślnie | Opis |
|---|---|---|
| `PORT` | `3000` | Port HTTP |
| `DATA_DIR` | `./data` | Gdzie zapisywać cache, porównania i linki |
| `MIN_COMPARE` | `20` | Od ilu osób pokazywać „Ty vs reszta” |
| `OEMBED_CONCURRENCY` | `8` | Równoległe zapytania do TikToka |
| `TRUST_PROXY` | (brak) | Ustaw `1` za reverse proxy (IP z `X-Forwarded-For`) |
| `ADMIN_PASSWORD` | (brak) | Hasło do panelu `/admin`. Bez niego panel jest wyłączony (404). |
| `CONTROLLER_NAME` | (brak) | **Wymagane (RODO):** administrator danych w polityce prywatności |
| `CONTACT_EMAIL` | (brak) | **Wymagane (RODO):** kontakt w sprawach danych |
| `COMPARE_RETENTION_DAYS` | `400` | Po ilu dniach kasować dane porównań |
| `SHARE_RETENTION_DAYS` | `365` | Po ilu dniach kasować linki |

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
public/js/instagram.js  parser eksportu Instagrama
public/js/combine.js  łączenie eksportów z TikToka i Instagrama
public/js/zip.js     czytnik .zip bez bibliotek (DecompressionStream, ZIP64)
public/vendor/       JSZip (MIT), tylko awaryjnie dla starych przeglądarek
```

## Licencja

MIT
