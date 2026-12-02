# Stock Market Dashboard

A full-stack stock tracking dashboard built with React, Express, and MySQL. It provides Yahoo Finance quotes and history for learning and tracking purposes; it does not place trades.

## Features

- Register and log in with email and password.
- Explore five market indices and a list of popular stocks.
- Search by company or symbol, with debounced live suggestions.
- View search results and up to five recent search selections. Recent selections are stored in this browser, separately for each logged-in user.
- Maintain a personal watchlist stored in MySQL.
- Open a stock detail page with its regular-market quote, market status, quote time, and key facts.
- View historical closing prices over 1M, 6M, 1Y, or 5Y. The chart compares prices with the first close in the selected range and marks that baseline; five-year history is weekly.
- Show an after-hours quote on the stock detail page only when Yahoo returns post-market data.
- Responsive layout with light and dark colors following the system color scheme.

## Technology

- **Frontend:** React 18, React Router, Recharts, Axios, and Vite.
- **Backend:** Node.js, Express, and `yahoo-finance2`.
- **Database:** MySQL using `mysql2`.
- **Authentication:** bcryptjs password hashes and seven-day JWTs.

## Requirements

- Node.js 20 LTS or later and npm.
- MySQL Server 5.7 or later.
- Git.

Dependencies are installed locally in `backend/node_modules` and `frontend/node_modules`; global npm installs are not needed.

## Run locally

### 1. Create the database

From the repository root, import the schema using a shell that supports input redirection:

```sh
mysql -u root -p < database/schema.sql
```

In Windows PowerShell, run the same command through Command Prompt:

```powershell
cmd /c "mysql -u root -p < database\schema.sql"
```

The script creates the `stock_dashboard` database and its tables.

### 2. Configure and start the backend

```sh
cd backend
npm install
```

Copy `backend/.env.example` to `backend/.env` (PowerShell: `Copy-Item .env.example .env`) and set the database password and a long, random `JWT_SECRET`. The backend checks its required configuration and database connection before listening.

```sh
npm run dev
```

The API listens on `http://localhost:5000` by default. Check it at `http://localhost:5000/api/health`.

### 3. Start the frontend

In a second terminal:

```sh
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`, create an account, and log in. During development, Vite forwards `/api` requests to the backend at `http://localhost:5000`.

## Configuration

### Backend (`backend/.env`)

| Variable | Required | Purpose |
|---|---|---|
| `PORT` | No | API port; defaults to `5000`. |
| `CLIENT_URL` | Yes | Exact frontend origin allowed by CORS; locally, `http://localhost:5173`. |
| `DB_HOST` | Yes | MySQL host, commonly `localhost`. |
| `DB_USER` | Yes | MySQL user. |
| `DB_PASSWORD` | No | MySQL password; set it when the MySQL account requires one. |
| `DB_NAME` | Yes | Database name; the provided schema creates `stock_dashboard`. |
| `JWT_SECRET` | Yes | Long, random secret used to sign login tokens. |

### Frontend

`frontend/.env.example` documents `VITE_API_URL` for deployment. If it is unset, the frontend uses `/api` (which Vite proxies during local development). For a deployed frontend, set `VITE_API_URL` to the backend API base URL, including `/api`, before building.

## API

All routes are prefixed with `/api`. Routes marked **Yes** require `Authorization: Bearer <token>`.

| Method | Route | Auth | Description |
|---|---|---:|---|
| `GET` | `/health` | No | Backend health check. |
| `POST` | `/auth/register` | No | Register with `name`, `email`, `password`, and `confirmPassword`; returns a token and user. |
| `POST` | `/auth/login` | No | Log in with `email` and `password`; returns a token and user. |
| `GET` | `/stocks/overview` | Yes | Fetch market indices and popular stocks. |
| `GET` | `/stocks/search?q=Apple` | Yes | Search stocks; search terms are recorded for the signed-in user. |
| `GET` | `/stocks/suggest?q=Apple` | Yes | Fetch autocomplete suggestions. |
| `GET` | `/stocks/quotes?symbols=AAPL,MSFT` | Yes | Fetch quotes for 1–10 comma-separated symbols. |
| `GET` | `/stocks/:symbol` | Yes | Fetch a stock quote. |
| `GET` | `/stocks/:symbol/history?range=6M` | Yes | Fetch closing-price history for `1M`, `6M`, `1Y`, or `5Y`. |
| `GET` | `/watchlist` | Yes | Fetch the signed-in user's watchlist with fresh quotes. |
| `POST` | `/watchlist` | Yes | Add a stock; JSON body: `{"symbol":"AAPL"}`. |
| `DELETE` | `/watchlist/:symbol` | Yes | Remove a stock from the signed-in user's watchlist. |

