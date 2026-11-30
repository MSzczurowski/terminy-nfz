import { Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { titleCaseMedical } from '../utils/formatters';

interface ComboboxProps {
  id: string;
  label: string;
  optional?: boolean;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  fetchOptions: (query: string, signal: AbortSignal) => Promise<string[]>;
  minChars?: number;
  emptyHint?: string;
}

export function Combobox({
  id,
  label,
  optional = false,
  value,
  placeholder,
  onChange,
  fetchOptions,
  minChars = 2,
  emptyHint = 'Brak podpowiedzi w słowniku NFZ — możesz wyszukać wpisaną frazę.',
}: ComboboxProps) {
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [highlighted, setHighlighted] = useState(-1);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (!open) return;
    const trimmed = value.trim();
    if (trimmed.length < minChars) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const results = await fetchOptions(trimmed, controller.signal);
        if (!controller.signal.aborted) {
          setOptions(results);
          setHighlighted(-1);
        }
      } catch {
        if (!controller.signal.aborted) {
          setOptions([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 240);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [value, open, fetchOptions, minChars]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setOpen(true);
      return;
    }
    if (!open) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlighted((prev) => (prev < options.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlighted((prev) => (prev > 0 ? prev - 1 : options.length - 1));
    } else if (e.key === 'Enter' && highlighted >= 0 && options[highlighted]) {
      e.preventDefault();
      onChange(options[highlighted]);
      setOpen(false);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div className="field combobox-wrap" ref={wrapRef}>
      <label className="field-label" htmlFor={id}>
        <span>{label}</span>
        {optional && <span className="field-optional">(opcjonalne)</span>}
      </label>

      <div className="combobox-input-wrap">
        <span className="combobox-icon-left" aria-hidden="true">
          <Search size={16} strokeWidth={2} />
        </span>

        <input
          id={id}
          type="text"
          className="input-control combobox-input"
          value={value}
          placeholder={placeholder}
          autoComplete="off"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          aria-controls={`${id}-listbox`}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
        />

        {value && (
          <button
            type="button"
            className="combobox-clear"
            aria-label={`Wyczyść pole ${label}`}
            onClick={() => {
              onChange('');
              setOptions([]);
            }}
          >
            <X size={15} strokeWidth={2} />
          </button>
        )}
      </div>

      {open && value.trim().length >= minChars && (
        <div id={`${id}-listbox`} className="combobox-menu" role="listbox">
          {loading ? (
            <div className="combobox-status">Szukam podpowiedzi w słowniku NFZ…</div>
          ) : options.length === 0 ? (
            <div className="combobox-status">{emptyHint}</div>
          ) : (
            options.map((opt, idx) => (
              <button
                key={opt}
                type="button"
                role="option"
                aria-selected={highlighted === idx}
                className={`combobox-option ${highlighted === idx ? 'is-highlighted' : ''}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange(opt);
                  setOpen(false);
                }}
              >
                {titleCaseMedical(opt)}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
