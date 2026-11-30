import {
  Accessibility,
  Baby,
  Building2,
  CalendarClock,
  Car,
  ClipboardPlus,
  Copy,
  ExternalLink,
  MapPin,
  Phone,
  Star,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { fetchManyPlaces } from '../services/nfzApi';
import type { QueueItem } from '../types/nfz';
import {
  computeWaitInfo,
  formatDistance,
  formatMonthUpdate,
  normalizePhoneForTel,
  titleCaseMedical,
} from '../utils/formatters';

interface ClinicDetailDrawerProps {
  item: QueueItem | null;
  distanceKm: number | null;
  isFavorite: boolean;
  hasBooking: boolean;
  onClose: () => void;
  onToggleFavorite: (item: QueueItem) => void;
  onStartBooking: (item: QueueItem) => void;
  onCopyPhone: (phone: string) => void;
}

export function ClinicDetailDrawer({
  item,
  distanceKm,
  isFavorite,
  hasBooking,
  onClose,
  onToggleFavorite,
  onStartBooking,
  onCopyPhone,
}: ClinicDetailDrawerProps) {
  const [placesState, setPlacesState] = useState<{
    itemId: string;
    list: QueueItem[];
    loading: boolean;
  } | null>(null);

  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [item, onClose]);

  useEffect(() => {
    if (!item || item.attributes['many-places'] !== 'Y') {
      return;
    }
    const controller = new AbortController();
    const targetId = item.id;
    Promise.resolve()
      .then(() => {
        if (!controller.signal.aborted) {
          setPlacesState({ itemId: targetId, list: [], loading: true });
        }
        return fetchManyPlaces(targetId, controller.signal);
      })
      .then((list) => {
        if (!controller.signal.aborted) {
          setPlacesState({
            itemId: targetId,
            list: list.filter((p) => p.id !== targetId),
            loading: false,
          });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setPlacesState({ itemId: targetId, list: [], loading: false });
        }
      });
    return () => controller.abort();
  }, [item]);

  if (!item) return null;

  const otherPlaces = placesState?.itemId === item.id ? placesState.list : [];
  const loadingPlaces = placesState?.itemId === item.id ? placesState.loading : false;

  const attrs = item.attributes;
  const wait = computeWaitInfo(item);
  const telHref = normalizePhoneForTel(attrs.phone);
  const hasCoords =
    typeof attrs.latitude === 'number' &&
    typeof attrs.longitude === 'number' &&
    Math.abs(attrs.latitude) > 0.1;

  const googleMapsUrl = hasCoords
    ? `https://www.google.com/maps/search/?api=1&query=${attrs.latitude},${attrs.longitude}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        `${attrs.provider} ${attrs.address} ${attrs.locality}`
      )}`;

  const osmUrl = hasCoords
    ? `https://www.openstreetmap.org/?mlat=${attrs.latitude}&mlon=${attrs.longitude}#map=16/${attrs.latitude}/${attrs.longitude}`
    : null;

  const providerUpdate = formatMonthUpdate(attrs.statistics?.['provider-data']?.update ?? null);

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-clinic-title"
      onClick={onClose}
    >
      <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div>
            <div className="clinic-benefit">{attrs.benefit}</div>
            <h2 id="drawer-clinic-title" style={{ fontSize: 'var(--text-xl)' }}>
              {titleCaseMedical(attrs.provider)}
            </h2>
            {attrs.place && (
              <p className="wait-sub" style={{ marginTop: 4 }}>
                {titleCaseMedical(attrs.place)}
              </p>
            )}
          </div>
          <button
            type="button"
            className="btn btn-tertiary btn-icon"
            onClick={onClose}
            aria-label="Zamknij szczegóły placówki"
          >
            <X size={20} />
          </button>
        </div>

        <div className="drawer-body">
          {/* Termin i szybkie akcje */}
          <div className="drawer-section">
            <div>
              <span className={`wait-badge tone-${wait.tone}`}>
                <CalendarClock size={16} strokeWidth={2.2} />
                <span>{wait.primaryLabel}</span>
              </span>
              <span className="wait-sub">{wait.secondaryLabel}</span>
            </div>

            <div className="card-actions-group">
              {telHref && attrs.phone && (
                <a href={`tel:${telHref}`} className="btn btn-primary">
                  <Phone size={17} strokeWidth={2.2} />
                  <span>Zadzwoń: {attrs.phone}</span>
                </a>
              )}

              {attrs.phone && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => onCopyPhone(attrs.phone!)}
                >
                  <Copy size={16} />
                  <span>Kopiuj numer</span>
                </button>
              )}

              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => onToggleFavorite(item)}
              >
                <Star size={16} fill={isFavorite ? 'currentColor' : 'none'} />
                <span>{isFavorite ? 'W ulubionych' : 'Dodaj do ulubionych'}</span>
              </button>

              <button
                type="button"
                className="btn btn-soft"
                onClick={() => onStartBooking(item)}
              >
                <ClipboardPlus size={16} />
                <span>{hasBooking ? 'Otwórz w Asystencie wizyty' : 'Rozpocznij umawianie'}</span>
              </button>
            </div>
          </div>

          {/* Statystyki kolejki NFZ */}
          <div className="drawer-section">
            <h3 className="drawer-section-title">
              Statystyki kolejki NFZ {providerUpdate ? `(${providerUpdate})` : ''}
            </h3>
            <div className="stats-grid">
              <div className="stat-tile">
                <div className="stat-value">
                  {wait.awaiting !== null ? wait.awaiting : '—'}
                </div>
                <div className="stat-label">Osób w kolejce</div>
              </div>
              <div className="stat-tile">
                <div className="stat-value">
                  {wait.removed !== null ? wait.removed : '—'}
                </div>
                <div className="stat-label">Przyjętych w mies.</div>
              </div>
              <div className="stat-tile">
                <div className="stat-value">
                  {wait.averageDays !== null ? `${wait.averageDays} dni` : '—'}
                </div>
                <div className="stat-label">Śr. czas oczekiwania</div>
              </div>
            </div>
          </div>

          {/* Adres i dojazd */}
          <div className="drawer-section">
            <h3 className="drawer-section-title">Lokalizacja i udogodnienia</h3>
            <div className="meta-item" style={{ color: 'var(--ink-primary)', fontWeight: 600 }}>
              <MapPin size={17} />
              <span>
                {titleCaseMedical(attrs.address)}, {titleCaseMedical(attrs.locality)}
                {distanceKm !== null ? ` (${formatDistance(distanceKm)} od Ciebie)` : ''}
              </span>
            </div>

            <div className="amenities-row" style={{ marginBottom: 0 }}>
              <span className="amenity-tag">
                <Car size={13} /> Parking: {attrs['car-park'] === 'Y' ? 'Tak' : 'Brak inf.'}
              </span>
              <span className="amenity-tag">
                <Building2 size={13} /> Winda: {attrs.elevator === 'Y' ? 'Tak' : 'Brak inf.'}
              </span>
              <span className="amenity-tag">
                <Accessibility size={13} /> Podjazd: {attrs.ramp === 'Y' ? 'Tak' : 'Brak inf.'}
              </span>
              <span className="amenity-tag">
                <Accessibility size={13} /> Toaleta dla OzN:{' '}
                {attrs.toilet === 'Y' ? 'Tak' : 'Brak inf.'}
              </span>
              {attrs['benefits-for-children'] === 'Y' && (
                <span className="amenity-tag">
                  <Baby size={13} /> Przyjmuje dzieci
                  {attrs['age-range'] ? ` (${attrs['age-range']})` : ''}
                </span>
              )}
            </div>

            <div className="card-actions-group">
              <a
                href={googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary btn-sm"
              >
                <span>Wyznacz trasę (Google Maps)</span>
                <ExternalLink size={14} />
              </a>
              {osmUrl && (
                <a
                  href={osmUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-tertiary btn-sm"
                >
                  <span>OpenStreetMap</span>
                  <ExternalLink size={14} />
                </a>
              )}
            </div>
          </div>

          {/* Inne lokalizacje tego świadczeniodawcy (/many-places/{id}) */}
          {attrs['many-places'] === 'Y' && (
            <div className="drawer-section">
              <h3 className="drawer-section-title">
                Inne lokalizacje tego świadczeniodawcy
              </h3>
              {loadingPlaces ? (
                <p className="wait-sub">Pobieram dodatkowe miejsca z API NFZ…</p>
              ) : otherPlaces.length === 0 ? (
                <p className="wait-sub">Brak dodatkowych lokalizacji dla tego wpisu.</p>
              ) : (
                <div className="cards-stack" style={{ gap: 'var(--space-2)' }}>
                  {otherPlaces.slice(0, 6).map((p) => {
                    const pw = computeWaitInfo(p);
                    return (
                      <div
                        key={p.id}
                        className="stat-tile"
                        style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>
                            {titleCaseMedical(p.attributes.address)},{' '}
                            {titleCaseMedical(p.attributes.locality)}
                          </div>
                          {p.attributes.phone && (
                            <div className="wait-sub">Tel. {p.attributes.phone}</div>
                          )}
                        </div>
                        <span className={`wait-badge tone-${pw.tone}`} style={{ alignSelf: 'center' }}>
                          {pw.primaryLabel}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Dane rejestrowe placówki */}
          <div className="drawer-section">
            <h3 className="drawer-section-title">Dane rejestrowe (NFZ)</h3>
            <dl className="kv-list">
              <div className="kv-item">
                <dt>Tryb kolejki</dt>
                <dd>{attrs.case === 2 ? 'Przypadek pilny' : 'Przypadek stabilny'}</dd>
              </div>
              <div className="kv-item">
                <dt>Kod świadczeniodawcy</dt>
                <dd>{attrs['provider-code'] || '—'}</dd>
              </div>
              <div className="kv-item">
                <dt>REGON / NIP</dt>
                <dd>
                  {attrs['regon-provider'] || '—'} / {attrs['nip-provider'] || '—'}
                </dd>
              </div>
              <div className="kv-item">
                <dt>Księga rejestrowa</dt>
                <dd>{attrs['registry-number'] || '—'}</dd>
              </div>
              <div className="kv-item">
                <dt>Znieczulenie (endoskopia)</dt>
                <dd>{attrs.anesthesia === 'Y' ? 'Tak' : 'Nie / nie dotyczy'}</dd>
              </div>
              <div className="kv-item">
                <dt>Kod resortowy (VII / VIII)</dt>
                <dd>
                  {attrs['id-resort-part-VII'] || '—'} / {attrs['id-resort-part-VIII'] || '—'}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </div>
  );
}
