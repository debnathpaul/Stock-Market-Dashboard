import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import auth from '../middleware/auth.js';
import { pool } from '../db.js';
import { getQuotes, searchStocks, suggestStocks, getHistory } from '../services/yahoo.js';

const router = Router();
router.use(auth); // every stock route needs login

// Separate per-minute limit for live typing suggestions (global /api limiter skips this route)
const suggestLimiter = rateLimit({ windowMs: 60 * 1000, limit: 100 });

const INDICES = ['^GSPC', '^DJI', '^IXIC', '^NSEI', '^BSESN'];
const POPULAR = ['AAPL', 'MSFT', 'GOOGL', 'AMZN', 'TSLA', 'NVDA', 'META', 'RELIANCE.NS', 'TCS.NS', 'INFY.NS'];
const SYMBOL_OK = /^[A-Za-z0-9.\-^=]{1,15}$/; // validation for any symbol coming from the user
const VALID_RANGES = ['1M', '6M', '1Y', '5Y'];

// Market overview: indices + popular stocks
router.get('/overview', async (req, res, next) => {
  try {
    const [indices, stocks] = await Promise.all([getQuotes(INDICES), getQuotes(POPULAR)]);
    res.json({ indices, stocks });
  } catch (e) { next(e); }
});

router.get('/search', async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    if (q.length < 1 || q.length > 50) return res.status(400).json({ error: 'Search text must be 1-50 characters' });
    await pool.query('INSERT INTO search_logs (user_id, query) VALUES (?, ?)', [req.user.id, q]);
    res.json(await searchStocks(q));
  } catch (e) { next(e); }
});

// Lightweight autocomplete suggestions (defined before /:symbol so "suggest" is not treated as a symbol)
router.get('/suggest', suggestLimiter, async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    if (q.length < 1 || q.length > 50) return res.status(400).json({ error: 'Search text must be 1-50 characters' });
    res.json(await suggestStocks(q));
  } catch (e) { next(e); }
});

// Fresh quotes for a comma-separated list of up to 10 symbols (defined before /:symbol)
router.get('/quotes', async (req, res, next) => {
  try {
    const raw = String(req.query.symbols || '').trim();
    if (!raw) return res.status(400).json({ error: 'Provide at least one symbol' });

    const list = raw.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
    if (!list.length || list.length > 10) {
      return res.status(400).json({ error: 'Provide between 1 and 10 symbols' });
    }
    if (!list.every((s) => SYMBOL_OK.test(s))) {
      return res.status(400).json({ error: 'Invalid symbol' });
    }

    const unique = [...new Set(list)];
    res.json(await getQuotes(unique));
  } catch (e) { next(e); }
});

router.get('/:symbol/history', async (req, res, next) => {
  try {
    if (!SYMBOL_OK.test(req.params.symbol)) return res.status(400).json({ error: 'Invalid symbol' });
    if (req.query.range !== undefined && !VALID_RANGES.includes(req.query.range)) {
      return res.status(400).json({ error: 'Invalid range' });
    }
    res.json(await getHistory(req.params.symbol.toUpperCase(), req.query.range));
  } catch (e) { next(e); }
});

router.get('/:symbol', async (req, res, next) => {
  try {
    if (!SYMBOL_OK.test(req.params.symbol)) return res.status(400).json({ error: 'Invalid symbol' });
    const [quote] = await getQuotes([req.params.symbol.toUpperCase()]);
    if (!quote) return res.status(404).json({ error: 'Stock not found' });
    res.json(quote);
  } catch (e) { next(e); }
});

export default router;
