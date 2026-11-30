import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Database,
  List,
  Map as MapIcon,
  SearchX,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookingAssistantView } from './components/BookingAssistantView';
import { ClinicCard } from './components/ClinicCard';
import { ClinicDetailDrawer } from './components/ClinicDetailDrawer';
import { ClinicMap } from './components/ClinicMap';
import { GithubAlertsView } from './components/GithubAlertsView';
import { Navbar } from './components/Navbar';
import { SearchPanel } from './components/SearchPanel';
import { WatchlistView } from './components/WatchlistView';
import { useLocalStorage } from './hooks/useLocalStorage';
import { useTheme } from './hooks/useTheme';
import { useToast } from './hooks/useToast';
import { fetchQueueById, fetchQueues } from './services/nfzApi';
import type {
  AppTab,
  BookingEntry,
  ChecklistState,
  FavoriteClinic,
  MonitorConfig,
  QueueItem,
  SearchParams,
  SortOption,
  UserLocation,
  ViewMode,
  WatchedSearch,
} from './types/nfz';
import {
  buildSearchLabel,
  computeWaitInfo,
  decodeSearchFromUrl,
  encodeSearchToUrl,
  formatPolishDateTime,
  haversineKm,
  POPULAR_BENEFITS,
  resolvePatientGroup,
  titleCaseMedical,
} from './utils/formatters';

const DEFAULT_SEARCH: SearchParams = {
  benefit: POPULAR_BENEFITS[0].query,
  province: '07',
  locality: '',
  caseType: 1,
  patientGroup: 'adults',
  benefitForChildren: false,
  provider: '',
  street: '',
};

function pickPrimaryQueueItem(items: QueueItem[]): QueueItem | null {
  if (items.length === 0) return null;
  const reliable = items.find((item) => {
    const wait = computeWaitInfo(item);
    return !wait.isUnreliableZero && wait.sortDays < 999999;
  });
  if (reliable) return reliable;
  const nonUnreliable = items.find((item) => !computeWaitInfo(item).isUnreliableZero);
  return nonUnreliable ?? items[0] ?? null;
}

const DEFAULT_CHECKLIST: ChecklistState = {
  checkedIds: [],
  referralCode: '',
  referralInfo: '',
  preferredHours: '',
};

const DEFAULT_MONITOR_CONFIG: MonitorConfig = {
  updatedAt: new Date().toISOString(),
  queries: [
    {
      id: 'rule-endokrynolog-maz',
      name: 'Endokrynolog — Mazowieckie',
      benefit: 'ŚWIADCZENIA Z ZAKRESU ENDOKRYNOLOGII',
      province: '07',
      locality: '',
      caseType: 1,
      benefitForChildren: false,
      maxDaysAlert: 30,
    },
    {
      id: 'rule-rezonans-maz',
      name: 'Rezonans magnetyczny — Mazowieckie',
      benefit: 'REZONANS MAGNETYCZNY',
      province: '07',
      locality: '',
      caseType: 1,
      benefitForChildren: false,
      maxDaysAlert: 21,
    },
  ],
};

