import type {
  DictionaryResponse,
  MonitorReport,
  QueueItem,
  QueuesResponse,
  SearchParams,
  SingleQueueResponse,
} from '../types/nfz';
import { resolvePatientGroup } from '../utils/formatters';

const NFZ_BASE_URL = 'https://api.nfz.gov.pl/app-itl-api';
const API_VERSION = '1.3';
const ADULTS_CACHE_TTL_MS = 2 * 60 * 1000;
const MAX_API_PAGES_PER_CALL = 6;

const dictCache = new Map<string, string[]>();

interface AdultsCacheEntry {
  fetchedAt: number;
  items: QueueItem[];
  nextApiPage: number;
  apiTotalPages: number;
  exactAdultsCount: number;
  dateModified?: string;
}

const adultsCache = new Map<string, AdultsCacheEntry>();

function isChildrenQueue(item: QueueItem): boolean {
  return item.attributes['benefits-for-children'] === 'Y';
}

function buildQueuesQueryParams(
  params: SearchParams,
  page: number,
  limit: number,
  benefitForChildren?: boolean
): URLSearchParams {
  const qs = new URLSearchParams();
  qs.set('page', String(page));
  qs.set('limit', String(Math.min(25, Math.max(1, limit))));
  qs.set('format', 'json');
  qs.set('api-version', API_VERSION);
  qs.set('case', String(params.caseType));

  if (params.province) qs.set('province', params.province);
  if (params.benefit.trim()) qs.set('benefit', params.benefit.trim());
  if (params.locality.trim()) qs.set('locality', params.locality.trim());
  if (benefitForChildren) qs.set('benefitForChildren', 'true');
  if (params.provider.trim()) qs.set('provider', params.provider.trim());
  if (params.street.trim()) qs.set('street', params.street.trim());
  return qs;
}

async function requestJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
    },
    signal,
  });

  if (!res.ok) {
    if (res.status === 429) {
      throw new Error(
        'API NFZ chwilowo ograniczyło liczbę zapytań (limit 429). Odczekaj kilka sekund i spróbuj ponownie.'
      );
    }
    if (res.status >= 500) {
      throw new Error(
        `Serwer NFZ chwilowo nie odpowiada (błąd ${res.status}). Spróbuj ponownie za chwilę.`
      );
    }
    throw new Error(`Nie udało się pobrać danych z API NFZ (HTTP ${res.status}).`);
  }

  return (await res.json()) as T;
}

export async function fetchQueues(
  params: SearchParams,
  page = 1,
  limit = 25,
  signal?: AbortSignal
): Promise<QueuesResponse> {
  const pageSize = Math.min(25, Math.max(1, limit));
  const group = resolvePatientGroup(params);

  // Tryb „Dla dzieci” lub „Wszyscy” obsługiwany bezpośrednio przez parametr API NFZ
  if (group === 'children' || group === 'all') {
    const qs = buildQueuesQueryParams(params, page, pageSize, group === 'children');
    return requestJson<QueuesResponse>(`${NFZ_BASE_URL}/queues?${qs.toString()}`, signal);
  }

  // Tryb „Dla dorosłych” (jak domyślny filtr na GSL): publiczne API v1.3 nie ma parametru
  // adultsOnly, więc filtrujemy rekordy z benefits-for-children !== 'Y' z zachowaniem kolejności NFZ
  // i dociągamy pełną stronę wyników (z cache sesyjnym, by nie przekraczać limitu zapytań).
  const cacheKey = [
    params.caseType,
    params.province,
    params.benefit.trim().toLowerCase(),
    params.locality.trim().toLowerCase(),
    params.provider.trim().toLowerCase(),
    params.street.trim().toLowerCase(),
  ].join('|');

  let entry = adultsCache.get(cacheKey);
  if (entry && Date.now() - entry.fetchedAt > ADULTS_CACHE_TTL_MS) {
    adultsCache.delete(cacheKey);
    entry = undefined;
  }

  const startIndex = (page - 1) * pageSize;
  const targetCount = page * pageSize;
  let pagesFetchedThisCall = 0;

  if (!entry) {
    const firstQs = buildQueuesQueryParams(params, 1, 25, false);
    const firstRes = await requestJson<QueuesResponse>(
      `${NFZ_BASE_URL}/queues?${firstQs.toString()}`,
      signal
    );
    pagesFetchedThisCall += 1;

    const allCount = firstRes.meta?.count ?? firstRes.data?.length ?? 0;
    const apiTotalPages = Math.max(1, Math.ceil(allCount / 25));
    const firstAdults = (firstRes.data ?? []).filter((item) => !isChildrenQueue(item));

    let exactAdultsCount = firstAdults.length;
    if (apiTotalPages > 1) {
      // Jedno lekkie zapytanie (limit=1) po liczbę placówek dla dzieci daje dokładną liczbę dorosłych
      try {
        const chQs = buildQueuesQueryParams(params, 1, 1, true);
        const chRes = await requestJson<QueuesResponse>(
          `${NFZ_BASE_URL}/queues?${chQs.toString()}`,
          signal
        );
        const childrenCount = chRes.meta?.count ?? 0;
        exactAdultsCount = Math.max(firstAdults.length, allCount - childrenCount);
      } catch {
        exactAdultsCount = Math.max(firstAdults.length, allCount);
      }
    }

    entry = {
      fetchedAt: Date.now(),
      items: firstAdults,
      nextApiPage: 2,
      apiTotalPages,
      exactAdultsCount,
      dateModified: firstRes.meta?.['date-modified'],
    };
    adultsCache.set(cacheKey, entry);
  }

  while (
    entry.items.length < targetCount &&
    entry.nextApiPage <= entry.apiTotalPages &&
    pagesFetchedThisCall < MAX_API_PAGES_PER_CALL
  ) {
    const nextQs = buildQueuesQueryParams(params, entry.nextApiPage, 25, false);
    const nextRes = await requestJson<QueuesResponse>(
      `${NFZ_BASE_URL}/queues?${nextQs.toString()}`,
      signal
    );
    pagesFetchedThisCall += 1;
    entry.nextApiPage += 1;
    if (nextRes.meta?.['date-modified']) {
      entry.dateModified = nextRes.meta['date-modified'];
    }
    const adultBatch = (nextRes.data ?? []).filter((item) => !isChildrenQueue(item));
    entry.items.push(...adultBatch);
  }

  if (entry.nextApiPage > entry.apiTotalPages) {
    entry.exactAdultsCount = entry.items.length;
  } else {
    entry.exactAdultsCount = Math.max(entry.exactAdultsCount, entry.items.length);
  }

  const pageSlice = entry.items.slice(startIndex, startIndex + pageSize);

  return {
    meta: {
      count: entry.exactAdultsCount,
      page,
      limit: pageSize,
      'date-modified': entry.dateModified,
    },
    links: {
      first: null,
      prev: null,
      self: null,
      next: null,
      last: null,
    },
    data: pageSlice,
  };
}

