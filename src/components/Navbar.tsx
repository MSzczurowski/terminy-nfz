import {
  Bell,
  Bookmark,
  CalendarHeart,
  ClipboardCheck,
  Monitor,
  Moon,
  Search,
  Sun,
} from 'lucide-react';
import type { AppTab, ThemePreference } from '../types/nfz';

interface NavbarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  themePreference: ThemePreference;
  onCycleTheme: () => void;
  watchlistCount: number;
  bookingsCount: number;
}

const THEME_LABELS: Record<ThemePreference, string> = {
  system: 'Motyw: Auto',
  light: 'Motyw: Jasny',
  dark: 'Motyw: Ciemny',
};

export function Navbar({
  activeTab,
  onSelectTab,
  themePreference,
  onCycleTheme,
  watchlistCount,
  bookingsCount,
}: NavbarProps) {
  const navItems: Array<{
    id: AppTab;
    label: string;
    mobileLabel: string;
    icon: typeof Search;
    badge?: number;
  }> = [
    { id: 'search', label: 'Wyszukiwarka', mobileLabel: 'Szukaj', icon: Search },
    {
      id: 'watchlist',
      label: 'Obserwowane',
      mobileLabel: 'Obserwowane',
      icon: Bookmark,
      badge: watchlistCount > 0 ? watchlistCount : undefined,
    },
    {
      id: 'assistant',
      label: 'Asystent wizyty',
      mobileLabel: 'Asystent',
      icon: ClipboardCheck,
      badge: bookingsCount > 0 ? bookingsCount : undefined,
    },
    { id: 'alerts', label: 'Alerty GitHub', mobileLabel: 'Alerty', icon: Bell },
  ];

  const ThemeIcon =
    themePreference === 'dark' ? Moon : themePreference === 'light' ? Sun : Monitor;

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <button
            type="button"
            className="brand"
            id="brand-home-btn"
            onClick={() => onSelectTab('search')}
          >
            <span className="brand-mark" aria-hidden="true">
              <CalendarHeart size={20} strokeWidth={2} />
            </span>
            <span>
              <span className="brand-name">Terminy NFZ</span>
              <span className="brand-sub">Aktualne kolejki · API v1.3</span>
            </span>
          </button>

          <nav className="desktop-nav" aria-label="Nawigacja główna">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  id={`nav-tab-${item.id}`}
                  type="button"
                  className={`nav-tab ${active ? 'is-active' : ''}`}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => onSelectTab(item.id)}
                >
                  <Icon size={17} strokeWidth={1.9} aria-hidden="true" />
                  <span>{item.label}</span>
                  {item.badge !== undefined && <span className="nav-badge">{item.badge}</span>}
                </button>
              );
            })}
          </nav>

          <div className="topbar-actions">
            <button
              type="button"
              id="theme-toggle-btn"
              className="theme-toggle"
              onClick={onCycleTheme}
              title="Przełącz motyw: Auto / Jasny / Ciemny"
              aria-label={THEME_LABELS[themePreference]}
            >
              <ThemeIcon size={15} strokeWidth={2} aria-hidden="true" />
              <span>{THEME_LABELS[themePreference]}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Tab Bar — ikony zawsze z podpisem dla pełnej czytelności */}
      <nav className="mobile-tabbar" aria-label="Nawigacja mobilna">
        <div className="mobile-tabbar-grid">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                id={`mobile-tab-${item.id}`}
                type="button"
                className={`mobile-tab ${active ? 'is-active' : ''}`}
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectTab(item.id)}
              >
                <Icon size={20} strokeWidth={active ? 2.2 : 1.8} aria-hidden="true" />
                <span>{item.mobileLabel}</span>
                {item.badge !== undefined && (
                  <span className="mobile-tab-dot" aria-label={`${item.badge} pozycji`}>
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