export function App() {
  const { preference: themePreference, cycleTheme } = useTheme();
  const { toasts, showToast, dismissToast } = useToast();

  const [activeTab, setActiveTab] = useState<AppTab>('search');

  const [params, setParams] = useState<SearchParams>(() => {
    const fromUrl = decodeSearchFromUrl();
    return fromUrl ? { ...DEFAULT_SEARCH, ...fromUrl } : DEFAULT_SEARCH;
  });

  const [results, setResults] = useState<QueueItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [lastApiUpdate, setLastApiUpdate] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [sortBy, setSortBy] = useState<SortOption>('nfz_order');
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drawerItem, setDrawerItem] = useState<QueueItem | null>(null);

  const [userLocation, setUserLocation] = useState<UserLocation | null>(null);
  const [locating, setLocating] = useState(false);

  // Persisted user data (localStorage)
  const [watchedSearches, setWatchedSearches] = useLocalStorage<WatchedSearch[]>(
    'nfz_watched_searches',
    []
  );
  const [favorites, setFavorites] = useLocalStorage<FavoriteClinic[]>('nfz_favorites', []);
  const [bookings, setBookings] = useLocalStorage<BookingEntry[]>('nfz_bookings', []);
  const [checklist, setChecklist] = useLocalStorage<ChecklistState>(
    'nfz_checklist',
    DEFAULT_CHECKLIST
  );
  const [monitorConfig, setMonitorConfig] = useLocalStorage<MonitorConfig>(
    'nfz_monitor_config',
    DEFAULT_MONITOR_CONFIG
  );
  const [checkingWatchlist, setCheckingWatchlist] = useState(false);

  const activeAbortRef = useRef<AbortController | null>(null);

  const runSearch = useCallback(async (searchParams: SearchParams, targetPage = 1) => {
    activeAbortRef.current?.abort();
    const controller = new AbortController();
    activeAbortRef.current = controller;

    setLoading(true);
    setError(null);
    try {
      const response = await fetchQueues(searchParams, targetPage, 25, controller.signal);
      if (controller.signal.aborted) return;
      const items = response.data ?? [];
      setResults(items);
      setTotalCount(response.meta?.count ?? 0);
      setPage(response.meta?.page ?? targetPage);
      setLastApiUpdate(response.meta?.['date-modified'] ?? new Date().toISOString());
      const firstRegular = items.find((item) => !computeWaitInfo(item).isUnreliableZero);
      setSelectedId(firstRegular?.id ?? items[0]?.id ?? null);
    } catch (err) {
      if (controller.signal.aborted) return;
      const msg =
        err instanceof Error
          ? err.message
          : 'Wystąpił nieoczekiwany błąd podczas łączenia z API NFZ.';
      setError(msg);
      setResults([]);
      setTotalCount(0);
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, []);

  // Initial load on mount
  useEffect(() => {
    const controller = new AbortController();
    fetchQueues(params, 1, 25, controller.signal)
      .then((response) => {
        if (controller.signal.aborted) return;
        const items = response.data ?? [];
        setResults(items);
        setTotalCount(response.meta?.count ?? 0);
        setPage(response.meta?.page ?? 1);
        setLastApiUpdate(response.meta?.['date-modified'] ?? new Date().toISOString());
        const firstRegular = items.find((item) => !computeWaitInfo(item).isUnreliableZero);
        setSelectedId(firstRegular?.id ?? items[0]?.id ?? null);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Wystąpił nieoczekiwany błąd podczas łączenia z API NFZ.'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSearchSubmit = (override?: SearchParams) => {
    const next = override ?? params;
    runSearch(next, 1);
  };

  // Distance map for current page items
  const distanceById = useMemo(() => {
    const map = new Map<string, number | null>();
    for (const item of results) {
      const lat = item.attributes.latitude;
      const lng = item.attributes.longitude;
      if (
        userLocation &&
        typeof lat === 'number' &&
        typeof lng === 'number' &&
        Math.abs(lat) > 0.1
      ) {
        map.set(item.id, haversineKm(userLocation.lat, userLocation.lng, lat, lng));
      } else {
        map.set(item.id, null);
      }
    }
    return map;
  }, [results, userLocation]);

  const sortedResults = useMemo(() => {
    // Domyślnie zachowujemy kolejność z serwera NFZ (dzięki czemu placówki bez publicznej
    // statystyki nie spadają na sam dół), przesuwając na koniec jedynie mylące rekordy „0 dni”
    // przy niepustej kolejce oczekujących.
    if (sortBy === 'nfz_order') {
      const regular: QueueItem[] = [];
      const unreliableZeros: QueueItem[] = [];
      for (const item of results) {
        if (computeWaitInfo(item).isUnreliableZero) {
          unreliableZeros.push(item);
        } else {
          regular.push(item);
        }
      }
      return [...regular, ...unreliableZeros];
    }

    const copy = [...results];
    copy.sort((a, b) => {
      if (sortBy === 'distance_asc') {
        const da = distanceById.get(a.id) ?? Number.POSITIVE_INFINITY;
        const db = distanceById.get(b.id) ?? Number.POSITIVE_INFINITY;
        if (da !== db) return da - db;
      }
      if (sortBy === 'awaiting_asc') {
        const wa = computeWaitInfo(a).awaiting ?? Number.POSITIVE_INFINITY;
        const wb = computeWaitInfo(b).awaiting ?? Number.POSITIVE_INFINITY;
        if (wa !== wb) return wa - wb;
      }
      if (sortBy === 'provider_asc') {
        return a.attributes.provider.localeCompare(b.attributes.provider, 'pl');
      }
      const waitA = computeWaitInfo(a);
      const waitB = computeWaitInfo(b);
      if (waitA.sortDays !== waitB.sortDays) return waitA.sortDays - waitB.sortDays;
      return Number(Boolean(waitA.isUnreliableZero)) - Number(Boolean(waitB.isUnreliableZero));
    });
    return copy;
  }, [results, sortBy, distanceById]);

  const favoriteIds = useMemo(() => new Set(favorites.map((f) => f.id)), [favorites]);
  const bookingQueueIds = useMemo(() => new Set(bookings.map((b) => b.queueId)), [bookings]);

  const handleRequestLocation = () => {
    if (!navigator.geolocation) {
      showToast('Twoja przeglądarka nie obsługuje geolokalizacji.', 'danger');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          label: 'Twoja lokalizacja',
        });
        setSortBy('distance_asc');
        setLocating(false);
        showToast('Posortowano placówki według odległości od Ciebie.', 'success');
      },
      () => {
        setLocating(false);
        showToast(
          'Nie udało się pobrać lokalizacji. Sprawdź uprawnienia w przeglądarce.',
          'danger'
        );
      },
      { enableHighAccuracy: false, timeout: 10000 }
    );
  };

  const handleClearLocation = () => {
    setUserLocation(null);
    if (sortBy === 'distance_asc') setSortBy('nfz_order');
    showToast('Wyłączono sortowanie po odległości.');
  };

  const handleShareUrl = async () => {
    const url = encodeSearchToUrl(params);
    try {
      await navigator.clipboard.writeText(url);
      showToast('Skopiowano link z aktualnymi filtrami wyszukiwania.', 'success');
    } catch {
      window.history.replaceState(null, '', url);
      showToast('Zaktualizowano adres strony — możesz go teraz skopiować.');
    }
  };

  const handleSaveWatch = () => {
    const label = buildSearchLabel(params);
    const key = JSON.stringify(params);
    const exists = watchedSearches.some((w) => JSON.stringify(w.params) === key);
    if (exists) {
      showToast('To wyszukiwanie znajduje się już na liście Obserwowanych.');
      return;
    }

    const bestItem = pickPrimaryQueueItem(results);
    const bestWait = bestItem ? computeWaitInfo(bestItem) : null;
    const snapshot = bestItem
      ? {
          checkedAt: new Date().toISOString(),
          totalCount,
          bestSortDays: bestWait && bestWait.sortDays < 999999 ? bestWait.sortDays : null,
          bestLabel: bestWait ? bestWait.primaryLabel : 'Brak danych',
          bestProvider: bestItem.attributes.provider,
          bestLocality: bestItem.attributes.locality,
        }
      : null;

    const newWatch: WatchedSearch = {
      id: `watch-${Date.now().toString(36)}`,
      label,
      params: { ...params },
      createdAt: new Date().toISOString(),
      latest: snapshot,
      previousBestSortDays: null,
      deltaDays: null,
      history: snapshot ? [snapshot] : [],
    };

    setWatchedSearches((prev) => [newWatch, ...prev]);
    showToast('Dodano wyszukiwanie do Obserwowanych.', 'success');
  };

  const handleToggleFavorite = (item: QueueItem) => {
    const exists = favoriteIds.has(item.id);
    if (exists) {
      setFavorites((prev) => prev.filter((f) => f.id !== item.id));
      showToast('Usunięto placówkę z ulubionych.');
    } else {
      const now = new Date().toISOString();
      const fav: FavoriteClinic = {
        id: item.id,
        savedAt: now,
        lastCheckedAt: now,
        item,
        previousSortDays: null,
        deltaDays: null,
      };
      setFavorites((prev) => [fav, ...prev]);
      showToast('Zapisano placówkę w ulubionych.', 'success');
    }
  };

  const handleStartBooking = (item: QueueItem) => {
    const existing = bookings.find((b) => b.queueId === item.id);
    if (!existing) {
      const entry: BookingEntry = {
        id: `book-${Date.now().toString(36)}`,
        queueId: item.id,
        benefit: item.attributes.benefit,
        provider: item.attributes.provider,
        place: item.attributes.place,
        address: item.attributes.address,
        locality: item.attributes.locality,
        phone: item.attributes.phone,
        caseType: item.attributes.case,
        status: 'to_call',
        appointmentDate: '',
        appointmentTime: '',
        notes: '',
        updatedAt: new Date().toISOString(),
        callLogs: [],
      };
      setBookings((prev) => [entry, ...prev]);
      showToast(
        `Dodano „${titleCaseMedical(item.attributes.provider)}” do Asystenta wizyty.`,
        'success'
      );
    } else {
      showToast('Placówka jest już w Asystencie wizyty — otwieram listę.');
    }
    setDrawerItem(null);
    setActiveTab('assistant');
  };

  const handleCopyPhone = async (phone: string) => {
    try {
      await navigator.clipboard.writeText(phone);
      showToast(`Skopiowano numer: ${phone}`, 'success');
    } catch {
      showToast(`Numer telefonu: ${phone}`);
    }
  };

  const handleCheckAllWatchlist = async () => {
    setCheckingWatchlist(true);
    let improvedCount = 0;

    try {
      // Odśwież obserwowane wyszukiwania
      const updatedWatches: WatchedSearch[] = [];
      for (const watch of watchedSearches) {
        try {
          const res = await fetchQueues(watch.params, 1, 10);
          const bestItem = pickPrimaryQueueItem(res.data);
          const bestWait = bestItem ? computeWaitInfo(bestItem) : null;
          const currentDays =
            bestWait && bestWait.sortDays < 999999 ? bestWait.sortDays : null;
          const prevDays = watch.latest?.bestSortDays ?? null;
          const delta =
            prevDays !== null && currentDays !== null ? currentDays - prevDays : null;
          if (delta !== null && delta < 0) improvedCount += 1;

          const snap = {
            checkedAt: new Date().toISOString(),
            totalCount: res.meta.count,
            bestSortDays: currentDays,
            bestLabel: bestWait ? bestWait.primaryLabel : 'Brak wyników',
            bestProvider: bestItem?.attributes.provider ?? null,
            bestLocality: bestItem?.attributes.locality ?? null,
          };

          updatedWatches.push({
            ...watch,
            previousBestSortDays: prevDays,
            deltaDays: delta,
            latest: snap,
            history: [snap, ...watch.history].slice(0, 10),
          });
        } catch {
          updatedWatches.push(watch);
        }
      }
      setWatchedSearches(updatedWatches);

      // Odśwież ulubione placówki
      const updatedFavs: FavoriteClinic[] = [];
      for (const fav of favorites) {
        const fresh = await fetchQueueById(fav.id);
        if (fresh) {
          const prevDaysRaw = computeWaitInfo(fav.item).sortDays;
          const newDaysRaw = computeWaitInfo(fresh).sortDays;
          const prevDays = prevDaysRaw < 999999 ? prevDaysRaw : null;
          const newDays = newDaysRaw < 999999 ? newDaysRaw : null;
          const delta = prevDays !== null && newDays !== null ? newDays - prevDays : null;
          if (delta !== null && delta < 0) improvedCount += 1;

          updatedFavs.push({
            ...fav,
            item: fresh,
            lastCheckedAt: new Date().toISOString(),
            previousSortDays: prevDays,
            deltaDays: delta,
          });
        } else {
          updatedFavs.push({
            ...fav,
            lastCheckedAt: new Date().toISOString(),
          });
        }
      }
      setFavorites(updatedFavs);

      if (improvedCount > 0) {
        showToast(`Znaleziono szybszy termin w ${improvedCount} obserwowanych pozycjach!`, 'success');
      } else {
        showToast('Zaktualizowano wszystkie obserwowane wyszukiwania i placówki.', 'success');
      }
    } finally {
      setCheckingWatchlist(false);
    }
  };

  const handleExportBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      version: 1,
      watchedSearches,
      favorites,
      bookings,
      checklist,
      monitorConfig,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `terminy-nfz-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Pobrano kopię zapasową danych (JSON).', 'success');
  };

  const handleImportBackup = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<{
        watchedSearches: WatchedSearch[];
        favorites: FavoriteClinic[];
        bookings: BookingEntry[];
        checklist: ChecklistState;
        monitorConfig: MonitorConfig;
      }>;
      if (Array.isArray(parsed.watchedSearches)) setWatchedSearches(parsed.watchedSearches);
      if (Array.isArray(parsed.favorites)) setFavorites(parsed.favorites);
      if (Array.isArray(parsed.bookings)) setBookings(parsed.bookings);
      if (parsed.checklist) setChecklist(parsed.checklist);
      if (parsed.monitorConfig) setMonitorConfig(parsed.monitorConfig);
      showToast('Zaimportowano kopię zapasową.', 'success');
    } catch {
      showToast('Nieprawidłowy plik kopii zapasowej JSON.', 'danger');
    }
  };

  const handleUpdateBooking = (id: string, patch: Partial<BookingEntry>) => {
    setBookings((prev) =>
      prev.map((b) =>
        b.id === id ? { ...b, ...patch, updatedAt: new Date().toISOString() } : b
      )
    );
  };

  const handleAddCallLog = (id: string, note: string) => {
    setBookings((prev) =>
      prev.map((b) =>
        b.id === id
          ? {
              ...b,
              updatedAt: new Date().toISOString(),
              callLogs: [
                {
                  id: `log-${Date.now().toString(36)}`,
                  timestamp: new Date().toISOString(),
                  note,
                },
                ...b.callLogs,
              ],
            }
          : b
      )
    );
    showToast('Zapisano wpis w dzienniku rozmów.', 'success');
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / 25));

  return (
    <div className="app-shell">
      <Navbar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        themePreference={themePreference}
        onCycleTheme={cycleTheme}
        watchlistCount={watchedSearches.length + favorites.length}
        bookingsCount={bookings.filter((b) => b.status !== 'cancelled').length}
      />

      <main className="main-content">
        {activeTab === 'search' && (
          <>
            <div className="page-header">
              <div>
                <h1>Sprawdź aktualne terminy leczenia na NFZ</h1>
                <p className="page-intro">
                  Dane pobierane na żywo z oficjalnego API Narodowego Funduszu Zdrowia. Porównuj
                  czas oczekiwania, sprawdzaj placówki na mapie i dzwoń jednym kliknięciem.
                </p>
              </div>
              {lastApiUpdate && (
                <div className="api-meta-line">
                  <Database size={14} aria-hidden="true" />
                  <span>Aktualizacja z API NFZ: {formatPolishDateTime(lastApiUpdate)}</span>
                </div>
              )}
            </div>

            <SearchPanel
              params={params}
              onChangeParams={setParams}
              onSubmit={handleSearchSubmit}
              onSaveWatch={handleSaveWatch}
              onShareUrl={handleShareUrl}
              loading={loading}
              userLocation={userLocation}
              locating={locating}
              onRequestLocation={handleRequestLocation}
              onClearLocation={handleClearLocation}
            />

            {error && (
              <div className="notice-banner tone-danger" role="alert">
                <AlertCircle size={19} style={{ flexShrink: 0, marginTop: 2 }} />
                <div style={{ flex: 1 }}>
                  <strong>Nie udało się pobrać danych z NFZ</strong>
                  <p style={{ marginTop: 4 }}>{error}</p>
                </div>
                <button
                  type="button"
                  className="btn btn-danger-soft btn-sm"
                  onClick={() => runSearch(params, page)}
                >
                  Spróbuj ponownie
                </button>
              </div>
            )}

            {/* Pasek wyników: liczba placówek, sortowanie, przełącznik Lista / Mapa */}
            <div className="results-toolbar">
              <div className="results-summary">
                <span className="results-count">
                  {loading
                    ? 'Pobieram aktualne kolejki z API NFZ…'
                    : `Znaleziono ${totalCount.toLocaleString('pl-PL')} placówek`}
                </span>
                {!loading && totalCount > 0 && (
                  <span className="results-hint">
                    Strona {page} z {totalPages} (wyświetlono {sortedResults.length})
                  </span>
                )}
              </div>

              <div className="toolbar-controls">
                <label htmlFor="sort-select" className="sr-only">
                  Sortuj wyniki
                </label>
                <select
                  id="sort-select"
                  className="select-control sort-select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                >
                  <option value="nfz_order">Sortuj: Kolejność NFZ (domyślna)</option>
                  <option value="wait_asc">Sortuj: Najkrótszy raportowany czas</option>
                  {userLocation && (
                    <option value="distance_asc">Sortuj: Najbliżej mnie (km)</option>
                  )}
                  <option value="awaiting_asc">Sortuj: Najmniej osób w kolejce</option>
                  <option value="provider_asc">Sortuj: Nazwa placówki (A–Z)</option>
                </select>

                <div className="segmented" role="group" aria-label="Tryb wyświetlania wyników">
                  <button
                    type="button"
                    id="view-split-btn"
                    className={`segmented-btn ${viewMode === 'split' ? 'is-active' : ''}`}
                    onClick={() => setViewMode('split')}
                    title="Lista obok mapy"
                  >
                    <Columns2 size={15} aria-hidden="true" />
                    <span>Lista + Mapa</span>
                  </button>
                  <button
                    type="button"
                    id="view-list-btn"
                    className={`segmented-btn ${viewMode === 'list' ? 'is-active' : ''}`}
                    onClick={() => setViewMode('list')}
                  >
                    <List size={15} aria-hidden="true" />
                    <span>Lista</span>
                  </button>
                  <button
                    type="button"
                    id="view-map-btn"
                    className={`segmented-btn ${viewMode === 'map' ? 'is-active' : ''}`}
                    onClick={() => setViewMode('map')}
                  >
                    <MapIcon size={15} aria-hidden="true" />
                    <span>Mapa</span>
                  </button>
                </div>
              </div>
            </div>

            {loading ? (
              <div className={`results-layout mode-${viewMode}`}>
                <div className="cards-stack">
                  {[1, 2, 3, 4].map((n) => (
                    <div key={n} className="skeleton-card" aria-hidden="true">
                      <div className="skeleton-line" style={{ width: '36%', height: 26 }} />
                      <div className="skeleton-line" style={{ width: '75%', height: 18 }} />
                      <div className="skeleton-line" style={{ width: '58%' }} />
                      <div className="skeleton-line" style={{ width: '90%' }} />
                    </div>
                  ))}
                </div>
              </div>
            ) : sortedResults.length === 0 && !error ? (
              <div className="surface empty-state">
                <span className="empty-icon">
                  <SearchX size={26} />
                </span>
                <h2>Brak placówek dla tych kryteriów</h2>
                <p>
                  Spróbuj wybrać świadczenie z podpowiedzi słownika NFZ, zmienić grupę wiekową,
                  rozszerzyć obszar do całego województwa albo usunąć dodatkowe filtry.
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
                  {params.patientGroup === 'adults' && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => {
                        const next: SearchParams = {
                          ...params,
                          patientGroup: 'all',
                          benefitForChildren: false,
                        };
                        setParams(next);
                        runSearch(next, 1);
                      }}
                    >
                      Pokaż też świadczenia dla dzieci
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      const reset: SearchParams = {
                        ...params,
                        locality: '',
                        provider: '',
                        street: '',
                        patientGroup: 'all',
                        benefitForChildren: false,
                      };
                      setParams(reset);
                      runSearch(reset, 1);
                    }}
                  >
                    Rozszerz wyszukiwanie na województwo
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className={`results-layout mode-${viewMode}`}>
                  {viewMode !== 'map' && (
                    <div className="cards-stack">
                      {sortedResults.map((item) => (
                        <ClinicCard
                          key={item.id}
                          item={item}
                          distanceKm={distanceById.get(item.id) ?? null}
                          isSelected={selectedId === item.id}
                          isFavorite={favoriteIds.has(item.id)}
                          hasBooking={bookingQueueIds.has(item.id)}
                          onSelect={() => setSelectedId(item.id)}
                          onOpenDetails={() => {
                            setSelectedId(item.id);
                            setDrawerItem(item);
                          }}
                          onToggleFavorite={() => handleToggleFavorite(item)}
                          onStartBooking={() => handleStartBooking(item)}
                          onCopyPhone={handleCopyPhone}
                        />
                      ))}
                    </div>
                  )}

                  {viewMode !== 'list' && (
                    <ClinicMap
                      items={sortedResults}
                      selectedId={selectedId}
                      userLocation={userLocation}
                      isFullWidth={viewMode === 'map'}
                      onSelectItem={(item) => setSelectedId(item.id)}
                      onOpenDetails={(item) => {
                        setSelectedId(item.id);
                        setDrawerItem(item);
                      }}
                    />
                  )}
                </div>

                {totalPages > 1 && (
                  <nav className="pagination" aria-label="Paginacja wyników">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={page <= 1 || loading}
                      onClick={() => {
                        runSearch(params, page - 1);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                    >
                      <ChevronLeft size={16} />
                      <span>Poprzednia</span>
                    </button>

                    <span className="pagination-info">
                      Strona {page} z {totalPages}
                    </span>

                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={page >= totalPages || loading}
                      onClick={() => {
                        runSearch(params, page + 1);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                    >
                      <span>Następna</span>
                      <ChevronRight size={16} />
                    </button>
                  </nav>
                )}
              </>
            )}
          </>
        )}

        {activeTab === 'watchlist' && (
          <WatchlistView
            watchedSearches={watchedSearches}
            favorites={favorites}
            checkingAll={checkingWatchlist}
            onCheckAll={handleCheckAllWatchlist}
            onRunWatchedSearch={(p) => {
              const group = resolvePatientGroup(p);
              const normalized: SearchParams = {
                ...p,
                patientGroup: group,
                benefitForChildren: group === 'children',
              };
              setParams(normalized);
              setActiveTab('search');
              runSearch(normalized, 1);
            }}
            onRemoveWatchedSearch={(id) => {
              setWatchedSearches((prev) => prev.filter((w) => w.id !== id));
              showToast('Usunięto wyszukiwanie z Obserwowanych.');
            }}
            onRemoveFavorite={(id) => {
              setFavorites((prev) => prev.filter((f) => f.id !== id));
              showToast('Usunięto placówkę z ulubionych.');
            }}
            onOpenClinicDetails={(item) => setDrawerItem(item)}
            onStartBooking={handleStartBooking}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
          />
        )}

        {activeTab === 'assistant' && (
          <BookingAssistantView
            checklist={checklist}
            onChangeChecklist={setChecklist}
            bookings={bookings}
            onUpdateBooking={handleUpdateBooking}
            onAddCallLog={handleAddCallLog}
            onRemoveBooking={(id) => {
              setBookings((prev) => prev.filter((b) => b.id !== id));
              showToast('Usunięto placówkę z Asystenta wizyty.');
            }}
            onExportIcs={() =>
              showToast('Pobrano plik kalendarza (.ics) z terminem wizyty.', 'success')
            }
          />
        )}

        {activeTab === 'alerts' && (
          <GithubAlertsView
            watchedSearches={watchedSearches}
            monitorConfig={monitorConfig}
            onChangeMonitorConfig={setMonitorConfig}
            onCopySuccess={(msg) => showToast(msg, 'success')}
          />
        )}
      </main>

      <footer className="site-footer">
        <div className="site-footer-inner">
          <span>
            Źródło danych: oficjalne otwarte API{' '}
            <a
              href="https://api.nfz.gov.pl/app-itl-api/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Narodowego Funduszu Zdrowia (Terminy Leczenia v1.3)
            </a>
            . Terminy mają charakter informacyjny — zawsze potwierdź je telefonicznie w rejestracji.
          </span>
          <span>Twoje notatki i ulubione pozostają wyłącznie w Twojej przeglądarce.</span>
        </div>
      </footer>

      <ClinicDetailDrawer
        item={drawerItem}
        distanceKm={drawerItem ? distanceById.get(drawerItem.id) ?? null : null}
        isFavorite={drawerItem ? favoriteIds.has(drawerItem.id) : false}
        hasBooking={drawerItem ? bookingQueueIds.has(drawerItem.id) : false}
        onClose={() => setDrawerItem(null)}
        onToggleFavorite={handleToggleFavorite}
        onStartBooking={handleStartBooking}
        onCopyPhone={handleCopyPhone}
      />

      {/* Toast Microinteractions */}
      <div className="toast-region" role="status" aria-live="polite">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`toast ${toast.tone !== 'default' ? `tone-${toast.tone}` : ''}`}
            onClick={() => dismissToast(toast.id)}
          >
            <span>{toast.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default App;
