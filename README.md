# monteCore

**Skill or luck?** Find out if a trading strategy actually works.

[Live app](https://monte-core.vercel.app) · [Run it locally](#run-it-locally) · [API](#api)

<p align="center">
  <a href="docs/demo.mp4"><img src="docs/demo.webp" alt="monteCore demo: a backtest compared with buy and hold, random strategies, and simulated futures" width="100%"></a>
  <br><sub><a href="docs/demo.mp4">Watch with sound</a></sub>
</p>

A backtest that made 34% looks great until you learn that holding the stock made 77%. monteCore runs the backtest, then tries to prove it was luck.

## The three checks

| Check | What it asks | Passes when |
|---|---|---|
| **Beats holding** | Was it better than doing nothing? | Its Sharpe ratio is higher than buy and hold |
| **Beats random timing** | Would random trades have done as well? | It beats about 95% of 2,000 random strategies that trade about as often |
| **Works on new data** | Does it hold up on days it never saw? | It is tuned on 252 days, traded on the next 63, rolled forward, and still has a positive Sharpe above holding's |

The landing page runs 8 backtests on Apple and NVIDIA from 2020 to now, trading costs included, and updates itself as new prices come in. On 2020 to 2022 prices, none of them passed all three.

## What else it does

- **Four strategies:** moving average crossover, RSI, Bollinger Bands and mean reversion, all with adjustable settings
- **Real costs:** commission and slippage come out of every trade
- **Monte Carlo:** resamples the strategy's own daily returns into up to 5,000 simulated years, sharpening on screen as more finish
- **Any ticker** that yfinance supports

## Run it locally

You need Python 3 and Node.js.

```bash
# Backend: http://localhost:8000
cd backend
pip install -r requirements.txt
uvicorn main:app --reload
```

```bash
# Frontend: http://localhost:3000 (second terminal)
cd frontend
npm install
npm run dev
```

Set `NEXT_PUBLIC_API_URL` if the backend runs somewhere other than `http://localhost:8000`.

```bash
# Tests
cd backend
pip install pytest
pytest tests
```

## API

| Endpoint | Returns |
|---|---|
| `POST /backtest` | Equity curve, Sharpe, drawdown, benchmark and the first 100 simulations |
| `POST /simulate` | More simulations for the same settings |
| `POST /validate` | The luck test and the walk-forward test, each with a `passed` flag |
| `GET /stocks` | Prices and small charts for the watchlist |
| `GET /examples` | The landing page's 8 backtests, rerun when prices change |

```json
{
  "symbol": "AAPL",
  "strategy": "moving_average",
  "short_window": 20,
  "long_window": 50,
  "n_simulations": 100,
  "commission": 0.001,
  "slippage": 0.0005
}
```

`strategy` is `moving_average`, `rsi`, `bollinger_bands` or `mean_reversion`.

## Where things live

```
backend/
  strategies/     signals for the four strategies
  engine/         positions, costs and the equity curve
  metrics/        Sharpe, drawdown, total return
  monte_carlo/    bootstrap simulation
  validation/     benchmark, luck test, walk-forward test
frontend/
  app/            landing page and the dashboard at /app
  components/     chart, checks, outlook, trade ticket, watchlist
```

Built with FastAPI, NumPy, pandas, Next.js 16 and TypeScript. The backend deploys anywhere that reads a `Procfile`, the frontend on Vercel.

<sub>For learning only. Not financial advice.</sub>
