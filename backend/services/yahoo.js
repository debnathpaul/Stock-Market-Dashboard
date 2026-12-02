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

export async function getQuotes(symbols) {
  if (!symbols.length) return [];
  const raw = await yf.quote(symbols).catch(tagYahooError);
  const list = (Array.isArray(raw) ? raw : [raw]).filter(Boolean).map(clean);
  await saveStocks(list).catch((e) => console.error('DB save failed:', e.message)); // a DB hiccup shouldn't break the page
  return list;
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
