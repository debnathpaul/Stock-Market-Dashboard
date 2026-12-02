import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import authRoutes from './routes/auth.js';
import stockRoutes from './routes/stocks.js';
import watchlistRoutes from './routes/watchlist.js';
import { pool } from './db.js';

const app = express();
app.set('trust proxy', 1);
app.use(helmet());                                            // safe HTTP headers
app.use(cors({ origin: process.env.CLIENT_URL }));            // only our frontend may call the API
app.use(express.json({ limit: '10kb' }));
// Skip /stocks/suggest in the global limiter because typing fires frequent requests; it uses its own 100/min limiter
app.use('/api', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  skip: (req) => req.path === '/stocks/suggest',
}));
// Stricter limit on login/register to slow down password guessing
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 30 }));

app.use('/api/auth', authRoutes);
app.use('/api/stocks', stockRoutes);
app.use('/api/watchlist', watchlistRoutes);
app.get('/api/health', (req, res) => res.json({ ok: true }));

app.use((req, res) => res.status(404).json({ error: 'Route not found' }));

// Central error handler: log the real error, send a safe message
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.isYahoo ? 502 : 500).json({
    error: err.isYahoo
      ? 'Could not reach Yahoo Finance. Please try again shortly.'
      : 'Something went wrong on the server',
  });
});

const REQUIRED_ENV = ['JWT_SECRET', 'CLIENT_URL', 'DB_HOST', 'DB_USER', 'DB_NAME'];
const port = process.env.PORT || 5000;

async function start() {
  const missing = REQUIRED_ENV.filter((key) => !process.env[key]?.trim());
  if (missing.length) {
    console.error(`Startup failed: missing required environment variable(s): ${missing.join(', ')}`);
    process.exit(1);
  }

  try {
    await pool.query('SELECT 1');
  } catch (err) {
    console.error(`Startup failed: database connection check failed (${err.code || err.message})`);
    process.exit(1);
  }

  app.listen(port, () => console.log(`API running on http://localhost:${port}`));
}

start();
