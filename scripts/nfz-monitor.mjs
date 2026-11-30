#!/usr/bin/env node
/**
 * Automatyczny monitor terminów NFZ (API v1.3) uruchamiany przez GitHub Actions
 * lub lokalnie poleceniem `npm run monitor`.
 *
 * Czyta:  monitor.config.json + data/monitor-state.json
 * Zapisuje:
 *   - data/monitor-state.json       (stan do porównań przy kolejnym uruchomieniu)
 *   - public/data/latest-report.json (raport wczytywany przez aplikację webową)
 *   - MONITOR_REPORT.md             (czytelny raport Markdown w repozytorium)
 *   - data/alert-body.md            (treść GitHub Issue, jeśli wykryto alert)
 */

import fs from 'node:fs/promises';
import path from 'node:path';

const NFZ_BASE_URL = 'https://api.nfz.gov.pl/app-itl-api/queues';
const API_VERSION = '1.3';

const ROOT = process.cwd();
const CONFIG_PATH = path.join(ROOT, 'monitor.config.json');
const STATE_PATH = path.join(ROOT, 'data', 'monitor-state.json');
const REPORT_JSON_PATH = path.join(ROOT, 'public', 'data', 'latest-report.json');
const REPORT_MD_PATH = path.join(ROOT, 'MONITOR_REPORT.md');
const ALERT_MD_PATH = path.join(ROOT, 'data', 'alert-body.md');

function computeWait(item) {
  const attrs = item?.attributes ?? {};
  const exactDate = attrs?.dates?.date ?? null;
  const providerData = attrs?.statistics?.['provider-data'] ?? null;
  const computedData = attrs?.statistics?.['computed-data'] ?? null;
  const avgDays = providerData?.['average-period'] ?? computedData?.['average-period'] ?? null;
  const awaiting = providerData?.awaiting ?? null;

  if (exactDate) {
    const target = new Date(exactDate);
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    target.setHours(0, 0, 0, 0);
    const diff = Math.max(0, Math.round((target.getTime() - now.getTime()) / 86400000));
    return {
      sortDays: diff,
      label: `${exactDate} (za ${diff} dni)`,
    };
  }

  if (avgDays !== null && avgDays !== undefined) {
    if (Number(avgDays) === 0 && awaiting !== null && awaiting > 0) {
      return {
        sortDays: null,
        label: `Brak danych o czasie (${awaiting} os. w kolejce)`,
      };
    }
    return {
      sortDays: Number(avgDays),
      label: Number(avgDays) === 0 ? 'Bez kolejki (0 dni)' : `Śr. ok. ${avgDays} dni`,
    };
  }

  return {
    sortDays: null,
    label: 'Brak raportu czasu',
  };
}

