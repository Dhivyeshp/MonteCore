# monteCore — Quant Trading Backtesting + Monte Carlo Engine
<img width="949" height="479" alt="image" src="https://github.com/user-attachments/assets/846c2d71-47fb-4ff5-b8db-498ea66f9d55" />

## Overview

A full-stack quantitative trading platform that backtests moving average strategies on historical equity data, evaluates risk-adjusted performance, and runs progressive Monte Carlo simulations to model uncertainty.

**Stack:** Python (FastAPI) · Next.js 16 · TypeScript · yfinance · NumPy/Pandas

---

## Features

### 1. Backtesting Engine
- Load historical OHLCV data via `yfinance` (auto-fetched and cached to CSV)
- Moving average crossover strategy with configurable short/long windows
- Simulates positions, daily returns, and portfolio equity curve from $10,000
- **Transaction costs:** commission + slippage deducted on every position change

### 2. Performance Metrics
- Total return
- Sharpe ratio (annualized, 252 trading days)
- Maximum drawdown
- Full equity curve + daily returns

### 3. Monte Carlo Simulation
- Vectorized bootstrap resampling of historical strategy returns
- Progressive simulation: 100 → 500 → 1,000 → 5,000 paths
- **VaR 95% and VaR 99%** — worst-case portfolio value at each confidence level
- Scenario cards: Optimistic (90th pct), Median (50th pct), Conservative (10th pct)

### 4. Is It Real or Luck?
- **Buy and hold benchmark** on the equity chart and next to the main metrics
- **Luck test:** compares the strategy with 2,000 random ones that hold for the same number of days and trade about as often, but at random times
- **Walk-forward test:** picks the best settings on 252 past days, trades the next 63 unseen days, then rolls forward

### 5. Web Dashboard (Next.js + FastAPI)
- Portfolio value on a chart you can drag across, with 1M, 3M, 1Y and All ranges
- Buy and hold next to the chart and stats
- Pass or fail for each check, with details one click away
- Simulated year ahead that sharpens as more simulations finish

---

## Project Structure

```
quant-project/
│
├── backend/                       # Python — deploy to Railway / Render / Fly.io
│   ├── main.py                    # FastAPI server — /backtest and /simulate
│   ├── main_standalone.py         # Standalone CLI with matplotlib output
│   ├── requirements.txt           # pip dependencies
│   ├── Procfile                   # Start command for Railway/Heroku
│   ├── .env.example               # ALLOWED_ORIGINS env var template
│   ├── data/
│   │   └── data_loader.py         # yfinance fetch + CSV cache (auto-downloads)
│   ├── strategies/
│   │   └── moving_average.py      # SMA crossover signal generation
│   ├── engine/
│   │   └── backtester.py          # Position simulation + commission/slippage
│   ├── metrics/
│   │   └── performance.py         # Sharpe, drawdown, total return
│   ├── validation/                # Benchmark, luck test, walk-forward
│   ├── tests/
│   └── monte_carlo/
│       └── simulator.py           # Vectorized bootstrap MC (numpy matrix ops)
│
├── frontend/                      # Next.js — deploy to Vercel
│   ├── .env.local.example         # NEXT_PUBLIC_API_URL template
│   ├── app/
│   │   ├── page.tsx               # Landing page
│   │   ├── app/page.tsx           # Dashboard at /app
│   │   ├── layout.tsx             # Root layout and font
│   │   └── globals.css            # All styles
│   ├── components/
│   │   ├── PriceChart.tsx         # Value over time, drag to read any day
│   │   ├── Ticket.tsx             # Strategy, settings, run
│   │   ├── Stocks.tsx             # Watchlist
│   │   ├── Checks.tsx             # The three checks
│   │   └── Outlook.tsx            # Simulated year ahead
│   └── lib/
│       ├── example.json           # Saved backtests shown on the landing page
│       ├── format.ts
│       └── api.ts                 # runBacktest() + runSimulate() with AbortSignal
│
├── .gitignore
└── README.md
```

---

## API Endpoints

### `POST /backtest`
Full backtest + initial 100-sim MC run.

