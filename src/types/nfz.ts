export type CaseType = 1 | 2; // 1 = stabilny, 2 = pilny

export interface FirstAvailableDate {
  applicable: boolean;
  date: string | null;
  'date-situation-as-at': string | null;
}

export interface ProviderStatistics {
  awaiting: number | null;
  removed: number | null;
  'average-period': number | null;
  update: string | null;
}

export interface ComputedStatistics {
  'average-period': number | null;
  update: string | null;
}

export interface QueueStatistics {
  'provider-data': ProviderStatistics | null;
  'computed-data': ComputedStatistics | null;
}

export interface QueueAttributes {
  case: CaseType;
  benefit: string;
  anesthesia: string | null;
  'many-places': string | null;
  provider: string;
  'provider-code': string | null;
  'regon-provider': string | null;
  'nip-provider': string | null;
  'teryt-provider': string | null;
  place: string;
  address: string;
  locality: string;
  phone: string | null;
  'teryt-place': string | null;
  'registry-number': string | null;
  'id-resort-part-VII': string | null;
  'id-resort-part-VIII': string | null;
  'benefits-for-children': string | null;
  'age-range': string | null;
  'covid-19': string | null;
  toilet: string | null;
  ramp: string | null;
  'car-park': string | null;
  elevator: string | null;
  latitude: number | null;
  longitude: number | null;
  statistics: QueueStatistics | null;
  dates: FirstAvailableDate | null;
  'benefits-provided': {
    'type-of-benefit': number;
    year: number;
    amount: number;
  } | null;
}

export interface QueueItem {
  type: string;
  id: string;
  attributes: QueueAttributes;
}

export interface ApiMeta {
  count: number;
  page: number;
  limit: number;
  'date-modified'?: string;
  message?: string | null;
}

export interface QueuesResponse {
  meta: ApiMeta;
  links: {
    first: string | null;
    prev: string | null;
    self: string | null;
    next: string | null;
    last: string | null;
  };
  data: QueueItem[];
}

export interface SingleQueueResponse {
  meta: ApiMeta;
  data: QueueItem;
}

export interface DictionaryResponse {
  meta: ApiMeta;
  data: string[];
}

export type PatientGroup = 'adults' | 'children' | 'all';

export interface SearchParams {
  benefit: string;
  province: string; // '' = cała Polska, lub '01'-'16'
  locality: string;
  caseType: CaseType;
  patientGroup: PatientGroup;
  benefitForChildren: boolean;
  provider: string;
  street: string;
}

export type SortOption =
  | 'nfz_order'
  | 'wait_asc'
  | 'distance_asc'
  | 'awaiting_asc'
  | 'provider_asc';
export type ViewMode = 'split' | 'list' | 'map';
export type AppTab = 'search' | 'watchlist' | 'assistant' | 'alerts';
export type ThemePreference = 'system' | 'light' | 'dark';

export interface UserLocation {
  lat: number;
  lng: number;
  label: string;
}

export type WaitTone = 'fast' | 'moderate' | 'long' | 'unknown';

export interface WaitInfo {
  tone: WaitTone;
  primaryLabel: string;
  secondaryLabel: string;
  sortDays: number; // mniejsza wartość = szybciej, 999999 = brak danych
  source: 'exact-date' | 'average-period' | 'none';
  isUnreliableZero?: boolean;
  exactDate: string | null;
  averageDays: number | null;
  awaiting: number | null;
  removed: number | null;
  updatedAt: string | null;
}

export interface WatchSnapshot {
  checkedAt: string;
  totalCount: number;
  bestSortDays: number | null;
  bestLabel: string;
  bestProvider: string | null;
  bestLocality: string | null;
}

export interface WatchedSearch {
  id: string;
  label: string;
  params: SearchParams;
  createdAt: string;
  latest: WatchSnapshot | null;
  previousBestSortDays: number | null;
  deltaDays: number | null; // ujemna = termin się skrócił (lepiej!)
  history: WatchSnapshot[];
}

export interface FavoriteClinic {
  id: string;
  savedAt: string;
  lastCheckedAt: string;
  item: QueueItem;
  previousSortDays: number | null;
  deltaDays: number | null;
}

export type BookingStatus = 'to_call' | 'no_answer' | 'waiting_list' | 'booked' | 'cancelled';

export interface CallLogEntry {
  id: string;
  timestamp: string;
  note: string;
}

export interface BookingEntry {
  id: string;
  queueId: string;
  benefit: string;
  provider: string;
  place: string;
  address: string;
  locality: string;
  phone: string | null;
  caseType: CaseType;
  status: BookingStatus;
  appointmentDate: string; // YYYY-MM-DD
  appointmentTime: string; // HH:mm
  notes: string;
  updatedAt: string;
  callLogs: CallLogEntry[];
}

export interface ChecklistState {
  checkedIds: string[];
  referralCode: string;
  referralInfo: string;
  preferredHours: string;
}

export interface MonitorRule {
  id: string;
  name: string;
  benefit: string;
  province: string;
  locality: string;
  caseType: CaseType;
  benefitForChildren: boolean;
  maxDaysAlert: number;
}

export interface MonitorConfig {
  updatedAt: string;
  queries: MonitorRule[];
}

export interface MonitorReportItem {
  id: string;
  name: string;
  benefit: string;
  province: string;
  locality: string;
  caseType: CaseType;
  totalCount: number;
  bestSortDays: number | null;
  bestLabel: string;
  bestProvider: string | null;
  bestLocality: string | null;
  bestPhone: string | null;
  previousBestSortDays: number | null;
  deltaDays: number | null;
  alertTriggered: boolean;
  topClinics: Array<{
    id: string;
    provider: string;
    place: string;
    locality: string;
    address: string;
    phone: string | null;
    waitLabel: string;
    sortDays: number | null;
  }>;
}

export interface MonitorReport {
  generatedAt: string;
  apiVersion: string;
  items: MonitorReportItem[];
}