async function queryNfz(rule) {
  const qs = new URLSearchParams({
    page: '1',
    limit: '25',
    format: 'json',
    'api-version': API_VERSION,
    case: String(rule.caseType ?? 1),
  });
  if (rule.province) qs.set('province', rule.province);
  if (rule.benefit) qs.set('benefit', rule.benefit);
  if (rule.locality) qs.set('locality', rule.locality);
  if (rule.benefitForChildren || rule.patientGroup === 'children') {
    qs.set('benefitForChildren', 'true');
  }

  const res = await fetch(`${NFZ_BASE_URL}?${qs.toString()}`, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'Terminy-NFZ-Monitor/1.0 (+https://github.com)',
    },
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} dla reguły "${rule.name}"`);
  }
  const payload = await res.json();
  if (rule.patientGroup === 'adults' && Array.isArray(payload.data)) {
    payload.data = payload.data.filter(
      (item) => item?.attributes?.['benefits-for-children'] !== 'Y'
    );
  }
  return payload;
}

async function readJsonSafe(filePath, fallback) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

async function main() {
  const config = await readJsonSafe(CONFIG_PATH, { queries: [] });
  const prevState = await readJsonSafe(STATE_PATH, { rules: {} });
  const queries = Array.isArray(config.queries) ? config.queries : [];

  const generatedAt = new Date().toISOString();
  const reportItems = [];
  const nextState = { updatedAt: generatedAt, rules: {} };
  const alerts = [];

  for (const rule of queries) {
    try {
      const response = await queryNfz(rule);
      const data = Array.isArray(response.data) ? response.data : [];
      const totalCount = response.meta?.count ?? data.length;

      const parsed = data.map((item) => {
        const w = computeWait(item);
        return {
          id: item.id,
          provider: item.attributes?.provider ?? '',
          place: item.attributes?.place ?? '',
          locality: item.attributes?.locality ?? '',
          address: item.attributes?.address ?? '',
          phone: item.attributes?.phone ?? null,
          waitLabel: w.label,
          sortDays: w.sortDays,
        };
      });

      const withKnown = parsed.filter((p) => p.sortDays !== null);
      withKnown.sort((a, b) => a.sortDays - b.sortDays);
      const best = withKnown[0] ?? parsed[0] ?? null;

      const prevDays = prevState.rules?.[rule.id]?.bestSortDays ?? null;
      const bestSortDays = best?.sortDays ?? null;
      const deltaDays =
        prevDays !== null && bestSortDays !== null ? bestSortDays - prevDays : null;

      const improved = deltaDays !== null && deltaDays < 0;
      const underThreshold =
        bestSortDays !== null &&
        typeof rule.maxDaysAlert === 'number' &&
        bestSortDays <= rule.maxDaysAlert &&
        (prevDays === null || prevDays > rule.maxDaysAlert || improved);

      const alertTriggered = improved || underThreshold;

      const itemSummary = {
        id: rule.id,
        name: rule.name,
        benefit: rule.benefit,
        province: rule.province ?? '',
        locality: rule.locality ?? '',
        caseType: rule.caseType ?? 1,
        totalCount,
        bestSortDays,
        bestLabel: best?.waitLabel ?? 'Brak wyników',
        bestProvider: best?.provider ?? null,
        bestLocality: best?.locality ?? null,
        bestPhone: best?.phone ?? null,
        previousBestSortDays: prevDays,
        deltaDays,
        alertTriggered,
        topClinics: parsed.slice(0, 5),
      };

      reportItems.push(itemSummary);
      nextState.rules[rule.id] = {
        checkedAt: generatedAt,
        bestSortDays,
        bestLabel: itemSummary.bestLabel,
        bestProvider: itemSummary.bestProvider,
      };

      if (alertTriggered) {
        alerts.push(itemSummary);
      }

      console.log(
        `[OK] ${rule.name}: ${itemSummary.bestLabel} (placówek: ${totalCount}${
          deltaDays !== null ? `, zmiana: ${deltaDays} dni` : ''
        })`
      );
    } catch (err) {
      console.error(`[BŁĄD] ${rule.name}:`, err instanceof Error ? err.message : err);
    }
  }

  await fs.mkdir(path.dirname(STATE_PATH), { recursive: true });
  await fs.mkdir(path.dirname(REPORT_JSON_PATH), { recursive: true });

  const reportPayload = {
    generatedAt,
    apiVersion: API_VERSION,
    items: reportItems,
  };

  await fs.writeFile(STATE_PATH, JSON.stringify(nextState, null, 2) + '\n', 'utf8');
  await fs.writeFile(REPORT_JSON_PATH, JSON.stringify(reportPayload, null, 2) + '\n', 'utf8');

  // Czytelny raport Markdown
  const mdLines = [
    '# Raport monitoringu terminów NFZ',
    '',
    `Ostatnia aktualizacja: **${generatedAt}** (API NFZ v${API_VERSION})`,
    '',
    '| Reguła | Najlepszy czas | Zmiana | Placówka | Miejscowość | Telefon | Liczba placówek |',
    '| --- | --- | --- | --- | --- | --- | ---: |',
    ...reportItems.map((it) => {
      const deltaStr =
        it.deltaDays === null
          ? '—'
          : it.deltaDays < 0
          ? `↓ ${Math.abs(it.deltaDays)} dni`
          : it.deltaDays > 0
          ? `↑ ${it.deltaDays} dni`
          : '0 dni';
      return `| ${it.name} | **${it.bestLabel}** | ${deltaStr} | ${it.bestProvider ?? '—'} | ${
        it.bestLocality ?? '—'
      } | ${it.bestPhone ?? '—'} | ${it.totalCount} |`;
    }),
    '',
  ];
  await fs.writeFile(REPORT_MD_PATH, mdLines.join('\n'), 'utf8');

  // Jeśli wykryto alert, zapisz treść GitHub Issue
  if (alerts.length > 0) {
    const alertLines = [
      `Automatyczny monitor NFZ wykrył korzystny lub krótszy termin (${generatedAt}):`,
      '',
      ...alerts.flatMap((a) => [
        `### ${a.name}`,
        `- **Najkrótszy czas:** ${a.bestLabel}`,
        a.deltaDays !== null && a.deltaDays < 0
          ? `- **Poprawa:** szybciej o ${Math.abs(a.deltaDays)} dni względem poprzedniego sprawdzenia`
          : `- **Próg alertu spełniony:** ≤ wybranego limitu dni`,
        `- **Placówka:** ${a.bestProvider ?? '—'} (${a.bestLocality ?? '—'})`,
        `- **Telefon:** ${a.bestPhone ?? 'brak w API'}`,
        '',
      ]),
    ];
    await fs.writeFile(ALERT_MD_PATH, alertLines.join('\n'), 'utf8');
  } else {
    await fs.rm(ALERT_MD_PATH, { force: true });
  }

  // Przekaż informację o alercie do GitHub Actions ($GITHUB_OUTPUT)
  if (process.env.GITHUB_OUTPUT) {
    await fs.appendFile(
      process.env.GITHUB_OUTPUT,
      `has_alerts=${alerts.length > 0 ? 'true' : 'false'}\nalert_count=${alerts.length}\n`,
      'utf8'
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
