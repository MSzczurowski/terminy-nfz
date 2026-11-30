import {
  ArrowDownRight,
  ArrowUpRight,
  Bookmark,
  ClipboardPlus,
  Download,
  Minus,
  Phone,
  RefreshCw,
  Search,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { useRef } from 'react';
import type { FavoriteClinic, QueueItem, SearchParams, WatchedSearch } from '../types/nfz';
import {
  computeWaitInfo,
  formatDaysPolish,
  formatPolishDateTime,
  normalizePhoneForTel,
  titleCaseMedical,
} from '../utils/formatters';

interface WatchlistViewProps {
  watchedSearches: WatchedSearch[];
  favorites: FavoriteClinic[];
  checkingAll: boolean;
  onCheckAll: () => void;
  onRunWatchedSearch: (params: SearchParams) => void;
  onRemoveWatchedSearch: (id: string) => void;
  onRemoveFavorite: (id: string) => void;
  onOpenClinicDetails: (item: QueueItem) => void;
  onStartBooking: (item: QueueItem) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
}

function DeltaBadge({ delta }: { delta: number | null }) {
  if (delta === null) return null;
  if (delta < 0) {
    return (
      <span className="delta-pill improved">
        <ArrowDownRight size={13} strokeWidth={2.5} />
        Szybciej o {formatDaysPolish(Math.abs(delta))}
      </span>
    );
  }
  if (delta > 0) {
    return (
      <span className="delta-pill worsened">
        <ArrowUpRight size={13} strokeWidth={2.5} />
        Dłużej o {formatDaysPolish(delta)}
      </span>
    );
  }
  return (
    <span className="delta-pill same">
      <Minus size={13} strokeWidth={2.5} />
      Bez zmian
    </span>
  );
}

export function WatchlistView({
  watchedSearches,
  favorites,
  checkingAll,
  onCheckAll,
  onRunWatchedSearch,
  onRemoveWatchedSearch,
  onRemoveFavorite,
  onOpenClinicDetails,
  onStartBooking,
  onExportBackup,
  onImportBackup,
}: WatchlistViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <section aria-label="Obserwowane wyszukiwania i ulubione placówki">
      <div className="page-header">
        <div>
          <h1>Obserwowane i ulubione</h1>
          <p className="page-intro">
            Zapisuj wybrane kryteria wyszukiwania i konkretne przychodnie. Jednym kliknięciem
            sprawdzisz, czy w API NFZ pojawił się szybszy termin.
          </p>
        </div>

        <div className="card-actions-group">
          <button
            type="button"
            id="check-all-watchlist-btn"
            className="btn btn-primary"
            disabled={checkingAll || (watchedSearches.length === 0 && favorites.length === 0)}
            onClick={onCheckAll}
          >
            <RefreshCw
              size={17}
              strokeWidth={2.2}
              style={checkingAll ? { animation: 'spin 1s linear infinite' } : undefined}
            />
            <span>{checkingAll ? 'Sprawdzam w NFZ…' : 'Sprawdź zmiany teraz'}</span>
          </button>

          <button
            type="button"
            id="export-backup-btn"
            className="btn btn-secondary btn-sm"
            onClick={onExportBackup}
            title="Pobierz plik JSON z obserwowanymi, ulubionymi i notatkami"
          >
            <Download size={15} />
            <span>Eksport JSON</span>
          </button>

          <button
            type="button"
            id="import-backup-btn"
            className="btn btn-tertiary btn-sm"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={15} />
            <span>Import JSON</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportBackup(file);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      <div className="two-col-grid">
        {/* Obserwowane wyszukiwania */}
        <div className="surface surface-padded">
          <div className="section-header-row">
            <h2>Obserwowane wyszukiwania ({watchedSearches.length})</h2>
          </div>

          {watchedSearches.length === 0 ? (
            <div className="empty-state">
              <span className="empty-icon">
                <Bookmark size={24} />
              </span>
              <h3>Brak obserwowanych wyszukiwań</h3>
              <p>
                Ustaw specjalizację i lokalizację w zakładce Wyszukiwarka, a następnie kliknij
                „Obserwuj”, aby śledzić najszybszy dostępny termin.
              </p>
            </div>
          ) : (
            <div className="cards-stack">
              {watchedSearches.map((watch) => (
                <article
                  key={watch.id}
                  className="stat-tile"
                  style={{
                    background: 'var(--bg-surface)',
                    padding: 'var(--space-4)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 'var(--space-3)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: 'var(--space-3)',
                    }}
                  >
                    <div>
                      <h3 style={{ fontSize: 'var(--text-base)' }}>{watch.label}</h3>
                      {watch.latest ? (
                        <p className="wait-sub">
                          Ostatnie sprawdzenie: {formatPolishDateTime(watch.latest.checkedAt)} ·{' '}
                          {watch.latest.totalCount} placówek
                        </p>
                      ) : (
                        <p className="wait-sub">Jeszcze nie sprawdzono</p>
                      )}
                    </div>
                    <DeltaBadge delta={watch.deltaDays} />
                  </div>

                  {watch.latest && (
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: 'var(--space-2)',
                      }}
                    >
                      <span
                        className={`wait-badge tone-${
                          watch.latest.bestSortDays === null
                            ? 'unknown'
                            : watch.latest.bestSortDays <= 30
                            ? 'fast'
                            : watch.latest.bestSortDays <= 90
                            ? 'moderate'
                            : 'long'
                        }`}
                      >
                        Najlepszy: {watch.latest.bestLabel}
                      </span>
                      {watch.latest.bestProvider && (
                        <span className="wait-sub" style={{ marginTop: 0 }}>
                          {titleCaseMedical(watch.latest.bestProvider)}
                          {watch.latest.bestLocality
                            ? ` (${titleCaseMedical(watch.latest.bestLocality)})`
                            : ''}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="card-actions-group">
                    <button
                      type="button"
                      className="btn btn-soft btn-sm"
                      onClick={() => onRunWatchedSearch(watch.params)}
                    >
                      <Search size={14} />
                      <span>Otwórz wyniki</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-tertiary btn-sm"
                      onClick={() => onRemoveWatchedSearch(watch.id)}
                    >
                      <Trash2 size={14} />
                      <span>Usuń</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>

        {/* Ulubione placówki */}
        <div className="surface surface-padded">
          <div className="section-header-row">
            <h2>Ulubione placówki ({favorites.length})</h2>
          </div>

          {favorites.length === 0 ? (
            <div className="empty-state">
              <span className="empty-icon">
                <Star size={24} />
              </span>
              <h3>Nie masz jeszcze ulubionych placówek</h3>
              <p>
                Kliknij ikonę gwiazdki na dowolnej karcie placówki, aby mieć szybki dostęp do
                numeru rejestracji i sprawdzać zmiany w jej kolejce.
              </p>
            </div>
          ) : (
            <div className="cards-stack">
              {favorites.map((fav) => {
                const wait = computeWaitInfo(fav.item);
                const attrs = fav.item.attributes;
                const tel = normalizePhoneForTel(attrs.phone);

                return (
                  <article
                    key={fav.id}
                    className="stat-tile"
                    style={{
                      background: 'var(--bg-surface)',
                      padding: 'var(--space-4)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 'var(--space-3)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: 'var(--space-3)',
                      }}
                    >
                      <div>
                        <div className="clinic-benefit">{attrs.benefit}</div>
                        <h3 style={{ fontSize: 'var(--text-base)' }}>
                          {titleCaseMedical(attrs.provider)}
                        </h3>
                        <p className="wait-sub">
                          {titleCaseMedical(attrs.address)}, {titleCaseMedical(attrs.locality)}
                        </p>
                      </div>
                      <DeltaBadge delta={fav.deltaDays} />
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 'var(--space-2)',
                      }}
                    >
                      <span className={`wait-badge tone-${wait.tone}`}>{wait.primaryLabel}</span>
                      <span className="wait-sub" style={{ marginTop: 0 }}>
                        Sprawdzono: {formatPolishDateTime(fav.lastCheckedAt)}
                      </span>
                    </div>

                    <div className="card-actions-group">
                      {tel && attrs.phone && (
                        <a href={`tel:${tel}`} className="btn btn-soft btn-sm">
                          <Phone size={14} />
                          <span>{attrs.phone}</span>
                        </a>
                      )}
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => onStartBooking(fav.item)}
                      >
                        <ClipboardPlus size={14} />
                        <span>Umawiaj</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-tertiary btn-sm"
                        onClick={() => onOpenClinicDetails(fav.item)}
                      >
                        <span>Szczegóły</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-tertiary btn-sm"
                        onClick={() => onRemoveFavorite(fav.id)}
                        aria-label="Usuń placówkę z ulubionych"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
