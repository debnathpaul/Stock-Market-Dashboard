// Small hook: loads my watched symbols and gives a toggle function
import { useEffect, useState } from 'react';
import api, { errMsg } from '../api';

export default function useWatchlist(onError) {
  const [watched, setWatched] = useState([]);

  useEffect(() => {
    api.get('/watchlist').then((r) => setWatched(r.data.map((s) => s.symbol))).catch(() => {});
  }, []);

  const toggle = async (symbol) => {
    try {
      if (watched.includes(symbol)) {
        await api.delete(`/watchlist/${encodeURIComponent(symbol)}`);
        setWatched(watched.filter((s) => s !== symbol));
      } else {
        await api.post('/watchlist', { symbol });
        setWatched([...watched, symbol]);
      }
    } catch (e) { onError?.(errMsg(e)); }
  };
  return { watched, toggle };
}