export async function fetchQueueById(id: string, signal?: AbortSignal): Promise<QueueItem | null> {
  const qs = new URLSearchParams({
    format: 'json',
    'api-version': API_VERSION,
  });
  try {
    const res = await requestJson<SingleQueueResponse>(
      `${NFZ_BASE_URL}/queues/${encodeURIComponent(id)}?${qs.toString()}`,
      signal
    );
    return res.data ?? null;
  } catch {
    return null;
  }
}

export async function fetchManyPlaces(id: string, signal?: AbortSignal): Promise<QueueItem[]> {
  const qs = new URLSearchParams({
    format: 'json',
    'api-version': API_VERSION,
    page: '1',
    limit: '25',
  });
  try {
    const res = await requestJson<QueuesResponse>(
      `${NFZ_BASE_URL}/many-places/${encodeURIComponent(id)}?${qs.toString()}`,
      signal
    );
    return Array.isArray(res.data) ? res.data : [];
  } catch {
    return [];
  }
}

export async function fetchBenefits(query: string, signal?: AbortSignal): Promise<string[]> {
  const trimmed = query.trim();
  const cacheKey = `benefits:${trimmed.toLowerCase()}`;
  const cached = dictCache.get(cacheKey);
  if (cached) return cached;

  const qs = new URLSearchParams({
    page: '1',
    limit: '25',
    format: 'json',
    'api-version': API_VERSION,
  });
  if (trimmed) qs.set('name', trimmed);

  const res = await requestJson<DictionaryResponse>(
    `${NFZ_BASE_URL}/benefits?${qs.toString()}`,
    signal
  );
  const items = Array.isArray(res.data) ? res.data : [];
  dictCache.set(cacheKey, items);
  return items;
}

export async function fetchLocalities(
  query: string,
  province: string,
  signal?: AbortSignal
): Promise<string[]> {
  const trimmed = query.trim();
  const cacheKey = `localities:${province}:${trimmed.toLowerCase()}`;
  const cached = dictCache.get(cacheKey);
  if (cached) return cached;

  const qs = new URLSearchParams({
    page: '1',
    limit: '25',
    format: 'json',
    'api-version': API_VERSION,
  });
  if (trimmed) qs.set('name', trimmed);
  if (province) qs.set('province', province);

  const res = await requestJson<DictionaryResponse>(
    `${NFZ_BASE_URL}/localities?${qs.toString()}`,
    signal
  );
  const items = Array.isArray(res.data) ? res.data : [];
  dictCache.set(cacheKey, items);
  return items;
}

export async function fetchProviders(
  query: string,
  province: string,
  signal?: AbortSignal
): Promise<string[]> {
  const trimmed = query.trim();
  const cacheKey = `providers:${province}:${trimmed.toLowerCase()}`;
  const cached = dictCache.get(cacheKey);
  if (cached) return cached;

  const qs = new URLSearchParams({
    page: '1',
    limit: '20',
    format: 'json',
    'api-version': API_VERSION,
  });
  if (trimmed) qs.set('name', trimmed);
  if (province) qs.set('province', province);

  const res = await requestJson<DictionaryResponse>(
    `${NFZ_BASE_URL}/providers?${qs.toString()}`,
    signal
  );
  const items = Array.isArray(res.data) ? res.data : [];
  dictCache.set(cacheKey, items);
  return items;
}

export async function fetchLatestMonitorReport(): Promise<MonitorReport | null> {
  try {
    const res = await fetch('./data/latest-report.json', { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as MonitorReport;
  } catch {
    return null;
  }
}
