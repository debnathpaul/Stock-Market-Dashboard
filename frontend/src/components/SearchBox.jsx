import { useEffect, useId, useRef, useState } from 'react';
import api, { errMsg } from '../api';

// Search input with debounced live stock suggestions and a clear (X) button
export default function SearchBox({ value, onChange, onSelect, onSubmit, onClear }) {
  const listId = useId();
  const boxRef = useRef(null);
  const inputRef = useRef(null);

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  // Close the dropdown when clicking anywhere outside the search box
  useEffect(() => {
    const onDocClick = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) {
        setOpen(false);
        setActive(-1);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Debounce typing by 300 ms and cancel older in-flight requests
  useEffect(() => {
    const trimmed = value.trim();
    if (!trimmed) {
      setItems([]);
      setLoading(false);
      setError('');
      setOpen(false);
      setActive(-1);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError('');
    setOpen(true);

    const timer = setTimeout(async () => {
      try {
        const { data } = await api.get('/stocks/suggest', {
          params: { q: trimmed },
          signal: controller.signal,
        });
        setItems(Array.isArray(data) ? data : []);
        setActive(-1);
        setLoading(false);
      } catch (err) {
        // Ignore cancellations from typing a newer character
        if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
        setItems([]);
        setError(errMsg(err));
        setLoading(false);
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [value]);

  const pick = (symbol) => {
    setOpen(false);
    setActive(-1);
    // Let the parent decide what happens when a suggestion is chosen
    onSelect?.(symbol);
  };

  const handleClear = () => {
    setItems([]);
    setError('');
    setOpen(false);
    setActive(-1);
    onClear();
    inputRef.current?.focus();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      if (!open && (items.length || loading || error)) setOpen(true);
      if (items.length) {
        e.preventDefault();
        setActive((i) => (i + 1) % items.length);
      }
    } else if (e.key === 'ArrowUp') {
      if (items.length) {
        e.preventDefault();
        setActive((i) => (i <= 0 ? items.length - 1 : i - 1));
      }
    } else if (e.key === 'Enter') {
      if (open && active >= 0 && items[active]) {
        e.preventDefault();
        pick(items[active].symbol);
      } else {
        setOpen(false);
        setActive(-1);
        if (onSubmit) {
          e.preventDefault();
          onSubmit(e);
        }
      }
    } else if (e.key === 'Escape') {
      if (open) {
        e.preventDefault();
        setOpen(false);
        setActive(-1);
      }
    }
  };

  // Close when focus moves outside the search box (for example, tabbing to the Search button)
  const handleBlur = (e) => {
    if (!boxRef.current?.contains(e.relatedTarget)) {
      setOpen(false);
      setActive(-1);
    }
  };

  const showDropdown = open && value.trim().length > 0;

  return (
    <div className="search-box" ref={boxRef} onBlur={handleBlur}>
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        onFocus={() => {
          if (value.trim() && (items.length || loading || error)) setOpen(true);
        }}
        placeholder="Search a company or symbol, e.g. Apple or TCS"
        aria-label="Search stocks"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showDropdown}
        aria-controls={listId}
        aria-activedescendant={showDropdown && active >= 0 && items[active] ? `${listId}-${active}` : undefined}
        autoComplete="off"
      />

      {value.length > 0 && (
        <button
          type="button"
          className="search-clear"
          aria-label="Clear search"
          onClick={handleClear}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      )}

      {showDropdown && (
        <div className="suggest-dropdown">
          {loading && <div className="suggest-msg">Searching…</div>}
          {!loading && error && <div className="suggest-msg err" role="alert">{error}</div>}
          {!loading && !error && items.length === 0 && (
            <div className="suggest-msg">No matches found</div>
          )}
          <ul id={listId} role="listbox" className="suggest-list" hidden={loading || Boolean(error) || items.length === 0}>
            {items.map((item, idx) => (
              <li
                key={item.symbol}
                id={`${listId}-${idx}`}
                role="option"
                aria-selected={idx === active}
                className={`suggest-item ${idx === active ? 'active' : ''}`}
                onMouseDown={(e) => {
                  // Run before input blur cancels the click
                  e.preventDefault();
                  pick(item.symbol);
                }}
              >
                <strong className="suggest-sym">{item.symbol}</strong>
                <span className="suggest-name">{item.name}</span>
                {item.exchange && <small className="suggest-exch">{item.exchange}</small>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
