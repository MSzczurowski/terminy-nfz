# Terminy NFZ — wyszukiwarka kolejek, mapa placówek i asystent wizyt

Aplikacja przeglądarkowa hostowana na **GitHub Pages**, która łączy się bezpośrednio z oficjalnym otwartym API Narodowego Funduszu Zdrowia (`https://api.nfz.gov.pl/app-itl-api`, wersja `1.3`).

## Główne funkcje

- **Wyszukiwarka na żywo z API NFZ v1.3:** podpowiedzi ze słowników `/benefits`, `/localities` i `/providers`, szybkie skróty najczęstszych świadczeń, filtrowanie po województwie, trybie ze skierowania (*stabilny / pilny*), świadczeniach dla dzieci oraz dodatkowych polach (świadczeniodawca, ulica).
- **Interaktywna mapa placówek (Leaflet + OpenStreetMap):** kolorowe pinezki według czasu oczekiwania, sortowanie po odległości od Twojej lokalizacji GPS (liczone w 100% lokalnie w przeglądarce) oraz dwukierunkowa synchronizacja z listą kart.
- **Pełne szczegóły placówki:** statystyki NFZ (liczba osób w kolejce, przyjęci w ostatnim miesiącu, średni czas oczekiwania / pierwszy wolny termin), udogodnienia (parking, winda, podjazd, toaleta dla OzN), inne lokalizacje świadczeniodawcy (`/many-places/{id}`) oraz bezpośredni link do wyznaczenia trasy i połączenia telefonicznego.
- **Obserwowane wyszukiwania i ulubione placówki (`localStorage`):** jednoklikowe sprawdzanie zmian terminów (`↓ szybciej / ↑ dłużej`), udostępnianie filtrów w linku URL oraz eksport/import kopii zapasowej JSON.
- **Asystent umawiania wizyty:** checklista przed telefonem do rejestracji, lokalny schowek na kod e-Skierowania, gotowy skrypt rozmowy, tracker statusów i notatek z połączeń oraz eksport umówionej wizyty do kalendarza (`.ics`).
- **Automatyczny monitoring w GitHub Actions:** codzienny cron (`nfz-monitor.yml`) sprawdza kryteria z `monitor.config.json`, generuje raport w `MONITOR_REPORT.md` i `public/data/latest-report.json` oraz otwiera **GitHub Issue** z powiadomieniem, gdy pojawi się krótszy termin.

## Uruchomienie lokalne

```bash
npm install
npm run dev
```

Sprawdzenie monitora lokalnie:

```bash
npm run monitor
```

## Wdrożenie na GitHub Pages (krok po kroku)

1. Utwórz nowe repozytorium na swoim koncie GitHub i wypchnij ten projekt na gałąź `main`:
   ```bash
   git remote add origin https://github.com/<TWOJ-LOGIN>/<NAZWA-REPO>.git
   git push -u origin main
   ```
2. W repozytorium na GitHub przejdź do **Settings → Pages** i w polu **Source** wybierz **GitHub Actions**.
3. Workflow `.github/workflows/deploy.yml` automatycznie zbuduje projekt i opublikuje stronę pod adresem `https://<TWOJ-LOGIN>.github.io/<NAZWA-REPO>/`.
4. Aby dostawać powiadomienia e-mail o szybszych terminach, edytuj `monitor.config.json` (możesz użyć kreatora w zakładce **Alerty GitHub** w aplikacji) i włącz obserwowanie repozytorium (**Watch → All Activity** lub **Participating**).

> **Uwaga:** Dane o kolejkach mają charakter informacyjny i pochodzą ze sprawozdawczości placówek przekazywanej do NFZ. Przed wizytą zawsze potwierdź aktualny termin telefonicznie w rejestracji.
