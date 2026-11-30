import type {
  DictionaryResponse,
  MonitorReport,
  QueueItem,
  QueuesResponse,
  SearchParams,
  SingleQueueResponse,
} from '../types/nfz';

const NFZ_BASE_URL = 'https://api.nfz.gov.pl/app-itl-api';
const API_VERSION = '1.3';

const dictCache = new Map<string, string[]>();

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
  const qs = new URLSearchParams();
  qs.set('page', String(page));
  qs.set('limit', String(Math.min(25, Math.max(1, limit))));
  qs.set('format', 'json');
  qs.set('api-version', API_VERSION);
  qs.set('case', String(params.caseType));

  if (params.province) qs.set('province', params.province);
  if (params.benefit.trim()) qs.set('benefit', params.benefit.trim());
  if (params.locality.trim()) qs.set('locality', params.locality.trim());
  if (params.benefitForChildren) qs.set('benefitForChildren', 'true');
  if (params.provider.trim()) qs.set('provider', params.provider.trim());
  if (params.street.trim()) qs.set('street', params.street.trim());

  return requestJson<QueuesResponse>(`${NFZ_BASE_URL}/queues?${qs.toString()}`, signal);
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
