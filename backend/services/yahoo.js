// All Yahoo Finance access lives here, using the unofficial "yahoo-finance2" library.
import YahooFinance from 'yahoo-finance2';
import { pool } from '../db.js';

const yf = new YahooFinance({ suppressNotices: ['yahooSurvey'] });

// Mark errors thrown by Yahoo Finance so server.js returns 502 only for them
function tagYahooError(err) {
  err.isYahoo = true;
  throw err;
}

// Keep only the fields our UI needs
const clean = (q) => ({
  symbol: q.symbol,
  name: q.shortName || q.longName || q.symbol,
  price: q.regularMarketPrice ?? null,
  change: q.regularMarketChange ?? null,
  changePercent: q.regularMarketChangePercent ?? null,
  currency: q.currency,
  exchange: q.fullExchangeName || q.exchange,
  marketState: q.marketState,            // REGULAR, CLOSED, PRE, POST ...
  extendedPrice: q.postMarketPrice ?? null,
  extendedChange: q.postMarketChange ?? null,
  extendedChangePercent: q.postMarketChangePercent ?? null,
  extendedTime: q.postMarketTime ?? null,
  extendedTimeZone: q.exchangeTimezoneName ?? null,
  extendedLabel: q.postMarketPrice != null ? 'After hours' : null,
  previousClose: q.regularMarketPreviousClose ?? null,
  open: q.regularMarketOpen ?? null,
  dayHigh: q.regularMarketDayHigh ?? null,
  dayLow: q.regularMarketDayLow ?? null,
  volume: q.regularMarketVolume ?? null,
  marketCap: q.marketCap ?? null,
  fiftyTwoWeekHigh: q.fiftyTwoWeekHigh ?? null,
  fiftyTwoWeekLow: q.fiftyTwoWeekLow ?? null,
  quoteTime: q.regularMarketTime ?? null, // when Yahoo last updated this price
});

// Save/update quotes in the stocks table
async function saveStocks(list) {
  for (const s of list) {
    await pool.query(
      `INSERT INTO stocks (symbol, name, exchange, currency, last_price, change_amount, change_percent)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE name=VALUES(name), exchange=VALUES(exchange), currency=VALUES(currency),
         last_price=VALUES(last_price), change_amount=VALUES(change_amount), change_percent=VALUES(change_percent)`,
      [s.symbol, s.name, s.exchange, s.currency, s.price, s.change, s.changePercent]
    );
  }
}

// Use the last successful quote saved in TiDB if Yahoo is temporarily unavailable.
async function loadCachedStocks(symbols) {
  if (!symbols.length) return [];
  const [rows] = await pool.query(
    `SELECT symbol, name, exchange, currency, last_price, change_amount, change_percent, updated_at
     FROM stocks WHERE symbol IN (?)`,
    [symbols]
  );
  return rows.map((row) => ({
    symbol: row.symbol,
    name: row.name || row.symbol,
    price: row.last_price == null ? null : Number(row.last_price),
    change: row.change_amount == null ? null : Number(row.change_amount),
    changePercent: row.change_percent == null ? null : Number(row.change_percent),
    currency: row.currency,
    exchange: row.exchange,
    marketState: 'UNKNOWN',
    extendedPrice: null,
    extendedChange: null,
    extendedChangePercent: null,
    extendedTime: null,
    extendedTimeZone: null,
    extendedLabel: null,
    previousClose: null,
    open: null,
    dayHigh: null,
    dayLow: null,
    volume: null,
    marketCap: null,
    fiftyTwoWeekHigh: null,
    fiftyTwoWeekLow: null,
    quoteTime: row.updated_at,
    isStale: true,
  }));
}

// ---- Fallback: build a quote from Yahoo's chart endpoint (no "crumb" needed) ----
// Yahoo sometimes answers the crumb request with 429 when it comes from a cloud server (e.g. Render).
// The chart endpoint does not need a crumb, so we can still show price, change, day range, volume, 52-week range.
// Not available through this route: market cap and after-hours price (shown as empty).
const dayKey = (date, tz) => new Date(date).toLocaleDateString('en-CA', { timeZone: tz || 'UTC' });

export function chartToQuote(symbol, r) {
  const m = r.meta;
  const rows = (r.quotes || []).filter((p) => p.close != null);
  const last = rows[rows.length - 1];
  // Previous close = last close from an earlier trading day than the latest price
  const lastIsToday = last && dayKey(last.date, m.exchangeTimezoneName) === dayKey(m.regularMarketTime, m.exchangeTimezoneName);
  const prev = lastIsToday ? rows[rows.length - 2]?.close : last?.close;
  const previousClose = prev ?? m.chartPreviousClose ?? m.previousClose ?? null;
  const price = m.regularMarketPrice ?? last?.close ?? null;
  const change = price != null && previousClose != null ? price - previousClose : null;
  const changePercent = change != null && previousClose ? (change / previousClose) * 100 : null;

  const now = Date.now();
  const inside = (p) => p && now >= new Date(p.start).getTime() && now < new Date(p.end).getTime();
  const tp = m.currentTradingPeriod || {};
  const marketState = inside(tp.regular) ? 'REGULAR' : inside(tp.pre) ? 'PRE' : inside(tp.post) ? 'POST' : 'CLOSED';

  return {
    symbol: m.symbol || symbol,
    name: m.shortName || m.longName || m.symbol || symbol,
    price,
    change,
    changePercent,
    currency: m.currency,
    exchange: m.fullExchangeName || m.exchangeName,
    marketState,
    extendedPrice: null,
    extendedChange: null,
    extendedChangePercent: null,
    extendedTime: null,
    extendedTimeZone: m.exchangeTimezoneName ?? null,
    extendedLabel: null,
    previousClose,
    open: last?.open ?? null,
    dayHigh: m.regularMarketDayHigh ?? null,
    dayLow: m.regularMarketDayLow ?? null,
    volume: m.regularMarketVolume ?? null,
    marketCap: null,
    fiftyTwoWeekHigh: m.fiftyTwoWeekHigh ?? null,
    fiftyTwoWeekLow: m.fiftyTwoWeekLow ?? null,
    quoteTime: m.regularMarketTime ?? null,
  };
}

