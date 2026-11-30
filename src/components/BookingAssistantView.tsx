import {
  CalendarPlus,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  MessageSquarePlus,
  Phone,
  PhoneMissed,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import type { BookingEntry, BookingStatus, ChecklistState } from '../types/nfz';
import {
  formatPolishDateTime,
  generateIcsContent,
  normalizePhoneForTel,
  titleCaseMedical,
} from '../utils/formatters';

interface BookingAssistantViewProps {
  checklist: ChecklistState;
  onChangeChecklist: (next: ChecklistState) => void;
  bookings: BookingEntry[];
  onUpdateBooking: (id: string, patch: Partial<BookingEntry>) => void;
  onAddCallLog: (id: string, note: string) => void;
  onRemoveBooking: (id: string) => void;
  onExportIcs: (entry: BookingEntry) => void;
}

const CHECKLIST_ITEMS: ReadonlyArray<{ id: string; title: string; detail: string }> = [
  {
    id: 'eskierowanie_code',
    title: '4-cyfrowy kod e-Skierowania (z IKP / SMS / wydruku)',
    detail: 'Rejestracja poprosi o 4 cyfry kodu oraz Twój numer PESEL.',
  },
  {
    id: 'case_priority',
    title: 'Sprawdź tryb skierowania: stabilny czy pilny (CITO)',
    detail: 'Tryb „pilny” przyspiesza wizytę i wymaga adnotacji lekarza na skierowaniu.',
  },
  {
    id: 'special_rights',
    title: 'Dokumenty uprawniające do wizyty poza kolejnością (jeśli dotyczy)',
    detail: 'Np. Honorowy Dawca Krwi (ZHDK), orzeczenie o znacznym stopniu niepełnosprawności, ciąża.',
  },
  {
    id: 'preferred_slots',
    title: 'Zanotuj preferowane dni i godziny wizyty',
    detail: 'Ułatwi szybki wybór terminu podczas rozmowy z rejestracją.',
  },
  {
    id: 'reserve_list',
    title: 'Zapytaj o listę rezerwową na zwolnione terminy',
    detail: 'Wiele poradni dzwoni dzień wcześniej, gdy inny pacjent odwoła wizytę.',
  },
];

const STATUS_LABELS: Record<BookingStatus, string> = {
  to_call: 'Do obdzwonienia',
  no_answer: 'Nie odbierają / oddzwonić',
  waiting_list: 'Wpisany w kolejkę',
  booked: 'Wizyta umówiona',
  cancelled: 'Rezygnacja',
};

export function BookingAssistantView({
  checklist,
  onChangeChecklist,
  bookings,
  onUpdateBooking,
  onAddCallLog,
  onRemoveBooking,
  onExportIcs,
}: BookingAssistantViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | BookingStatus>('all');
  const [draftLogs, setDraftLogs] = useState<Record<string, string>>({});

  const toggleCheck = (id: string) => {
    const exists = checklist.checkedIds.includes(id);
    const checkedIds = exists
      ? checklist.checkedIds.filter((c) => c !== id)
      : [...checklist.checkedIds, id];
    onChangeChecklist({ ...checklist, checkedIds });
  };

  const completedCount = CHECKLIST_ITEMS.filter((i) =>
    checklist.checkedIds.includes(i.id)
  ).length;

  const filteredBookings =
    statusFilter === 'all'
      ? bookings
      : bookings.filter((b) => b.status === statusFilter);

  const handleDownloadIcs = (entry: BookingEntry) => {
    const content = generateIcsContent(entry);
    const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wizyta-nfz-${entry.appointmentDate || 'termin'}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onExportIcs(entry);
  };

  return (
    <section aria-label="Asystent umawiania wizyty NFZ">
      <div className="page-header">
        <div>
          <h1>Asystent umawiania wizyty</h1>
          <p className="page-intro">
            Przygotuj dane ze skierowania, dzwoń do wybranych przychodni po kolei, zapisuj notatki
            z rozmów i dodaj umówioną wizytę jednym kliknięciem do kalendarza.
          </p>
        </div>
      </div>

      <div className="two-col-grid">
        {/* Lewa kolumna: Checklista + lokalny schowek e-Skierowania + skrypt rozmowy */}
        <div className="cards-stack">
          <div className="surface surface-padded">
            <div className="section-header-row">
              <h2>Checklista przed telefonem</h2>
              <span className="nav-badge">
                {completedCount}/{CHECKLIST_ITEMS.length}
              </span>
            </div>

            <ul className="checklist-list">
              {CHECKLIST_ITEMS.map((item) => {
                const done = checklist.checkedIds.includes(item.id);
                return (
                  <li key={item.id}>
                    <label className={`checklist-item ${done ? 'is-done' : ''}`}>
                      <input
                        type="checkbox"
                        checked={done}
                        onChange={() => toggleCheck(item.id)}
                      />
                      <span>
                        <strong>{item.title}</strong>
                        <small>{item.detail}</small>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="surface surface-padded">
            <div className="section-header-row">
              <h2>Podręczne dane e-Skierowania</h2>
              <span
                className="meta-item"
                style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-muted)' }}
              >
                <Lock size={13} /> Tylko w tej przeglądarce
              </span>
            </div>

            <div className="cards-stack" style={{ gap: 'var(--space-3)' }}>
              <div className="field">
                <label className="field-label" htmlFor="referral-code">
                  <span>4-cyfrowy kod e-Skierowania</span>
                  <span className="field-optional">(opcjonalne)</span>
                </label>
                <input
                  id="referral-code"
                  type="text"
                  maxLength={12}
                  className="input-control"
                  placeholder="np. 4821"
                  value={checklist.referralCode}
                  onChange={(e) =>
                    onChangeChecklist({ ...checklist, referralCode: e.target.value })
                  }
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="referral-info">
                  <span>Rozpoznanie / poradnia ze skierowania</span>
                  <span className="field-optional">(opcjonalne)</span>
                </label>
                <input
                  id="referral-info"
                  type="text"
                  className="input-control"
                  placeholder="np. Poradnia endokrynologiczna — tryb stabilny"
                  value={checklist.referralInfo}
                  onChange={(e) =>
                    onChangeChecklist({ ...checklist, referralInfo: e.target.value })
                  }
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="preferred-hours">
                  <span>Twoje preferowane godziny wizyt</span>
                  <span className="field-optional">(opcjonalne)</span>
                </label>
                <input
                  id="preferred-hours"
                  type="text"
                  className="input-control"
                  placeholder="np. pon–śr po 15:00 lub piątki rano"
                  value={checklist.preferredHours}
                  onChange={(e) =>
                    onChangeChecklist({ ...checklist, preferredHours: e.target.value })
                  }
                />
              </div>

              <p className="wait-sub">
                Ze względów bezpieczeństwa nie wpisuj tutaj swojego numeru PESEL na wspólnym
                komputerze. Dane zapisywane są wyłącznie lokalnie w <code>localStorage</code>.
              </p>
            </div>
          </div>

          <div className="surface surface-padded">
            <h2 style={{ marginBottom: 'var(--space-3)' }}>O co zapytać rejestrację?</h2>
            <ol className="steps-list">
              <li>
                <strong>„Mam e-skierowanie do [poradni], tryb [stabilny/pilny].</strong> Jaki
                jest najbliższy wolny termin na pierwszą wizytę?”
              </li>
              <li>
                <strong>„Czy prowadzą Państwo listę rezerwową</strong> w razie odwołania wizyty
                przez innego pacjenta?”
              </li>
              <li>
                <strong>„Czy oprócz 4-cyfrowego kodu i PESEL</strong> potrzebuję zabrać na
                wizytę wcześniejsze wyniki badań?”
              </li>
              <li>
                <strong>Pamiętaj:</strong> na jedno e-skierowanie możesz wpisać się w danym
                momencie tylko na jedną listę oczekujących — jeśli znajdziesz szybszy termin,
                poproś pierwszą placówkę o wykreślenie.
              </li>
            </ol>
          </div>
        </div>

        {/* Prawa kolumna: Tracker obdzwanianych placówek */}
        <div className="surface surface-padded">
          <div className="section-header-row">
            <h2>Twoje kontakty z placówkami ({bookings.length})</h2>
            <select
              aria-label="Filtruj kontakty po statusie"
              className="select-control sort-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | BookingStatus)}
            >
              <option value="all">Wszystkie statusy</option>
              {(Object.keys(STATUS_LABELS) as BookingStatus[]).map((st) => (
                <option key={st} value={st}>
                  {STATUS_LABELS[st]}
                </option>
              ))}
            </select>
          </div>

          {filteredBookings.length === 0 ? (
            <div className="empty-state">
              <span className="empty-icon">
                <ClipboardCheck size={24} />
              </span>
              <h3>
                {bookings.length === 0
                  ? 'Brak dodanych placówek do obdzwonienia'
                  : 'Brak placówek o wybranym statusie'}
              </h3>
              <p>
                W zakładce Wyszukiwarka kliknij „Umawiaj wizytę” przy interesujących Cię
                przychodniach, aby wygodnie śledzić telefony, notatki i ustalony termin.
              </p>
            </div>
          ) : (
            <div className="cards-stack">
              {filteredBookings.map((entry) => {
                const tel = normalizePhoneForTel(entry.phone);
                const draftLog = draftLogs[entry.id] ?? '';

                return (
                  <article
                    key={entry.id}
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
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: 'var(--space-3)',
                      }}
                    >
                      <div>
                        <div className="clinic-benefit">{entry.benefit}</div>
                        <h3 style={{ fontSize: 'var(--text-base)' }}>
                          {titleCaseMedical(entry.provider)}
                        </h3>
                        <p className="wait-sub">
                          {titleCaseMedical(entry.address)}, {titleCaseMedical(entry.locality)}
                        </p>
                      </div>
                      <span className={`status-pill status-${entry.status}`}>
                        {entry.status === 'booked' && <CheckCircle2 size={13} />}
                        {STATUS_LABELS[entry.status]}
                      </span>
                    </div>

                    {/* Akcje szybkiego telefonu i statusu */}
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                        gap: 'var(--space-3)',
                      }}
                    >
                      <div className="field">
                        <label className="field-label" htmlFor={`status-${entry.id}`}>
                          Status kontaktu
                        </label>
                        <select
                          id={`status-${entry.id}`}
                          className="select-control"
                          value={entry.status}
                          onChange={(e) =>
                            onUpdateBooking(entry.id, {
                              status: e.target.value as BookingStatus,
                            })
                          }
                        >
                          {(Object.keys(STATUS_LABELS) as BookingStatus[]).map((st) => (
                            <option key={st} value={st}>
                              {STATUS_LABELS[st]}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="field">
                        <label className="field-label" htmlFor={`date-${entry.id}`}>
                          <span>Termin wizyty</span>
                          <span className="field-optional">(opcjonalne)</span>
                        </label>
                        <input
                          id={`date-${entry.id}`}
                          type="date"
                          className="input-control"
                          value={entry.appointmentDate}
                          onChange={(e) =>
                            onUpdateBooking(entry.id, { appointmentDate: e.target.value })
                          }
                        />
                      </div>

                      <div className="field">
                        <label className="field-label" htmlFor={`time-${entry.id}`}>
                          <span>Godzina</span>
                          <span className="field-optional">(opcjonalne)</span>
                        </label>
                        <input
                          id={`time-${entry.id}`}
                          type="time"
                          className="input-control"
                          value={entry.appointmentTime}
                          onChange={(e) =>
                            onUpdateBooking(entry.id, { appointmentTime: e.target.value })
                          }
                        />
                      </div>
                    </div>

                    <div className="field">
                      <label className="field-label" htmlFor={`notes-${entry.id}`}>
                        <span>Notatki z rejestracji</span>
                        <span className="field-optional">(opcjonalne)</span>
                      </label>
                      <textarea
                        id={`notes-${entry.id}`}
                        className="textarea-control"
                        placeholder="np. Rejestracja czynna 8:00–14:00, nazwisko lekarza, piętro, potrzebne badania..."
                        value={entry.notes}
                        onChange={(e) =>
                          onUpdateBooking(entry.id, { notes: e.target.value })
                        }
                      />
                    </div>

                    {/* Szybki dziennik połączeń */}
                    <div
                      style={{
                        display: 'flex',
                        gap: 'var(--space-2)',
                        alignItems: 'center',
                      }}
                    >
                      <input
                        type="text"
                        className="input-control"
                        style={{ minHeight: 38, fontSize: 'var(--text-sm)' }}
                        placeholder="Dodaj krótki wpis z rozmowy (np. zajęte, zadzwonić jutro o 8:00)..."
                        value={draftLog}
                        onChange={(e) =>
                          setDraftLogs((prev) => ({ ...prev, [entry.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && draftLog.trim()) {
                            e.preventDefault();
                            onAddCallLog(entry.id, draftLog.trim());
                            setDraftLogs((prev) => ({ ...prev, [entry.id]: '' }));
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={!draftLog.trim()}
                        onClick={() => {
                          onAddCallLog(entry.id, draftLog.trim());
                          setDraftLogs((prev) => ({ ...prev, [entry.id]: '' }));
                        }}
                      >
                        <MessageSquarePlus size={15} />
                        <span>Zapisz wpis</span>
                      </button>
                    </div>

                    {entry.callLogs.length > 0 && (
                      <div
                        style={{
                          padding: 'var(--space-3)',
                          borderRadius: 'var(--radius-sm)',
                          background: 'var(--bg-surface-subtle)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                        }}
                      >
                        {entry.callLogs.slice(0, 4).map((log) => (
                          <div
                            key={log.id}
                            style={{
                              fontSize: 'var(--text-xs)',
                              color: 'var(--ink-secondary)',
                            }}
                          >
                            <strong>{formatPolishDateTime(log.timestamp)}:</strong> {log.note}
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="card-actions-group">
                      {tel && entry.phone && (
                        <a href={`tel:${tel}`} className="btn btn-soft btn-sm">
                          <Phone size={14} />
                          <span>Zadzwoń: {entry.phone}</span>
                        </a>
                      )}

                      <button
                        type="button"
                        className="btn btn-tertiary btn-sm"
                        onClick={() => {
                          onUpdateBooking(entry.id, { status: 'no_answer' });
                          onAddCallLog(entry.id, 'Brak odpowiedzi — do ponownego telefonu');
                        }}
                      >
                        <PhoneMissed size={14} />
                        <span>Nie odebrali</span>
                      </button>

                      {entry.appointmentDate && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleDownloadIcs(entry)}
                        >
                          <CalendarPlus size={14} />
                          <span>Dodaj do kalendarza (.ics)</span>
                        </button>
                      )}

                      <button
                        type="button"
                        className="btn btn-tertiary btn-sm"
                        onClick={() => onRemoveBooking(entry.id)}
                      >
                        <Trash2 size={14} />
                        <span>Usuń</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