```json
Request:
{
  "symbol": "AAPL",
  "short_window": 20,
  "long_window": 50,
  "n_simulations": 100,
  "commission": 0.001,
  "slippage": 0.0005
}

Response:
{
  "sharpe": 0.84,
  "drawdown": -0.153,
  "total_return": 0.312,
  "equity_curve": [...],
  "dates": [...],
  "var_95": 9240.50,
  "var_99": 8870.10,
  "monte_carlo": [...],
  "paths": [[...], ...],
  "final_values": [...],
  "simulation_count": 100
}
```

### `POST /simulate`
MC-only progressive update — same request shape, returns only MC fields (no equity_curve/dates). Used for stages 500, 1000, 5000.

---

### `GET /stocks`
Last price, past-year change and a small price line for each watchlist stock. Stocks that fail to download are left out.

### `POST /validate`
Same request shape. Returns `luck_test` and `walk_forward`, each with a `passed` flag, or `available: false` and a `reason`. The luck test uses the settings you send. The walk-forward test searches its own settings, so it judges the type of strategy.

## How It Works

### Step 1 — Load Data
`yfinance` fetches OHLCV data. CSVs are cached in `data/` and auto-downloaded on first request for any ticker.

### Step 2 — Generate Signals
```
SMA_short > SMA_long  →  BUY  (position = 1)
SMA_short ≤ SMA_long  →  SELL (position = 0)
```

### Step 3 — Backtest
Simulate positions with lagged signals. Deduct `commission + slippage` on each trade entry/exit. Compute equity curve from $10,000 initial capital.

### Step 4 — Evaluate
Compute Sharpe ratio, max drawdown, total return.

### Step 5 — Monte Carlo
Bootstrap-resample daily strategy returns into 5,000 simulated 252-day paths (vectorized numpy). Compute VaR, percentile scenarios, and final value distribution.

### Step 6 — Progressive UI
On button click: stage 1 runs `/backtest` (100 sims, instant results), then stages 2–4 call `/simulate` at 500/1000/5000 sims — the chart fills in live as each stage completes.

---

## Local Development

```bash
# Backend
cd backend
pip install -r requirements.txt
uvicorn main:app --reload
# → http://localhost:8000

# Frontend (separate terminal)
cd frontend
npm install
cp .env.local.example .env.local   # uses http://localhost:8000 by default
npm run dev
# → http://localhost:3000
```

### Tests
```bash
cd backend
pip install pytest
pytest tests
```

## Deployment

### Backend → Railway / Render / Fly.io
1. Point the platform at the `backend/` directory
2. Set env var: `ALLOWED_ORIGINS=https://your-app.vercel.app`
3. Start command is already in `Procfile`: `uvicorn main:app --host 0.0.0.0 --port $PORT`

### Frontend → Vercel
1. Set root directory to `frontend/`
2. Set env var: `NEXT_PUBLIC_API_URL=https://your-backend.railway.app`
3. Deploy — Vercel auto-detects Next.js

---

## Supported Tickers
Search any ticker that yfinance supports. The watchlist shows AAPL, NVDA, TSLA, MSFT and SPY.

---

## Key Concepts

**Sharpe Ratio** — annualized return per unit of risk. Higher = better risk-adjusted performance.

**Max Drawdown** — largest peak-to-trough loss. Measures worst-case historical loss.

**Value at Risk (VaR)** — the portfolio value not expected to be breached with 95% / 99% confidence, derived from the Monte Carlo final value distribution.

**Bootstrap Monte Carlo** — resamples historical daily returns (with replacement) to simulate thousands of possible future equity paths without assuming a return distribution.

**Transaction Costs** — commission (e.g. 0.1%) + slippage (e.g. 0.05%) are deducted on every position change, giving a more realistic backtest.

---

## Future Improvements

- Portfolio optimization (multi-asset allocation)
- Real-time paper trading mode
- Parameter heatmap (is the best setting surrounded by bad ones?)

---

## Notes

This project is for **educational purposes only** and does not constitute financial advice.