async function quoteFromChart(symbol) {
  const period1 = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
  const r = await yf.chart(symbol, { period1, interval: '1d' });
  return chartToQuote(symbol, r);
}

// Small 60-second cache so repeated page loads do not hammer Yahoo (which causes 429s)
const quoteCache = new Map();
const QUOTE_TTL_MS = 60 * 1000;
// After a crumb failure, skip the normal quote call for a while and use the chart route directly
let crumbBlockedUntil = 0;

export async function getQuotes(symbols) {
  if (!symbols.length) return [];
  const out = new Map();
  const missing = [];
  for (const s of symbols) {
    const hit = quoteCache.get(s.toUpperCase());
    if (hit && hit.expiresAt > Date.now()) out.set(s.toUpperCase(), hit.quote);
    else missing.push(s);
  }

  if (missing.length) {
    let fresh = null;
    if (Date.now() >= crumbBlockedUntil) {
      try {
        const raw = await yf.quote(missing);
        fresh = (Array.isArray(raw) ? raw : [raw]).filter(Boolean).map(clean);
      } catch (e) {
        console.error('yf.quote failed, using chart fallback:', e.message);
        crumbBlockedUntil = Date.now() + 10 * 60 * 1000; // retry the normal route in 10 minutes
      }
    }
    if (!fresh) {
      const settled = await Promise.allSettled(missing.map(quoteFromChart));
      fresh = settled.filter((x) => x.status === 'fulfilled').map((x) => x.value);
      const failedSymbols = settled.flatMap((x, i) => x.status === 'rejected' ? [missing[i]] : []);
      if (failedSymbols.length) {
        const stale = await loadCachedStocks(failedSymbols).catch((e) => {
          console.error('Could not load saved quotes:', e.message);
          return [];
        });
        for (const q of stale) out.set(q.symbol.toUpperCase(), q);
      }
      const hasAnyRequestedQuote = symbols.some((s) => out.has(s.toUpperCase()));
      if (!fresh.length && !hasAnyRequestedQuote) {
        const firstError = settled.find((x) => x.status === 'rejected')?.reason;
        if (firstError) tagYahooError(firstError);
      }
    }
    for (const q of fresh) {
      out.set(q.symbol.toUpperCase(), q);
      quoteCache.set(q.symbol.toUpperCase(), { quote: q, expiresAt: Date.now() + QUOTE_TTL_MS });
    }
    await saveStocks(fresh).catch((e) => console.error('DB save failed:', e.message)); // a DB hiccup shouldn't break the page
  }

  // Keep the order the caller asked for
  return symbols.map((s) => out.get(s.toUpperCase())).filter(Boolean);
}

export async function searchStocks(query) {
  const r = await yf.search(query, { quotesCount: 8, newsCount: 0 }).catch(tagYahooError);
  const symbols = (r.quotes || [])
    .filter((x) => x.symbol && ['EQUITY', 'ETF', 'INDEX'].includes(x.quoteType))
    .map((x) => x.symbol);
  return getQuotes(symbols);
}

// Tiny in-memory cache for typing suggestions (max ~100 queries, 60s lifetime)
const suggestCache = new Map();
const SUGGEST_TTL_MS = 60 * 1000;
const SUGGEST_MAX_CACHE = 100;

export async function suggestStocks(query) {
  const key = query.toLowerCase();
  const cached = suggestCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.items;
  }
  if (cached) suggestCache.delete(key);

  const r = await yf.search(query, { quotesCount: 8, newsCount: 0 }).catch(tagYahooError);
  const items = (r.quotes || [])
    .filter((x) => x.symbol && ['EQUITY', 'ETF', 'INDEX'].includes(x.quoteType))
    .slice(0, 8)
    .map((x) => ({
      symbol: x.symbol,
      name: x.shortname || x.longname || x.symbol,
      exchange: x.exchDisp || x.exchange || '',
      type: x.quoteType,
    }));

  // Evict the oldest cached entry if we reach the max size
  if (suggestCache.size >= SUGGEST_MAX_CACHE) {
    suggestCache.delete(suggestCache.keys().next().value);
  }
  suggestCache.set(key, { items, expiresAt: Date.now() + SUGGEST_TTL_MS });
  return items;
}

const RANGE_DAYS = { '1M': 30, '6M': 182, '1Y': 365, '5Y': 1825 };

export async function getHistory(symbol, range = '6M') {
  const days = RANGE_DAYS[range] || RANGE_DAYS['6M'];
  const period1 = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const interval = days > 400 ? '1wk' : '1d';
  const r = await yf.chart(symbol, { period1, interval }).catch(tagYahooError);
  return r.quotes
    .filter((p) => p.close != null)
    .map((p) => ({ date: p.date, open: p.open, high: p.high, low: p.low, close: p.close, volume: p.volume }));
}
