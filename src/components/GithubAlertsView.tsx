import {
  ArrowDownRight,
  BellRing,
  Check,
  Copy,
  Download,
  Import,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { fetchLatestMonitorReport } from '../services/nfzApi';
import type {
  CaseType,
  MonitorConfig,
  MonitorReport,
  MonitorRule,
  WatchedSearch,
} from '../types/nfz';
import {
  formatDaysPolish,
  formatPolishDateTime,
  getProvinceName,
  POPULAR_BENEFITS,
  PROVINCES,
  titleCaseMedical,
} from '../utils/formatters';

interface GithubAlertsViewProps {
  watchedSearches: WatchedSearch[];
  monitorConfig: MonitorConfig;
  onChangeMonitorConfig: (next: MonitorConfig) => void;
  onCopySuccess: (message: string) => void;
}

export function GithubAlertsView({
  watchedSearches,
  monitorConfig,
  onChangeMonitorConfig,
  onCopySuccess,
}: GithubAlertsViewProps) {
  const [report, setReport] = useState<MonitorReport | null>(null);
  const [loadingReport, setLoadingReport] = useState(true);
  const [copied, setCopied] = useState(false);

  const [newName, setNewName] = useState('');
  const [newBenefit, setNewBenefit] = useState(POPULAR_BENEFITS[0].query);
  const [newProvince, setNewProvince] = useState('07');
  const [newLocality, setNewLocality] = useState('');
  const [newCase, setNewCase] = useState<CaseType>(1);
  const [newChildren, setNewChildren] = useState(false);
  const [newMaxDays, setNewMaxDays] = useState(30);

  const loadReport = async () => {
    setLoadingReport(true);
    const data = await fetchLatestMonitorReport();
    setReport(data);
    setLoadingReport(false);
  };

  useEffect(() => {
    let active = true;
    fetchLatestMonitorReport().then((data) => {
      if (active) {
        setReport(data);
        setLoadingReport(false);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const addRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBenefit.trim()) return;
    const rule: MonitorRule = {
      id: `rule-${Date.now().toString(36)}`,
      name:
        newName.trim() ||
        `${titleCaseMedical(newBenefit)} (${newLocality || getProvinceName(newProvince)})`,
      benefit: newBenefit.trim(),
      province: newProvince,
      locality: newLocality.trim(),
      caseType: newCase,
      benefitForChildren: newChildren,
      maxDaysAlert: Math.max(0, Number(newMaxDays) || 30),
    };
    onChangeMonitorConfig({
      updatedAt: new Date().toISOString(),
      queries: [...monitorConfig.queries, rule],
    });
    setNewName('');
    onCopySuccess('Dodano regułę do monitor.config.json');
  };

  const removeRule = (id: string) => {
    onChangeMonitorConfig({
      updatedAt: new Date().toISOString(),
      queries: monitorConfig.queries.filter((q) => q.id !== id),
    });
  };

  const importFromWatchlist = () => {
    if (watchedSearches.length === 0) return;
    const existingKeys = new Set(
      monitorConfig.queries.map(
        (q) =>
          `${q.benefit.toUpperCase()}|${q.province}|${q.locality.toUpperCase()}|${q.caseType}|${q.benefitForChildren}`
      )
    );
    const additions: MonitorRule[] = [];
    for (const w of watchedSearches) {
      const key = `${w.params.benefit.toUpperCase()}|${w.params.province}|${w.params.locality.toUpperCase()}|${w.params.caseType}|${w.params.benefitForChildren}`;
      if (!existingKeys.has(key) && w.params.benefit.trim()) {
        additions.push({
          id: `rule-${w.id}`,
          name: w.label,
          benefit: w.params.benefit,
          province: w.params.province,
          locality: w.params.locality,
          caseType: w.params.caseType,
          benefitForChildren: w.params.benefitForChildren,
          maxDaysAlert: 30,
        });
      }
    }
    if (additions.length === 0) {
      onCopySuccess('Wszystkie obserwowane wyszukiwania są już w konfiguracji.');
      return;
    }
    onChangeMonitorConfig({
      updatedAt: new Date().toISOString(),
      queries: [...monitorConfig.queries, ...additions],
    });
    onCopySuccess(`Zaimportowano ${additions.length} reguł z Obserwowanych.`);
  };

  const configJson = JSON.stringify(monitorConfig, null, 2);

  const handleCopyConfig = async () => {
    await navigator.clipboard.writeText(configJson);
    setCopied(true);
    onCopySuccess('Skopiowano monitor.config.json do schowka');
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadConfig = () => {
    const blob = new Blob([configJson], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'monitor.config.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onCopySuccess('Pobrano plik monitor.config.json');
  };

  return (
    <section aria-label="Automatyczne alerty przez GitHub Actions">
      <div className="page-header">
        <div>
          <h1>Alerty GitHub Actions</h1>
          <p className="page-intro">
            Twój własny automatyczny monitoring terminów NFZ działający za darmo w repozytorium
            GitHub. Codziennie sprawdza API NFZ, aktualizuje raport i otwiera GitHub Issue (z
            powiadomieniem e-mail), gdy pojawi się szybszy termin.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={loadReport}
          disabled={loadingReport}
        >
          <RefreshCw size={15} />
          <span>Odśwież raport</span>
        </button>
      </div>

      {/* Sekcja 1: Ostatni raport wygenerowany przez GitHub Actions */}
      <div className="surface surface-padded" style={{ marginBottom: 'var(--space-5)' }}>
        <div className="section-header-row">
          <div>
            <h2>Ostatni raport z GitHub Actions</h2>
            {report && (
              <p className="wait-sub">
                Wygenerowano: {formatPolishDateTime(report.generatedAt)} · API NFZ v
                {report.apiVersion}
              </p>
            )}
          </div>
          <span className="nav-badge">public/data/latest-report.json</span>
        </div>

        {loadingReport ? (
          <p className="wait-sub">Wczytuję ostatni raport monitora…</p>
        ) : !report || report.items.length === 0 ? (
          <div className="empty-state" style={{ padding: 'var(--space-5)' }}>
            <span className="empty-icon">
              <BellRing size={24} />
            </span>
            <h3>Brak jeszcze automatycznego raportu</h3>
            <p>
              Po wypchnięciu repozytorium na GitHub uruchom workflow{' '}
              <code>NFZ Terminy Monitor</code> (albo lokalnie <code>npm run monitor</code>), aby
              wygenerować pierwszy raport.
            </p>
          </div>
        ) : (
          <div className="cards-stack">
            {report.items.map((item) => (
              <article
                key={item.id}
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
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 'var(--space-3)',
                  }}
                >
                  <div>
                    <h3 style={{ fontSize: 'var(--text-base)' }}>{item.name}</h3>
                    <p className="wait-sub">
                      {getProvinceName(item.province)}
                      {item.locality ? ` · ${titleCaseMedical(item.locality)}` : ''} ·{' '}
                      {item.caseType === 2 ? 'Pilny' : 'Stabilny'} · {item.totalCount} placówek
                    </p>
                  </div>

                  <div className="card-actions-group">
                    <span
                      className={`wait-badge tone-${
                        item.bestSortDays === null
                          ? 'unknown'
                          : item.bestSortDays <= 30
                          ? 'fast'
                          : item.bestSortDays <= 90
                          ? 'moderate'
                          : 'long'
                      }`}
                    >
                      Najlepszy: {item.bestLabel}
                    </span>

                    {item.deltaDays !== null && item.deltaDays < 0 && (
                      <span className="delta-pill improved">
                        <ArrowDownRight size={13} />
                        Szybciej o {formatDaysPolish(Math.abs(item.deltaDays))}
                      </span>
                    )}

                    {item.alertTriggered && (
                      <span className="delta-pill improved">Alert aktywny</span>
                    )}
                  </div>
                </div>

                {item.topClinics.length > 0 && (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                      gap: 'var(--space-2)',
                    }}
                  >
                    {item.topClinics.slice(0, 3).map((c) => (
                      <div
                        key={c.id}
                        style={{
                          padding: 'var(--space-3)',
                          borderRadius: 'var(--radius-sm)',
                          background: 'var(--bg-surface-subtle)',
                          fontSize: 'var(--text-xs)',
                        }}
                      >
                        <div style={{ fontWeight: 700, color: 'var(--ink-primary)' }}>
                          {titleCaseMedical(c.provider)}
                        </div>
                        <div style={{ color: 'var(--ink-muted)', marginTop: 2 }}>
                          {titleCaseMedical(c.locality)} · {c.waitLabel}
                        </div>
                        {c.phone && (
                          <div style={{ color: 'var(--primary-600)', marginTop: 4, fontWeight: 600 }}>
                            Tel. {c.phone}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Sekcja 2: Kreator pliku monitor.config.json + instrukcja GitHub */}
      <div className="two-col-grid">
        <div className="surface surface-padded">
          <div className="section-header-row">
            <h2>Skonfiguruj monitorowane terminy</h2>
            {watchedSearches.length > 0 && (
              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={importFromWatchlist}
              >
                <Import size={15} />
                <span>Importuj z Obserwowanych</span>
              </button>
            )}
          </div>

          <form onSubmit={addRule} className="cards-stack" style={{ gap: 'var(--space-3)' }}>
            <div className="field">
              <label className="field-label" htmlFor="mon-benefit">
                Świadczenie NFZ
              </label>
              <input
                id="mon-benefit"
                type="text"
                className="input-control"
                value={newBenefit}
                onChange={(e) => setNewBenefit(e.target.value)}
                placeholder="np. ŚWIADCZENIA Z ZAKRESU ENDOKRYNOLOGII"
                required
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="mon-name">
                <span>Nazwa alertu</span>
                <span className="field-optional">(opcjonalne)</span>
              </label>
              <input
                id="mon-name"
                type="text"
                className="input-control"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="np. Endokrynolog Warszawa"
              />
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: 'var(--space-3)',
              }}
            >
              <div className="field">
                <label className="field-label" htmlFor="mon-province">
                  Województwo
                </label>
                <select
                  id="mon-province"
                  className="select-control"
                  value={newProvince}
                  onChange={(e) => setNewProvince(e.target.value)}
                >
                  {PROVINCES.map((p) => (
                    <option key={p.code || 'all'} value={p.code}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label className="field-label" htmlFor="mon-locality">
                  <span>Miejscowość</span>
                  <span className="field-optional">(opcjonalne)</span>
                </label>
                <input
                  id="mon-locality"
                  type="text"
                  className="input-control"
                  value={newLocality}
                  onChange={(e) => setNewLocality(e.target.value)}
                  placeholder="np. WARSZAWA"
                />
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: 'var(--space-3)',
              }}
            >
              <div className="field">
                <label className="field-label" htmlFor="mon-case">
                  Tryb skierowania
                </label>
                <select
                  id="mon-case"
                  className="select-control"
                  value={newCase}
                  onChange={(e) => setNewCase(Number(e.target.value) as CaseType)}
                >
                  <option value={1}>Stabilny (1)</option>
                  <option value={2}>Pilny (2)</option>
                </select>
              </div>

              <div className="field">
                <label className="field-label" htmlFor="mon-maxdays">
                  Alert, gdy czas ≤ (dni)
                </label>
                <input
                  id="mon-maxdays"
                  type="number"
                  min={0}
                  max={730}
                  className="input-control"
                  value={newMaxDays}
                  onChange={(e) => setNewMaxDays(Number(e.target.value))}
                />
              </div>
            </div>

            <label className="switch-row" htmlFor="mon-children">
              <input
                id="mon-children"
                type="checkbox"
                className="switch-input"
                checked={newChildren}
                onChange={(e) => setNewChildren(e.target.checked)}
              />
              <span className="switch-track" aria-hidden="true" />
              <span style={{ fontSize: 'var(--text-sm)', fontWeight: 600 }}>
                Tylko świadczenia dla dzieci
              </span>
            </label>

            <button type="submit" className="btn btn-primary">
              <Plus size={17} />
              <span>Dodaj regułę do konfiguracji</span>
            </button>
          </form>

          {monitorConfig.queries.length > 0 && (
            <div style={{ marginTop: 'var(--space-5)' }}>
              <h3 style={{ marginBottom: 'var(--space-3)' }}>
                Aktywne reguły ({monitorConfig.queries.length})
              </h3>
              <div className="cards-stack" style={{ gap: 'var(--space-2)' }}>
                {monitorConfig.queries.map((rule) => (
                  <div
                    key={rule.id}
                    className="stat-tile"
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 'var(--space-3)',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>
                        {rule.name}
                      </div>
                      <div className="wait-sub" style={{ marginTop: 2 }}>
                        {getProvinceName(rule.province)}
                        {rule.locality ? ` · ${rule.locality}` : ''} · alert ≤ {rule.maxDaysAlert}{' '}
                        dni
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-tertiary btn-sm"
                      onClick={() => removeRule(rule.id)}
                      aria-label={`Usuń regułę ${rule.name}`}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Prawa kolumna: Gotowy JSON + instrukcja wdrożenia */}
        <div className="cards-stack">
          <div className="surface surface-padded">
            <div className="section-header-row">
              <h2>Plik monitor.config.json</h2>
              <div className="card-actions-group">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleCopyConfig}
                >
                  {copied ? <Check size={15} /> : <Copy size={15} />}
                  <span>{copied ? 'Skopiowano' : 'Kopiuj JSON'}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-soft btn-sm"
                  onClick={handleDownloadConfig}
                >
                  <Download size={15} />
                  <span>Pobierz plik</span>
                </button>
              </div>
            </div>
            <pre className="code-block">{configJson}</pre>
          </div>

          <div className="surface surface-padded">
            <h2 style={{ marginBottom: 'var(--space-3)' }}>
              Jak włączyć hosting i alerty na GitHub?
            </h2>
            <ol className="steps-list">
              <li>
                <strong>Wrzuć repozytorium na GitHub</strong> (publiczne lub prywatne z GitHub
                Pages).
              </li>
              <li>
                <strong>Włącz GitHub Pages:</strong> w ustawieniach repozytorium wybierz{' '}
                <code>Settings → Pages → Source: GitHub Actions</code>. Workflow{' '}
                <code>.github/workflows/deploy.yml</code> automatycznie zbuduje i opublikuje
                aplikację.
              </li>
              <li>
                <strong>Zaktualizuj <code>monitor.config.json</code></strong> w głównym katalogu
                repozytorium (możesz użyć kreatora po lewej stronie).
              </li>
              <li>
                <strong>Włącz powiadomienia (Watch):</strong> kliknij <em>Watch → Participating
                and @mentions</em> lub <em>All Activity</em> na swoim repozytorium — gdy workflow{' '}
                <code>nfz-monitor.yml</code> wykryje krótszy termin, automatycznie otworzy
                GitHub Issue i wyśle Ci e-maila.
              </li>
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}
