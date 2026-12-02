import { useEffect, useState } from 'react';
import api, { errMsg } from '../api';
import StockTable from '../components/StockTable';
import Notice from '../components/Notice';

export default function Watchlist() {
  const [stocks, setStocks] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/watchlist').then((r) => setStocks(r.data)).catch((e) => setError(errMsg(e)));
  }, []);

  // This table only shows saved stocks, so the star always removes
  const remove = async (symbol) => {
    try {
      await api.delete(`/watchlist/${encodeURIComponent(symbol)}`);
      setStocks(stocks.filter((s) => s.symbol !== symbol));
    } catch (e) { setError(errMsg(e)); }
  };

  return (
    <>
      <h1>Your watchlist</h1>
      <Notice />
      {error && <p className="error" role="alert">{error}</p>}
      {!stocks ? <p className="muted">Loading…</p> : stocks.length === 0
        ? <p className="empty">Nothing saved yet. Star a stock on the dashboard to add it here.</p>
        : <StockTable stocks={stocks} watched={stocks.map((s) => s.symbol)} onToggle={remove} />}
    </>
  );
}