Stock symbols and history ranges are validated by the API. Autocomplete suggestions have a separate limit of 100 requests per minute; other API routes have a 300-request-per-15-minute limit, with an additional 30-request-per-15-minute limit on authentication routes.

## Data and database

`database/schema.sql` creates:

| Table | Purpose |
|---|---|
| `users` | Account name, unique email, bcrypt password hash, and creation time. |
| `stocks` | Latest fetched quote fields, keyed by symbol. |
| `watchlist` | User-to-stock associations with a unique user/symbol pair. |
| `search_logs` | Search terms submitted through the stock search endpoint. |

Quote requests update the `stocks` table. The dashboard's recent selections are kept in browser `localStorage`, not in the database. Suggestions are cached in backend memory for 60 seconds (up to approximately 100 queries); this cache is cleared when the backend restarts.

## Yahoo Finance data

Yahoo Finance is accessed only by `backend/services/yahoo.js` through the unofficial third-party `yahoo-finance2` package. The browser calls the Express API, not Yahoo directly. The backend uses Yahoo quote, search, and chart data.

The main displayed price and its change are regular-market quote fields. The stock detail chart is historical closing-price data: daily for 1M, 6M, and 1Y, and weekly for 5Y. Its period change is measured from the first close in the selected range. After-hours details use Yahoo's `postMarket` fields when present; no overnight price is estimated or inferred.

Quote delays and availability vary by exchange. Yahoo can change or limit its endpoints, and the project does not guarantee real-time data or uptime. Yahoo request failures are returned as a 502 API error.

## Railway deployment

This repository can run as two Railway services from one GitHub repository. Set each service's root directory so Railway builds the correct app:

| Service | Root directory | Build command | Start command |
|---|---|---|---|
| Backend API | `backend` | `npm install` | `npm start` |
| Frontend | `frontend` | `npm run build` | `npm start` |

The frontend start command serves Vite's `dist` output and falls back to `index.html` for React Router pages such as `/register` and `/stock/AAPL`.

Set these backend variables in Railway: `CLIENT_URL` (the frontend's exact public origin, without a trailing slash), `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL`, and `JWT_SECRET`. Set `DB_NAME` to the TiDB database containing the app tables. Set `PORT` only if the platform does not provide it.

After Railway assigns public domains, set the frontend service variable `VITE_API_URL` to the backend public URL ending in `/api`. Deploy the frontend, then set backend `CLIENT_URL` to the frontend public origin and redeploy the backend. Keep `.env` files and secrets out of source control.

## Security notes

- Passwords are hashed with bcryptjs using 10 rounds. Registration validates password length (8–64 characters), case, digits, a special character, spaces, common passwords, and inclusion of the email name when its local part is at least four characters; the confirmation must match.
- JWTs expire after seven days. The frontend stores the token in `localStorage` and sends it as a bearer token. This is simple for a learning project; HttpOnly cookies provide stronger protection against token theft through XSS.
- The API uses parameterized SQL queries, request validation, symbol validation, Helmet headers, CORS restricted to `CLIENT_URL`, and rate limits.
- Authentication returns the same error for an unknown email and an incorrect password.

## Project layout

```text
database/
  schema.sql                 Database and table definitions
backend/
  server.js                  Express setup, middleware, API mounts, startup checks
  db.js                      MySQL connection pool
  middleware/auth.js         JWT authentication middleware
  routes/
    auth.js                  Registration and login
    stocks.js                Overview, search, quotes, and history
    watchlist.js             Per-user watchlist
  services/yahoo.js          Yahoo Finance access, quote mapping, and cache
  utils/passwordRules.js     Server-side password validation
  .env.example               Backend configuration template
frontend/
  index.html                 Vite HTML entry
  vite.config.js             React plugin and local API proxy
  .env.example               Production API URL template
  src/
    App.jsx                  Routes and authentication gate
    api.js                   Axios client and bearer-token handling
    context/AuthContext.jsx  Login, registration, and logout state
    pages/                   AuthPage, Dashboard, StockDetail, Watchlist
    components/              Navbar, PasswordInput, SearchBox, StockTable, useWatchlist
    passwordRules.js         Client-side password checks and strength meter
    styles.css               Shared layout, responsive rules, and themes
```
