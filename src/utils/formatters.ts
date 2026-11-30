import type { BookingEntry, PatientGroup, QueueItem, SearchParams, WaitInfo } from '../types/nfz';

export const PROVINCES: ReadonlyArray<{ code: string; name: string }> = [
  { code: '', name: 'Cała Polska' },
  { code: '01', name: 'Dolnośląskie' },
  { code: '02', name: 'Kujawsko-pomorskie' },
  { code: '03', name: 'Lubelskie' },
  { code: '04', name: 'Lubuskie' },
  { code: '05', name: 'Łódzkie' },
  { code: '06', name: 'Małopolskie' },
  { code: '07', name: 'Mazowieckie' },
  { code: '08', name: 'Opolskie' },
  { code: '09', name: 'Podkarpackie' },
  { code: '10', name: 'Podlaskie' },
  { code: '11', name: 'Pomorskie' },
  { code: '12', name: 'Śląskie' },
  { code: '13', name: 'Świętokrzyskie' },
  { code: '14', name: 'Warmińsko-mazurskie' },
  { code: '15', name: 'Wielkopolskie' },
  { code: '16', name: 'Zachodniopomorskie' },
];

// Zweryfikowane nazwy ze słownika /app-itl-api/benefits NFZ v1.3
export const POPULAR_BENEFITS: ReadonlyArray<{ label: string; query: string }> = [
  { label: 'Endokrynolog', query: 'ŚWIADCZENIA Z ZAKRESU ENDOKRYNOLOGII' },
  { label: 'Okulista', query: 'ŚWIADCZENIA Z ZAKRESU OKULISTYKI' },
  { label: 'Ortopeda', query: 'ŚWIADCZENIA Z ZAKRESU ORTOPEDII I TRAUMATOLOGII NARZĄDU RUCHU' },
  { label: 'Dermatolog', query: 'PORADNIA DERMATOLOGICZNA' },
  { label: 'Ginekolog', query: 'PORADNIA GINEKOLOGICZNA' },
  { label: 'Laryngolog', query: 'ŚWIADCZENIA Z ZAKRESU OTOLARYNGOLOGII' },
  { label: 'Alergolog', query: 'PORADNIA ALERGOLOGICZNA' },
  { label: 'Rezonans (MRI)', query: 'REZONANS MAGNETYCZNY' },
  { label: 'Tomografia (TK)', query: 'TOMOGRAFIA KOMPUTEROWA' },
  { label: 'Fizjoterapia', query: 'FIZJOTERAPIA AMBULATORYJNA' },
  { label: 'Gastroskopia', query: 'GASTROSKOPIA' },
  { label: 'Kolonoskopia', query: 'KOLONOSKOPIA' },
];

export function getProvinceName(code: string): string {
  return PROVINCES.find((p) => p.code === code)?.name ?? 'Cała Polska';
}

export function formatDaysPolish(days: number): string {
  const rounded = Math.max(0, Math.round(days));
  if (rounded === 0) return '0 dni';
  if (rounded === 1) return '1 dzień';
  return `${rounded} dni`;
}

