import {
  BookmarkPlus,
  ChevronDown,
  ChevronUp,
  Info,
  LocateFixed,
  Search,
  Share2,
  SlidersHorizontal,
} from 'lucide-react';
import { useCallback, useState } from 'react';
import { fetchBenefits, fetchLocalities, fetchProviders } from '../services/nfzApi';
import type { SearchParams, UserLocation } from '../types/nfz';
import { POPULAR_BENEFITS, PROVINCES } from '../utils/formatters';
import { Combobox } from './Combobox';

interface SearchPanelProps {
  params: SearchParams;
  onChangeParams: (next: SearchParams) => void;
  onSubmit: (override?: SearchParams) => void;
  onSaveWatch: () => void;
  onShareUrl: () => void;
  loading: boolean;
  userLocation: UserLocation | null;
  locating: boolean;
  onRequestLocation: () => void;
  onClearLocation: () => void;
}

export function SearchPanel({
  params,
  onChangeParams,
  onSubmit,
  onSaveWatch,
  onShareUrl,
  loading,
  userLocation,
  locating,
  onRequestLocation,
  onClearLocation,
}: SearchPanelProps) {
  const [showAdvanced, setShowAdvanced] = useState(
    Boolean(params.provider || params.street)
  );

  const loadBenefits = useCallback(
    (q: string, signal: AbortSignal) => fetchBenefits(q, signal),
    []
  );

  const loadLocalities = useCallback(
    (q: string, signal: AbortSignal) => fetchLocalities(q, params.province, signal),
    [params.province]
  );

  const loadProviders = useCallback(
    (q: string, signal: AbortSignal) => fetchProviders(q, params.province, signal),
    [params.province]
  );

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit();
  };

  return (
    <section className="surface search-panel" aria-label="Kryteria wyszukiwania terminów NFZ">
      {/* Popularne specjalizacje NFZ — jedno kliknięcie od razu uruchamia oficjalną nazwę */}
      <div className="quick-chips-row">
        <span className="quick-chips-label">Najczęstsze świadczenia:</span>
        {POPULAR_BENEFITS.map((item) => {
          const isSelected = params.benefit.toUpperCase() === item.query.toUpperCase();
          return (
            <button
              key={item.label}
              type="button"
              className={`chip ${isSelected ? 'is-selected' : ''}`}
              onClick={() => {
                const next: SearchParams = { ...params, benefit: item.query };
                onChangeParams(next);
                onSubmit(next);
              }}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <form onSubmit={handleFormSubmit}>
        <div className="search-grid">
          <div className="col-span-5">
            <Combobox
              id="search-benefit"
              label="Świadczenie lub poradnia"
              value={params.benefit}
              placeholder="np. kardiolog, okulista, rezonans, dermatolog..."
              onChange={(benefit) => onChangeParams({ ...params, benefit })}
              fetchOptions={loadBenefits}
            />
          </div>

          <div className="col-span-3">
            <div className="field">
              <label className="field-label" htmlFor="search-province">
                <span>Województwo</span>
                <span className="field-optional">(opcjonalne)</span>
              </label>
              <select
                id="search-province"
                className="select-control"
                value={params.province}
                onChange={(e) =>
                  onChangeParams({ ...params, province: e.target.value })
                }
              >
                {PROVINCES.map((p) => (
                  <option key={p.code || 'all'} value={p.code}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="col-span-4">
            <Combobox
              id="search-locality"
              label="Miejscowość"
              optional
              value={params.locality}
              placeholder="np. Warszawa, Kraków, Gdańsk..."
              onChange={(locality) => onChangeParams({ ...params, locality })}
              fetchOptions={loadLocalities}
            />
          </div>
        </div>

        {/* Drugi rząd: przypadek (Segmented Control), dla dzieci (Switch), akcje */}
        <div className="search-controls-row">
          <div className="search-controls-left">
            <div className="field">
              <span className="field-label" id="case-label">
                Tryb ze skierowania
              </span>
              <div className="segmented" role="radiogroup" aria-labelledby="case-label">
                <button
                  type="button"
                  id="case-stable-btn"
                  role="radio"
                  aria-checked={params.caseType === 1}
                  className={`segmented-btn ${params.caseType === 1 ? 'is-active' : ''}`}
                  onClick={() => onChangeParams({ ...params, caseType: 1 })}
                >
                  Stabilny
                </button>
                <button
                  type="button"
                  id="case-urgent-btn"
                  role="radio"
                  aria-checked={params.caseType === 2}
                  className={`segmented-btn ${params.caseType === 2 ? 'is-active' : ''}`}
                  onClick={() => onChangeParams({ ...params, caseType: 2 })}
                >
                  Pilny
                </button>
              </div>
            </div>

            <div className="field">
              <span className="field-label" id="patient-group-label">
                Grupa wiekowa
              </span>
              <div className="segmented" role="radiogroup" aria-labelledby="patient-group-label">
                <button
                  type="button"
                  id="group-adults-btn"
                  role="radio"
                  aria-checked={params.patientGroup === 'adults'}
                  className={`segmented-btn ${params.patientGroup === 'adults' ? 'is-active' : ''}`}
                  onClick={() =>
                    onChangeParams({
                      ...params,
                      patientGroup: 'adults',
                      benefitForChildren: false,
                    })
                  }
                >
                  Dla dorosłych
                </button>
                <button
                  type="button"
                  id="group-children-btn"
                  role="radio"
                  aria-checked={params.patientGroup === 'children'}
                  className={`segmented-btn ${params.patientGroup === 'children' ? 'is-active' : ''}`}
                  onClick={() =>
                    onChangeParams({
                      ...params,
                      patientGroup: 'children',
                      benefitForChildren: true,
                    })
                  }
                >
                  Dla dzieci
                </button>
                <button
                  type="button"
                  id="group-all-btn"
                  role="radio"
                  aria-checked={params.patientGroup === 'all'}
                  className={`segmented-btn ${params.patientGroup === 'all' ? 'is-active' : ''}`}
                  onClick={() =>
                    onChangeParams({
                      ...params,
                      patientGroup: 'all',
                      benefitForChildren: false,
                    })
                  }
                >
                  Wszyscy
                </button>
              </div>
            </div>

            <button
              type="button"
              id="toggle-advanced-btn"
              className="btn btn-tertiary btn-sm"
              aria-expanded={showAdvanced}
              onClick={() => setShowAdvanced((v) => !v)}
            >
              <SlidersHorizontal size={15} strokeWidth={2} aria-hidden="true" />
              <span>Więcej filtrów</span>
              {showAdvanced ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>
          </div>

          <div className="search-controls-right">
            {userLocation ? (
              <button
                type="button"
                id="clear-location-btn"
                className="btn btn-soft btn-sm"
                onClick={onClearLocation}
                title="Kliknij, aby wyłączyć pomiar odległości"
              >
                <LocateFixed size={16} strokeWidth={2} aria-hidden="true" />
                <span>Lokalizacja aktywna (usuń)</span>
              </button>
            ) : (
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <button
                  type="button"
                  id="use-location-btn"
                  className="btn btn-secondary btn-sm"
                  disabled={locating}
                  onClick={onRequestLocation}
                >
                  <LocateFixed size={16} strokeWidth={2} aria-hidden="true" />
                  <span>{locating ? 'Ustalanie…' : 'Sortuj od mojej lokalizacji'}</span>
                </button>
                <button
                  type="button"
                  className="info-hint-btn"
                  title="Współrzędne GPS są używane wyłącznie lokalnie w Twojej przeglądarce do policzenia odległości w km i nigdy nie są wysyłane na żaden serwer."
                  aria-label="Informacja o prywatności lokalizacji"
                >
                  <Info size={15} />
                </button>
              </div>
            )}

            <button
              type="button"
              id="share-search-btn"
              className="btn btn-tertiary btn-sm"
              onClick={onShareUrl}
              title="Kopiuj link do tego wyszukiwania"
            >
              <Share2 size={16} strokeWidth={2} aria-hidden="true" />
              <span>Udostępnij</span>
            </button>

            <button
              type="button"
              id="save-watch-btn"
              className="btn btn-secondary"
              onClick={onSaveWatch}
            >
              <BookmarkPlus size={17} strokeWidth={2} aria-hidden="true" />
              <span>Obserwuj</span>
            </button>

            <button
              type="submit"
              id="search-submit-btn"
              className="btn btn-primary"
              disabled={loading}
            >
              <Search size={18} strokeWidth={2.2} aria-hidden="true" />
              <span>{loading ? 'Szukam…' : 'Szukaj terminów'}</span>
            </button>
          </div>
        </div>

        {showAdvanced && (
          <div className="advanced-filters">
            <Combobox
              id="search-provider"
              label="Nazwa świadczeniodawcy (szpitala / przychodni)"
              optional
              value={params.provider}
              placeholder="np. Lux Med, Szpital Bielański..."
              onChange={(provider) => onChangeParams({ ...params, provider })}
              fetchOptions={loadProviders}
            />

            <div className="field">
              <label className="field-label" htmlFor="search-street">
                <span>Ulica</span>
                <span className="field-optional">(opcjonalne)</span>
              </label>
              <input
                id="search-street"
                type="text"
                className="input-control"
                value={params.street}
                placeholder="np. Marszałkowska"
                onChange={(e) => onChangeParams({ ...params, street: e.target.value })}
              />
            </div>
          </div>
        )}
      </form>
    </section>
  );
}
