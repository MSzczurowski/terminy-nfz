import {
  Accessibility,
  ArrowUpRight,
  Baby,
  Building2,
  CalendarClock,
  Car,
  ClipboardPlus,
  Copy,
  MapPin,
  Navigation,
  Phone,
  Star,
  Users,
} from 'lucide-react';
import type { QueueItem } from '../types/nfz';
import {
  computeWaitInfo,
  formatDistance,
  normalizePhoneForTel,
  titleCaseMedical,
} from '../utils/formatters';

interface ClinicCardProps {
  item: QueueItem;
  distanceKm: number | null;
  isSelected: boolean;
  isFavorite: boolean;
  hasBooking: boolean;
  onSelect: () => void;
  onOpenDetails: () => void;
  onToggleFavorite: () => void;
  onStartBooking: () => void;
  onCopyPhone: (phone: string) => void;
}

export function ClinicCard({
  item,
  distanceKm,
  isSelected,
  isFavorite,
  hasBooking,
  onSelect,
  onOpenDetails,
  onToggleFavorite,
  onStartBooking,
  onCopyPhone,
}: ClinicCardProps) {
  const attrs = item.attributes;
  const wait = computeWaitInfo(item);
  const telHref = normalizePhoneForTel(attrs.phone);

  const amenities: Array<{ label: string; icon: typeof Car }> = [];
  if (attrs['benefits-for-children'] === 'Y') amenities.push({ label: 'Dla dzieci', icon: Baby });
  if (attrs['car-park'] === 'Y') amenities.push({ label: 'Parking', icon: Car });
  if (attrs.elevator === 'Y') amenities.push({ label: 'Winda', icon: Building2 });
  if (attrs.ramp === 'Y' || attrs.toilet === 'Y') {
    amenities.push({ label: 'Dostępność (podjazd/WC)', icon: Accessibility });
  }

  return (
    <article
      className={`clinic-card ${isSelected ? 'is-selected' : ''}`}
      onClick={onSelect}
      onDoubleClick={onOpenDetails}
      aria-label={`${titleCaseMedical(attrs.provider)} — ${wait.primaryLabel}`}
    >
      <div className="clinic-card-top">
        <div>
          <span className={`wait-badge tone-${wait.tone}`}>
            <CalendarClock size={15} strokeWidth={2.2} aria-hidden="true" />
            <span>{wait.primaryLabel}</span>
          </span>
          <span className="wait-sub">{wait.secondaryLabel}</span>
        </div>

        <div className="card-badges-right">
          {distanceKm !== null && (
            <span className="distance-pill" title="Odległość w linii prostej od Twojej lokalizacji">
              <Navigation size={12} strokeWidth={2.2} aria-hidden="true" />
              {formatDistance(distanceKm)}
            </span>
          )}

          <button
            type="button"
            className={`fav-btn ${isFavorite ? 'is-active' : ''}`}
            title={isFavorite ? 'Usuń z ulubionych placówek' : 'Dodaj do ulubionych placówek'}
            aria-label={isFavorite ? 'Usuń z ulubionych' : 'Dodaj do ulubionych'}
            aria-pressed={isFavorite}
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite();
            }}
          >
            <Star size={17} strokeWidth={2} fill={isFavorite ? 'currentColor' : 'none'} />
          </button>
        </div>
      </div>

      <div className="clinic-benefit">{attrs.benefit}</div>
      <h3 className="clinic-title">{titleCaseMedical(attrs.provider)}</h3>
      {attrs.place && attrs.place.toUpperCase() !== attrs.benefit.toUpperCase() && (
        <p className="clinic-place">{titleCaseMedical(attrs.place)}</p>
      )}

      <div className="clinic-meta-row">
        <span className="meta-item">
          <MapPin size={15} strokeWidth={2} aria-hidden="true" />
          <span>
            {titleCaseMedical(attrs.address)}, {titleCaseMedical(attrs.locality)}
          </span>
        </span>

        {wait.awaiting !== null && (
          <span className="meta-item" title="Liczba osób wpisanych na listę oczekujących wg NFZ">
            <Users size={15} strokeWidth={2} aria-hidden="true" />
            <span>
              {wait.awaiting === 0
                ? '0 osób w kolejce'
                : `${wait.awaiting} os. w kolejce`}
            </span>
          </span>
        )}
      </div>

      {amenities.length > 0 && (
        <div className="amenities-row">
          {amenities.map((a) => {
            const Icon = a.icon;
            return (
              <span key={a.label} className="amenity-tag">
                <Icon size={13} strokeWidth={2} aria-hidden="true" />
                {a.label}
              </span>
            );
          })}
        </div>
      )}

      <div className="clinic-card-footer">
        <div className="card-actions-group">
          {telHref && attrs.phone ? (
            <>
              <a
                href={`tel:${telHref}`}
                className="btn btn-soft btn-sm"
                onClick={(e) => e.stopPropagation()}
              >
                <Phone size={15} strokeWidth={2} aria-hidden="true" />
                <span>Zadzwoń: {attrs.phone}</span>
              </a>
              <button
                type="button"
                className="btn btn-tertiary btn-sm"
                title="Skopiuj numer telefonu"
                aria-label={`Skopiuj numer ${attrs.phone}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onCopyPhone(attrs.phone!);
                }}
              >
                <Copy size={14} strokeWidth={2} />
              </button>
            </>
          ) : (
            <span className="wait-sub">Brak numeru telefonu w bazie NFZ</span>
          )}
        </div>

        <div className="card-actions-group">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={(e) => {
              e.stopPropagation();
              onStartBooking();
            }}
          >
            <ClipboardPlus size={15} strokeWidth={2} aria-hidden="true" />
            <span>{hasBooking ? 'W asystencie' : 'Umawiaj wizytę'}</span>
          </button>

          <button
            type="button"
            className="btn btn-tertiary btn-sm"
            onClick={(e) => {
              e.stopPropagation();
              onOpenDetails();
            }}
          >
            <span>Szczegóły</span>
            <ArrowUpRight size={15} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
}
