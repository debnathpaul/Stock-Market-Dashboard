# Stock Market Dashboard

Full stack app: **React (Vite) + Node/Express + MySQL**, with market data from **Yahoo Finance**.

## Features
Register/login (bcrypt + JWT, strong password rules with a live Weak/Good/Strong meter, confirm password, and show/hide password toggle), dashboard with market indices, popular stock list (name, symbol, price, change, % change), live search suggestions, per-user Recent searches (last 5 stocks kept in this browser), personal watchlist, and stock detail page with range-coloured price chart (1M / 6M / 1Y / 5Y), optional after-hours price, and key facts. Responsive, with light and dark themes.

## Prerequisites
Node.js 20 LTS or newer (includes npm), MySQL Server 5.7+, Git. Packages install locally in each folder's `node_modules` (never use `npm install -g`).

## Setup and run
```bash
# 1. Database
mysql -u root -p < database/schema.sql

# 2. Backend
cd backend
npm install
cp .env.example .env        # Windows: copy .env.example .env
# edit .env: set DB_PASSWORD and a long random JWT_SECRET
npm run dev                 # http://localhost:5000

# 3. Frontend (new terminal)
cd frontend
npm install
npm run dev                 # http://localhost:5173
```
Open http://localhost:5173, register an account, then log in.

## Deployment
Build the frontend with `npm run build` (output in `frontend/dist`). Set `VITE_API_URL` (frontend) to your deployed API URL and `CLIENT_URL` (backend) to your deployed frontend URL.

## Project structure
```
database/schema.sql           MySQL tables
backend/
  server.js                   app setup, startup checks, security middleware, error handler
  db.js                       MySQL connection pool
  middleware/auth.js          JWT check
  routes/                     auth.js, stocks.js, watchlist.js
  services/yahoo.js           ALL Yahoo Finance code
  utils/passwordRules.js      registration password strength rules
frontend/src/
  passwordRules.js            client-side password checklist and Weak/Good/Strong meter
  pages/                      AuthPage, Dashboard, Watchlist, StockDetail
  components/                 Navbar, StockTable, Notice, PasswordInput, SearchBox, useWatchlist
  context/AuthContext         logged-in user state
```

## Database schema
| Table | Columns | Purpose |
|---|---|---|
| users | id, name, email (unique), password_hash, created_at | Accounts; only bcrypt hashes stored |
| stocks | symbol (PK), name, exchange, currency, last_price, change_amount, change_percent, updated_at | Latest Yahoo data cached on each fetch |
| watchlist | id, user_id → users, symbol → stocks, added_at, UNIQUE(user_id, symbol) | Saved stocks per user |
| search_logs | id, user_id → users, query, created_at | Record of searches |

## API
| Method | Route | Auth | Purpose |
|---|---|---|---|
| GET | /api/health | no | Backend health check |
| POST | /api/auth/register | no | Create account |
| POST | /api/auth/login | no | Log in, returns JWT |
| GET | /api/stocks/overview | yes | Indices + popular stocks |
| GET | /api/stocks/search?q= | yes | Search stocks |
| GET | /api/stocks/suggest?q= | yes | Autocomplete suggestions while typing |
| GET | /api/stocks/quotes?symbols= | yes | Fresh quotes for up to 10 symbols |
| GET | /api/stocks/:symbol | yes | One quote |
| GET | /api/stocks/:symbol/history?range=1M\|6M\|1Y\|5Y | yes | Historical prices |
| GET / POST / DELETE | /api/watchlist, /api/watchlist/:symbol | yes | Manage watchlist |

## Yahoo Finance integration
- **Library:** [`yahoo-finance2`](https://www.npmjs.com/package/yahoo-finance2), an **unofficial, third-party** Node.js library. Yahoo Finance has no official public API; the library calls the same endpoints Yahoo's own website uses.
- **Methods used:** `quote()` (current price, change, volume, etc.), `search()` (find symbols and live suggestions), `chart()` (historical OHLC prices).
- **Where:** `backend/services/yahoo.js`. The frontend never calls Yahoo directly; it only calls our Express API.
- **Caching:** latest quote data is saved into the `stocks` table, and typing suggestions use a small 60-second in-memory cache.
- **Data type:** the price on the dashboard and stock pages is Yahoo's *latest available quote*. Delays depend on the exchange, and the data is not guaranteed to be real-time. Each stock page shows the time Yahoo last updated that price and the market state (open/closed).
- **Stock detail chart & after-hours price:** the chart colours the line green above and red below the start-of-range price, with a dashed baseline (`Start of range`) and a period change label above the chart. Charts are **historical** (daily closes; weekly for 5Y). When Yahoo provides `postMarket` fields, the stock detail page also shows the after-hours price under the main price (note that Yahoo's website may also show an overnight price that `yahoo-finance2` does not provide).
- **Limitations:** unofficial, so Yahoo can change or block it without notice; no guaranteed uptime or rate limit; for personal/educational use (check Yahoo's terms before any commercial use). If Yahoo is unreachable the API returns a clear 502 error message.

## Security
Passwords hashed with bcrypt (10 rounds); registration enforces 8–64 characters, uppercase, lowercase, number, special character, no spaces, a common-password list, no email-name substring, and matching `confirmPassword` on both client and server; JWT (7 days) for sessions; parameterised SQL queries (prevents SQL injection); input validation with express-validator and a symbol whitelist regex; helmet headers; CORS limited to the frontend URL; rate limiting (stricter on auth, dedicated 100/min limiter on `/api/stocks/suggest`); same error message for wrong email or password.
Known trade-off: the JWT is kept in `localStorage` for simplicity. HttpOnly cookies are safer against XSS and would be the next improvement.

## Third-party libraries
express, mysql2, bcryptjs, jsonwebtoken, cors, dotenv, yahoo-finance2, express-validator, helmet, express-rate-limit, nodemon, react, react-dom, react-router-dom, recharts, axios, vite, @vitejs/plugin-react. No trading features or real trading credentials are used.
