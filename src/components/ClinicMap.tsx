import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import type { QueueItem, UserLocation, WaitTone } from '../types/nfz';
import {
  computeWaitInfo,
  normalizePhoneForTel,
  titleCaseMedical,
} from '../utils/formatters';

interface ClinicMapProps {
  items: QueueItem[];
  selectedId: string | null;
  userLocation: UserLocation | null;
  isFullWidth?: boolean;
  onSelectItem: (item: QueueItem) => void;
  onOpenDetails: (item: QueueItem) => void;
}

const TONE_HEX: Record<WaitTone, string> = {
  fast: '#0c7a47',
  moderate: '#b26500',
  long: '#c62828',
  unknown: '#475569',
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function ClinicMap({
  items,
  selectedId,
  userLocation,
  isFullWidth = false,
  onSelectItem,
  onOpenDetails,
}: ClinicMapProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const markersByIdRef = useRef<Map<string, L.Marker>>(new Map());

  // Initialize Leaflet map once
  useEffect(() => {
    if (!hostRef.current || mapRef.current) return;

    const map = L.map(hostRef.current, {
      center: [52.2297, 19.45],
      zoom: 6,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 18,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Re-measure when layout switches between split & full map
  useEffect(() => {
    const timer = window.setTimeout(() => {
      mapRef.current?.invalidateSize();
    }, 120);
    return () => window.clearTimeout(timer);
  }, [isFullWidth]);

  // Render markers when items / selection / userLocation change
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    markersByIdRef.current.clear();

    const bounds: L.LatLngExpression[] = [];

    if (userLocation) {
      const userIcon = L.divIcon({
        className: '',
        html: '<div class="nfz-marker-user" title="Twoja lokalizacja"></div>',
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });
      L.marker([userLocation.lat, userLocation.lng], { icon: userIcon })
        .bindPopup('<strong>Twoja lokalizacja</strong>')
        .addTo(group);
      bounds.push([userLocation.lat, userLocation.lng]);
    }

    const withCoords = items.filter(
      (it) =>
        typeof it.attributes.latitude === 'number' &&
        typeof it.attributes.longitude === 'number' &&
        Math.abs(it.attributes.latitude) > 0.1 &&
        Math.abs(it.attributes.longitude) > 0.1
    );

    withCoords.forEach((item, index) => {
      const lat = item.attributes.latitude as number;
      const lng = item.attributes.longitude as number;
      const wait = computeWaitInfo(item);
      const selected = item.id === selectedId;
      const color = TONE_HEX[wait.tone];

      const icon = L.divIcon({
        className: '',
        html: `<div class="nfz-marker ${selected ? 'is-selected' : ''}" style="background:${color}">${index + 1}</div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15],
      });

      const tel = normalizePhoneForTel(item.attributes.phone);
      const popupEl = document.createElement('div');
      popupEl.className = 'map-popup';
      popupEl.innerHTML = `
        <div class="map-popup-title">${escapeHtml(titleCaseMedical(item.attributes.provider))}</div>
        <div class="map-popup-sub">${escapeHtml(titleCaseMedical(item.attributes.address))}, ${escapeHtml(titleCaseMedical(item.attributes.locality))}</div>
        <div class="map-popup-wait">${escapeHtml(wait.primaryLabel)}</div>
        <div class="map-popup-actions">
          ${tel ? `<a class="map-popup-btn" href="tel:${escapeHtml(tel)}">Zadzwoń</a>` : ''}
          <button type="button" class="map-popup-btn primary" data-open-details="true">Szczegóły</button>
        </div>
      `;

      const detailsBtn = popupEl.querySelector('[data-open-details="true"]');
      if (detailsBtn) {
        detailsBtn.addEventListener('click', () => onOpenDetails(item));
      }

      const marker = L.marker([lat, lng], {
        icon,
        zIndexOffset: selected ? 600 : 100 - index,
      })
        .bindPopup(popupEl)
        .on('click', () => onSelectItem(item))
        .addTo(group);

      markersByIdRef.current.set(item.id, marker);
      bounds.push([lat, lng]);
    });

    if (bounds.length > 1) {
      map.fitBounds(bounds as L.LatLngBoundsExpression, {
        padding: [42, 42],
        maxZoom: 13,
      });
    } else if (bounds.length === 1) {
      map.setView(bounds[0], 13);
    }
  }, [items, userLocation, selectedId, onSelectItem, onOpenDetails]);

  // Smoothly pan to selected marker when user clicks a card
  useEffect(() => {
    if (!selectedId || !mapRef.current) return;
    const marker = markersByIdRef.current.get(selectedId);
    if (marker) {
      mapRef.current.panTo(marker.getLatLng(), { animate: true, duration: 0.35 });
    }
  }, [selectedId]);

  const mappedCount = items.filter(
    (it) =>
      typeof it.attributes.latitude === 'number' &&
      typeof it.attributes.longitude === 'number' &&
      Math.abs(it.attributes.latitude) > 0.1
  ).length;

  return (
    <aside className={`map-panel ${isFullWidth ? 'is-full' : ''}`} aria-label="Mapa placówek NFZ">
      <div className="map-header">
        <span>Mapa placówek ({mappedCount} z lokalizacją GPS)</span>
        <div className="map-legend" aria-label="Legenda czasu oczekiwania">
          <span>
            <span className="legend-dot" style={{ background: TONE_HEX.fast }} />
            ≤30 dni
          </span>
          <span>
            <span className="legend-dot" style={{ background: TONE_HEX.moderate }} />
            31–90 dni
          </span>
          <span>
            <span className="legend-dot" style={{ background: TONE_HEX.long }} />
            &gt;90 dni
          </span>
        </div>
      </div>
      <div ref={hostRef} className="leaflet-host" />
    </aside>
  );
}