export function formatPolishDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat('pl-PL', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

export function formatPolishDateTime(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat('pl-PL', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(parsed);
}

export function formatMonthUpdate(ym: string | null): string | null {
  if (!ym) return null;
  const match = /^(\d{4})-(\d{2})$/.exec(ym.trim());
  if (!match) return ym;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, 1);
  return new Intl.DateTimeFormat('pl-PL', { month: 'long', year: 'numeric' }).format(date);
}

/**
 * Normalizuje informację o czasie oczekiwania z obiektu NFZ.
 * API NFZ zwraca albo dokładną datę pierwszego wolnego terminu (`dates.date`),
 * albo statystyczny średni czas oczekiwania (`statistics.provider-data.average-period`).
 */
export function computeWaitInfo(item: QueueItem): WaitInfo {
  const attrs = item.attributes;
  const exactDate = attrs.dates?.date ?? null;
  const providerData = attrs.statistics?.['provider-data'] ?? null;
  const computedData = attrs.statistics?.['computed-data'] ?? null;

  const averageDays =
    providerData?.['average-period'] ?? computedData?.['average-period'] ?? null;
  const awaiting = providerData?.awaiting ?? null;
  const removed = providerData?.removed ?? null;

  if (exactDate) {
    const target = new Date(exactDate);
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    target.setHours(0, 0, 0, 0);
    const diffDays = Math.max(0, Math.round((target.getTime() - now.getTime()) / 86400000));

    const tone = diffDays <= 30 ? 'fast' : diffDays <= 90 ? 'moderate' : 'long';
    const situationAsAt = attrs.dates?.['date-situation-as-at'];
    const secondary = situationAsAt
      ? `Pierwszy wolny termin (za ${formatDaysPolish(diffDays)}) · stan na ${formatPolishDate(situationAsAt)}`
      : `Pierwszy wolny termin (za ${formatDaysPolish(diffDays)})`;

    return {
      tone,
      primaryLabel: formatPolishDate(exactDate),
      secondaryLabel: secondary,
      sortDays: diffDays,
      source: 'exact-date',
      exactDate,
      averageDays,
      awaiting,
      removed,
      updatedAt: situationAsAt ?? providerData?.update ?? null,
    };
  }

  if (averageDays !== null && averageDays !== undefined) {
    const monthLabel = formatMonthUpdate(providerData?.update ?? computedData?.update ?? null);

    // NFZ zwraca average-period = 0 również wtedy, gdy w danym miesiącu nikogo nie skreślono
    // z kolejki mimo dziesiątek/setek osób oczekujących — nie jest to „brak kolejki”.
    if (averageDays === 0 && awaiting !== null && awaiting > 0) {
      const secondaryLabel =
        removed === 0
          ? `NFZ podaje 0 dni przy ${awaiting} os. w kolejce (0 skreśleń${monthLabel ? ` · ${monthLabel}` : ''})`
          : `NFZ podaje 0 dni mimo ${awaiting} os. w kolejce${monthLabel ? ` · raport ${monthLabel}` : ''}`;

      return {
        tone: 'unknown',
        primaryLabel: 'Brak danych o czasie',
        secondaryLabel,
        sortDays: 999999,
        source: 'none',
        isUnreliableZero: true,
        exactDate: null,
        averageDays,
        awaiting,
        removed,
        updatedAt: providerData?.update ?? computedData?.update ?? null,
      };
    }

    const tone = averageDays <= 30 ? 'fast' : averageDays <= 90 ? 'moderate' : 'long';
    const primaryLabel =
      averageDays === 0
        ? 'Bez kolejki (0 dni)'
        : `Śr. ok. ${formatDaysPolish(averageDays)}`;
    const secondaryLabel = monthLabel
      ? `Średni czas oczekiwania · raport NFZ: ${monthLabel}`
      : 'Średni czas oczekiwania wg raportu NFZ';

    return {
      tone,
      primaryLabel,
      secondaryLabel,
      sortDays: averageDays,
      source: 'average-period',
      isUnreliableZero: false,
      exactDate: null,
      averageDays,
      awaiting,
      removed,
      updatedAt: providerData?.update ?? computedData?.update ?? null,
    };
  }

  return {
    tone: 'unknown',
    primaryLabel: 'Zapytaj telefonicznie',
    secondaryLabel: 'Placówka bez publicznej statystyki w API NFZ — pozycja wg kolejności NFZ',
    sortDays: 999999,
    source: 'none',
    isUnreliableZero: false,
    exactDate: null,
    averageDays: null,
    awaiting,
    removed,
    updatedAt: providerData?.update ?? null,
  };
}

export function resolvePatientGroup(
  params: Pick<SearchParams, 'benefitForChildren'> & { patientGroup?: PatientGroup }
): PatientGroup {
  if (
    params.patientGroup === 'adults' ||
    params.patientGroup === 'children' ||
    params.patientGroup === 'all'
  ) {
    return params.patientGroup;
  }
  return params.benefitForChildren ? 'children' : 'adults';
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDistance(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  if (km < 10) return `${km.toFixed(1).replace('.', ',')} km`;
  return `${Math.round(km)} km`;
}

export function normalizePhoneForTel(phone: string | null): string | null {
  if (!phone) return null;
  const first = phone.split(/[,;/]/)[0]?.trim() ?? '';
  const cleaned = first.replace(/[^\d+]/g, '');
  if (!cleaned) return null;
  if (cleaned.startsWith('+')) return cleaned;
  if (cleaned.length === 9) return `+48${cleaned}`;
  return cleaned;
}

export function titleCaseMedical(input: string): string {
  if (!input) return '';
  const trimmed = input.trim();
  if (trimmed === trimmed.toUpperCase() && trimmed.length > 4) {
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
  }
  return trimmed;
}

export function buildSearchLabel(params: SearchParams): string {
  const parts: string[] = [];
  parts.push(params.benefit ? titleCaseMedical(params.benefit) : 'Wszystkie świadczenia');
  if (params.locality) {
    parts.push(titleCaseMedical(params.locality));
  } else if (params.province) {
    parts.push(getProvinceName(params.province));
  } else {
    parts.push('Cała Polska');
  }
  parts.push(params.caseType === 2 ? 'pilny' : 'stabilny');
  const group = resolvePatientGroup(params);
  if (group === 'children') parts.push('dla dzieci');
  else if (group === 'adults') parts.push('dla dorosłych');
  else parts.push('wszyscy');
  return parts.join(' · ');
}

export function encodeSearchToUrl(params: SearchParams): string {
  const url = new URL(window.location.href);
  const sp = new URLSearchParams();
  if (params.benefit) sp.set('benefit', params.benefit);
  if (params.province) sp.set('province', params.province);
  if (params.locality) sp.set('locality', params.locality);
  sp.set('case', String(params.caseType));
  const group = resolvePatientGroup(params);
  if (group !== 'adults') sp.set('group', group);
  if (group === 'children') sp.set('children', '1');
  if (params.provider) sp.set('provider', params.provider);
  if (params.street) sp.set('street', params.street);
  url.search = sp.toString();
  return url.toString();
}

export function decodeSearchFromUrl(): Partial<SearchParams> | null {
  const sp = new URLSearchParams(window.location.search);
  if (!sp.toString()) return null;
  const caseVal = sp.get('case') === '2' ? 2 : 1;
  const rawGroup = sp.get('group');
  const patientGroup: PatientGroup =
    rawGroup === 'adults' || rawGroup === 'children' || rawGroup === 'all'
      ? rawGroup
      : sp.get('children') === '1'
        ? 'children'
        : 'adults';
  return {
    benefit: sp.get('benefit') ?? '',
    province: sp.get('province') ?? '',
    locality: sp.get('locality') ?? '',
    caseType: caseVal,
    patientGroup,
    benefitForChildren: patientGroup === 'children',
    provider: sp.get('provider') ?? '',
    street: sp.get('street') ?? '',
  };
}

export function generateIcsContent(entry: BookingEntry): string {
  const dateCompact = (entry.appointmentDate || new Date().toISOString().slice(0, 10)).replace(
    /-/g,
    ''
  );
  const timeCompact = (entry.appointmentTime || '09:00').replace(':', '') + '00';
  const startHour = Number((entry.appointmentTime || '09:00').split(':')[0] || 9);
  const startMin = (entry.appointmentTime || '09:00').split(':')[1] || '00';
  const endHour = String((startHour + 1) % 24).padStart(2, '0');
  const endCompact = `${endHour}${startMin}00`;

  const escapeIcs = (s: string) =>
    s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

  const summary = escapeIcs(`Wizyta NFZ: ${titleCaseMedical(entry.benefit)}`);
  const location = escapeIcs(`${entry.provider}, ${entry.address}, ${entry.locality}`);
  const descLines = [
    `Placówka: ${entry.provider}`,
    `Miejsce: ${entry.place}`,
    entry.phone ? `Telefon do rejestracji: ${entry.phone}` : '',
    entry.notes ? `Notatki: ${entry.notes}` : '',
  ].filter(Boolean);

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Terminy NFZ//Wizyta//PL',
    'BEGIN:VEVENT',
    `UID:${entry.id}@terminy-nfz`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').split('.')[0]}Z`,
    `DTSTART:${dateCompact}T${timeCompact}`,
    `DTEND:${dateCompact}T${endCompact}`,
    `SUMMARY:${summary}`,
    `LOCATION:${location}`,
    `DESCRIPTION:${escapeIcs(descLines.join('\n'))}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}
