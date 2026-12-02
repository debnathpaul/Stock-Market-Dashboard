import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine } from 'recharts';
import api, { errMsg } from '../api';
import Notice from '../components/Notice';
import useWatchlist from '../components/useWatchlist';
import { num, signed, dir, big, stateText } from '../utils';

const RANGES = ['1M', '6M', '1Y', '5Y'];

function PriceTooltip({ active, payload, label, baseline, currency }) {
  if (!active || !payload?.length || baseline == null) return null;

  const close = Number(payload[0].value);
  const change = close - baseline;
  const changePercent = baseline === 0 ? null : (change / baseline) * 100;
  const date = new Date(`${label}T00:00:00`);
  const dateText = Number.isNaN(date.getTime()) ? label : date.toLocaleDateString();

  return (
    <div className="chart-tooltip">
      <strong>{dateText}</strong>
      <span>{num(close)} {currency}</span>
      <span className={dir(change)}>
        From start: {signed(change)} {currency}
        {changePercent == null ? '' : ` (${signed(changePercent)}%)`}
      </span>
    </div>
  );
}

export default function StockDetail() {
  const { symbol } = useParams();
  const [quote, setQuote] = useState(null);
  const [history, setHistory] = useState(null);
  const [range, setRange] = useState('6M');
  const [error, setError] = useState('');
  const { watched, toggle } = useWatchlist(setError);

  const enc = encodeURIComponent(symbol);

  useEffect(() => {
    setQuote(null); setError('');
    api.get(`/stocks/${enc}`).then((r) => setQuote(r.data)).catch((e) => setError(errMsg(e)));
  }, [symbol]);

  useEffect(() => {
    setHistory(null);
    api.get(`/stocks/${enc}/history`, { params: { range } })
      .then((r) => setHistory(r.data.map((p) => ({ ...p, day: String(p.date).slice(0, 10) }))))
      .catch((e) => setError(errMsg(e)));
  }, [symbol, range]);

  if (error && !quote) return <><p className="error" role="alert">{error}</p><Link to="/">Back to dashboard</Link></>;
  if (!quote) return <p className="muted">Loading…</p>;

  const rows = [
    ['Previous close', num(quote.previousClose)], ['Open', num(quote.open)],
    ['Day range', `${num(quote.dayLow)} – ${num(quote.dayHigh)}`],
    ['52-week range', `${num(quote.fiftyTwoWeekLow)} – ${num(quote.fiftyTwoWeekHigh)}`],
    ['Volume', big(quote.volume)], ['Market cap', big(quote.marketCap)],
    ['Exchange', quote.exchange], ['Market status', stateText(quote.marketState)],
  ];
  const chartData = (history || [])
    .filter((point) => point.close != null && Number.isFinite(Number(point.close)))
    .map((point) => ({ ...point, close: Number(point.close) }));
  const baseline = chartData.length ? chartData[0].close : null;
  const lastClose = chartData.length ? chartData[chartData.length - 1].close : null;
  const periodChange = baseline == null ? null : lastClose - baseline;
  const periodChangePercent = baseline ? (periodChange / baseline) * 100 : null;
  const closes = chartData.map((point) => point.close);
  const dataMin = closes.length ? Math.min(...closes) : 0;
  const dataMax = closes.length ? Math.max(...closes) : 1;
  const padding = Math.max((dataMax - dataMin) * 0.05, Math.abs(dataMax) * 0.01, 0.01);
  const domainMin = dataMin - padding;
  const domainMax = dataMax + padding;
  const baselineOffset = baseline == null
    ? 50
    : Math.max(0, Math.min(1, (domainMax - baseline) / (domainMax - domainMin))) * 100;
  const extendedTime = quote.extendedTime ? new Date(quote.extendedTime) : null;
  const extendedTimeText = extendedTime && !Number.isNaN(extendedTime.getTime())
    ? new Intl.DateTimeFormat(undefined, {
      hour: 'numeric',
      minute: '2-digit',
      timeZone: quote.extendedTimeZone || undefined,
      timeZoneName: 'short',
    }).format(extendedTime)
    : null;

  return (
    <>
      <Link to="/">← Dashboard</Link>
      <div className="head">
        <div>
          <h1>{quote.name} <span className="muted">{quote.symbol}</span></h1>
          <p className="price">{num(quote.price)} <small>{quote.currency}</small>{' '}
            <span className={dir(quote.change)}>{signed(quote.change)} ({signed(quote.changePercent)}%)</span></p>
          {quote.extendedPrice != null && (
            <p className={`extended-price ${dir(quote.extendedChange)}`}>
              {quote.extendedLabel || 'Extended hours'}: {num(quote.extendedPrice)} {quote.currency}
              {quote.extendedChange != null && ` ${signed(quote.extendedChange)}`}
              {quote.extendedChangePercent != null && ` (${signed(quote.extendedChangePercent)}%)`}
              {extendedTimeText && ` at ${extendedTimeText}`}
            </p>
          )}
          <p className="muted">Last updated by Yahoo: {quote.quoteTime ? new Date(quote.quoteTime).toLocaleString() : 'unknown'}</p>
        </div>
        <button className="btn ghost" onClick={() => toggle(quote.symbol)}>
          {watched.includes(quote.symbol) ? '★ In watchlist' : '☆ Add to watchlist'}
        </button>
      </div>
      <Notice />
      {error && <p className="error" role="alert">{error}</p>}

      <div className="ranges">
        {RANGES.map((r) => (
          <button key={r} className={`btn ghost ${r === range ? 'active' : ''}`} onClick={() => setRange(r)}>{r}</button>
        ))}
      </div>
      {chartData.length > 0 && (
        <p className={`chart-period-change ${dir(periodChange)}`}>
          {periodChange > 0 ? '↑' : periodChange < 0 ? '↓' : '→'} {range}:{' '}
          {periodChangePercent == null ? '—' : `${signed(periodChangePercent)}%`}
          {' '}({signed(periodChange)} {quote.currency})
        </p>
      )}
      <div className="chart">
        {!history ? <p className="muted">Loading chart…</p> : chartData.length === 0 ? <p className="empty">No historical data available.</p> : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ left: 0, right: 8, top: 8 }}>
              <defs>
                <linearGradient id="stock-price-line-gradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" style={{ stopColor: 'var(--up)' }} />
                  <stop offset={`${baselineOffset}%`} style={{ stopColor: 'var(--up)' }} />
                  <stop offset={`${baselineOffset}%`} style={{ stopColor: 'var(--down)' }} />
                  <stop offset="100%" style={{ stopColor: 'var(--down)' }} />
                </linearGradient>
                <linearGradient id="stock-price-area-gradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopOpacity={0.12} style={{ stopColor: 'var(--up)' }} />
                  <stop offset={`${baselineOffset}%`} stopOpacity={0.12} style={{ stopColor: 'var(--up)' }} />
                  <stop offset={`${baselineOffset}%`} stopOpacity={0.12} style={{ stopColor: 'var(--down)' }} />
                  <stop offset="100%" stopOpacity={0.12} style={{ stopColor: 'var(--down)' }} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
              <XAxis dataKey="day" tick={{ fontSize: 12 }} minTickGap={40} />
              <YAxis domain={[domainMin, domainMax]} tick={{ fontSize: 12 }} width={56} />
              <Tooltip content={<PriceTooltip baseline={baseline} currency={quote.currency} />} />
              <Area type="monotone" dataKey="close" stroke="url(#stock-price-line-gradient)" fill="url(#stock-price-area-gradient)" strokeWidth={2} />
              <ReferenceLine
                y={baseline}
                stroke="var(--muted)"
                strokeDasharray="4 4"
                label={{ value: 'Start of range', position: 'insideTopRight', fill: 'var(--muted)', fontSize: 11 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
      <p className="muted">The chart shows daily closing prices (weekly for 5Y). It is historical data, not live.</p>

      <dl className="facts">
        {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
    </>
  );
}
