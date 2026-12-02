import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useAuth } from '../context/AuthContext';
import StockTable from '../components/StockTable';
import SearchBox from '../components/SearchBox';
import useWatchlist from '../components/useWatchlist';
import { num, signed, dir } from '../utils';

const INDEX_NAMES = { '^GSPC': 'S&P 500', '^DJI': 'Dow Jones', '^IXIC': 'Nasdaq', '^NSEI': 'Nifty 50', '^BSESN': 'Sensex' };
const MAX_RECENT = 5;
const historyKey = (userId) => `recentSearches:${userId}`;

// Read saved recent search symbols safely from localStorage
function loadHistory(userId) {
  if (!userId) return [];
  try {
    const raw = localStorage.getItem(historyKey(userId));
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed)
      ? parsed.filter((s) => typeof s === 'string' && s.trim()).slice(0, MAX_RECENT)
      : [];
  } catch {
    return [];
  }
}

// Save recent search symbols safely to localStorage
function saveHistory(userId, symbols) {
  if (!userId) return;
  try {
    if (!symbols.length) localStorage.removeItem(historyKey(userId));
    else localStorage.setItem(historyKey(userId), JSON.stringify(symbols));
  } catch {
    // Ignore storage errors (for example, private browsing quota limits)
  }
}

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [q, setQ] = useState('');
  const [results, setResults] = useState(null);
  const [searching, setSearching] = useState(false);
  const [recentSymbols, setRecentSymbols] = useState(() => loadHistory(user?.id));
  const [recentStocks, setRecentStocks] = useState(null);
  const [error, setError] = useState('');
  const resultsRef = useRef(null);
  const { watched, toggle } = useWatchlist(setError);

  useEffect(() => {
    api.get('/stocks/overview').then((r) => setData(r.data)).catch((e) => setError(errMsg(e)));
  }, []);

  // Load recent search symbols for the current user and fetch fresh quotes
  useEffect(() => {
    const saved = loadHistory(user?.id);
    setRecentSymbols(saved);
    if (!saved.length) {
      setRecentStocks([]);
      return;
    }

    let cancelled = false;
    setRecentStocks(null);
    api.get('/stocks/quotes', { params: { symbols: saved.join(',') } })
      .then((r) => {
        if (cancelled) return;
        const bySymbol = new Map((r.data || []).map((item) => [item.symbol.toUpperCase(), item]));
        // Preserve newest-first order and drop any symbol that no longer returns a quote
        const ordered = saved.map((s) => bySymbol.get(s.toUpperCase())).filter(Boolean);
        setRecentStocks(ordered);
        if (ordered.length !== saved.length) {
          const valid = ordered.map((item) => item.symbol);
          setRecentSymbols(valid);
          saveHistory(user?.id, valid);
        }
      })
      .catch(() => {
        if (!cancelled) setRecentStocks([]);
      });

    return () => { cancelled = true; };
  }, [user?.id]);

  // Scroll the Search results section into view after results are set if it is not visible
  useEffect(() => {
    if (!results || !resultsRef.current) return;
    const rect = resultsRef.current.getBoundingClientRect();
    const fits = rect.height <= window.innerHeight;
    const visible = fits
      ? rect.top >= 0 && rect.bottom <= window.innerHeight
      : rect.top >= 0 && rect.top < window.innerHeight;
    if (!visible) {
      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      resultsRef.current.scrollIntoView({
        behavior: reduceMotion ? 'auto' : 'smooth',
        block: fits ? 'nearest' : 'start',
      });
    }
  }, [results]);

  // Record a stock in per-user history (newest first, max 5, no duplicates) and open its page
  const openStock = (symbol) => {
    const sym = String(symbol || '').trim().toUpperCase();
    if (sym) {
      const current = loadHistory(user?.id);
      const next = [sym, ...current.filter((s) => s !== sym)].slice(0, MAX_RECENT);
      setRecentSymbols(next);
      saveHistory(user?.id, next);
    }
    navigate(`/stock/${encodeURIComponent(symbol)}`);
  };

  const clearHistory = () => {
    setRecentSymbols([]);
    setRecentStocks([]);
    saveHistory(user?.id, []);
  };

  const search = async (e) => {
    e.preventDefault();
    if (!q.trim()) return setResults(null);
    setError('');
    setSearching(true);
    setResults(null);
    try { setResults((await api.get('/stocks/search', { params: { q } })).data); }
    catch (err) { setError(errMsg(err)); }
    setSearching(false);
  };

  return (
    <>
      <h1>Welcome back, {user.name.split(' ')[0]}</h1>

      <form className="search" onSubmit={search}>
        <SearchBox
          value={q}
          onChange={setQ}
          onSelect={openStock}
          onSubmit={search}
          onClear={() => { setQ(''); setResults(null); setSearching(false); setError(''); }}
        />
        <button className="btn">Search</button>
      </form>

      {error && <p className="error" role="alert">{error}</p>}

      <section>
        <h2>Market overview</h2>
        {data && (data.indices.some((i) => i.isStale) || data.stocks.some((s) => s.isStale)) && (
          <p className="stale-notice" role="status">Yahoo Finance is temporarily unavailable. Showing previously saved prices where available.</p>
        )}
        {!data ? <p className="muted">Loading market data…</p> : (
          <div className="indices">
            {data.indices.map((i) => (
              <div className="index" key={i.symbol}>
                <span className="muted">{INDEX_NAMES[i.symbol] || i.name}</span>
                <strong>{num(i.price)}</strong>
                <span className={dir(i.change)}>{signed(i.change)} ({signed(i.changePercent)}%)</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {(searching || results) && (
        <section ref={resultsRef} className="search-results">
          <h2>Search results</h2>
          <p className="muted results-sub">Results for your search</p>
          {searching ? <p className="muted">Loading…</p> : (
            <StockTable stocks={results} watched={watched} onToggle={toggle} onRowClick={openStock} />
          )}
        </section>
      )}

      {recentSymbols.length > 0 && (
        <section className="recent-searches">
          <div className="section-head">
            <div>
              <h2>Recent searches</h2>
              <p className="muted results-sub">Stocks you opened from search</p>
            </div>
            <button type="button" className="link-btn" onClick={clearHistory}>
              Clear history
            </button>
          </div>
          {!recentStocks ? <p className="muted">Loading…</p> : (
            <StockTable stocks={recentStocks} watched={watched} onToggle={toggle} onRowClick={openStock} />
          )}
        </section>
      )}

      <section>
        <h2>Popular stocks</h2>
        {data && <StockTable stocks={data.stocks} watched={watched} onToggle={toggle} />}
        <p className="muted"><Link to="/watchlist">Open your watchlist</Link></p>
      </section>
    </>
  );
}
