import { Link, useNavigate } from 'react-router-dom';
import { num, signed, dir } from '../utils';

// Shared table for the dashboard, search results and watchlist
export default function StockTable({ stocks, watched, onToggle, onRowClick }) {
  const go = useNavigate();
  if (!stocks.length) return <p className="empty">No stocks to show yet.</p>;
  const handleRowClick = (symbol) => {
    if (onRowClick) onRowClick(symbol);
    else go(`/stock/${encodeURIComponent(symbol)}`);
  };
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr><th>Name</th><th>Symbol</th><th className="r">Price</th><th className="r">Change</th><th className="r">Change %</th><th></th></tr>
        </thead>
        <tbody>
          {stocks.map((s) => (
            <tr key={s.symbol} onClick={() => handleRowClick(s.symbol)}>
              <td>{s.name}</td>
              <td className="sym">
                <Link
                  to={`/stock/${encodeURIComponent(s.symbol)}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onRowClick) {
                      e.preventDefault();
                      onRowClick(s.symbol);
                    }
                  }}
                >
                  {s.symbol}
                </Link>
              </td>
              <td className="r">{num(s.price)} <small>{s.currency}</small></td>
              <td className={`r ${dir(s.change)}`}>{signed(s.change)}</td>
              <td className={`r ${dir(s.changePercent)}`}>{signed(s.changePercent)}%</td>
              <td className="r">
                <button
                  className={`star ${watched.includes(s.symbol) ? 'on' : ''}`}
                  aria-label={watched.includes(s.symbol) ? 'Remove from watchlist' : 'Add to watchlist'}
                  onClick={(e) => { e.stopPropagation(); onToggle(s.symbol); }}
                >
                  {watched.includes(s.symbol) ? '★' : '☆'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
