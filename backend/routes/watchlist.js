import { Router } from 'express';
import auth from '../middleware/auth.js';
import { pool } from '../db.js';
import { getQuotes } from '../services/yahoo.js';

const router = Router();
router.use(auth);
const SYMBOL_OK = /^[A-Za-z0-9.\-^=]{1,15}$/;

// List my watchlist with fresh prices
router.get('/', async (req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT symbol FROM watchlist WHERE user_id = ? ORDER BY added_at DESC', [req.user.id]);
    res.json(await getQuotes(rows.map((r) => r.symbol)));
  } catch (e) { next(e); }
});

// Add a stock
router.post('/', async (req, res, next) => {
  try {
    const symbol = String(req.body.symbol || '').trim().toUpperCase();
    if (!SYMBOL_OK.test(symbol)) return res.status(400).json({ error: 'Invalid symbol' });
    const [quote] = await getQuotes([symbol]); // confirms the stock exists + saves it in `stocks`
    if (!quote) return res.status(404).json({ error: 'Stock not found' });
    await pool.query('INSERT IGNORE INTO watchlist (user_id, symbol) VALUES (?, ?)', [req.user.id, quote.symbol]);
    res.status(201).json({ message: 'Added to watchlist', symbol: quote.symbol });
  } catch (e) { next(e); }
});

// Remove a stock
router.delete('/:symbol', async (req, res, next) => {
  try {
    const symbol = String(req.params.symbol || '').trim().toUpperCase();
    if (!SYMBOL_OK.test(symbol)) return res.status(400).json({ error: 'Invalid symbol' });
    await pool.query('DELETE FROM watchlist WHERE user_id = ? AND symbol = ?', [req.user.id, symbol]);
    res.json({ message: 'Removed from watchlist' });
  } catch (e) { next(e); }
});

export default router;
