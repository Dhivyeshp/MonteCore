import threading
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import Optional
import pandas as pd
import numpy as np
from data.data_loader import load_data
from strategies.moving_average import generate_signals as sma_signals
from strategies.rsi import generate_signals as rsi_signals
from strategies.bollinger_bands import generate_signals as bb_signals
from strategies.mean_reversion import generate_signals as mr_signals
from engine.backtester import run_backtest
from metrics.performance import compute_sharpe, compute_drawdown, compute_total_return
from monte_carlo.simulator import run_simulation
from validation.benchmark import benchmark_payload
from validation.luck_test import run_luck_test
from validation.walk_forward import run_walk_forward

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

class BacktestRequest(BaseModel):
    # Also used as a file name, so only plain ticker characters are allowed
    symbol: str = Field(pattern=r"^[A-Z0-9^][A-Z0-9.=^-]{0,11}$")
    strategy: str = "moving_average"
    # SMA params
    short_window: int = 20
    long_window: int = 50
    # RSI params
    rsi_period: int = 14
    rsi_oversold: float = 30
    rsi_overbought: float = 70
    # Bollinger Bands params
    bb_window: int = 20
    bb_num_std: float = 2.0
    # Mean Reversion params
    mr_window: int = 20
    mr_z_threshold: float = 1.5
    # Common
    n_simulations: int = 100
    commission: float = 0.001
    slippage: float = 0.0005


def _load_prices(symbol: str) -> pd.DataFrame:
    try:
        return load_data(symbol)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


def _apply_strategy(df: pd.DataFrame, req: BacktestRequest) -> pd.DataFrame:
    if req.strategy == "rsi":
        return rsi_signals(df, req.rsi_period, req.rsi_oversold, req.rsi_overbought)
    elif req.strategy == "bollinger_bands":
        return bb_signals(df, req.bb_window, req.bb_num_std)
    elif req.strategy == "mean_reversion":
        return mr_signals(df, req.mr_window, req.mr_z_threshold)
    elif req.strategy == "moving_average":
        return sma_signals(df, req.short_window, req.long_window)
    else:
        raise HTTPException(status_code=400, detail=f"Unknown strategy: {req.strategy}")


# ── Shared helper ─────────────────────────────────────────────────────────────

def _build_mc_payload(sim_df: pd.DataFrame, initial_value: float, n_sim: int) -> dict:
    final_values = initial_value * sim_df.iloc[-1]
    final_values_sorted = final_values.sort_values()
    n = len(final_values_sorted)

    var_95 = float(np.percentile(final_values, 5))
    var_99 = float(np.percentile(final_values, 1))

    def downsample(col_idx, n_points=60):
        path = initial_value * sim_df[col_idx]
        idxs = np.linspace(0, len(path) - 1, n_points, dtype=int)
        return [round(float(path.iloc[i]), 2) for i in idxs]

    opt_col = final_values_sorted.index[int(0.90 * n)]
    med_col = final_values_sorted.index[int(0.50 * n)]
    con_col = final_values_sorted.index[int(0.10 * n)]

    mc_scenarios = [
        {"name": "Optimistic",   "label": "90th Percentile Path", "final_value": round(float(final_values[opt_col]), 2), "path": downsample(opt_col)},
        {"name": "Median",       "label": "50th Percentile Path", "final_value": round(float(final_values[med_col]), 2), "path": downsample(med_col)},
        {"name": "Conservative", "label": "10th Percentile Path", "final_value": round(float(final_values[con_col]), 2), "path": downsample(con_col)},
    ]

    n_chart = min(150, n_sim)
    chart_cols = np.random.choice(n_sim, n_chart, replace=False)
    chart_paths = []
    for col in chart_cols:
        path = initial_value * sim_df[col]
        idxs = np.linspace(0, len(path) - 1, 60, dtype=int)
        chart_paths.append([round(float(path.iloc[i]), 2) for i in idxs])

    return {
        "monte_carlo":      mc_scenarios,
        "paths":            chart_paths,
        "final_values":     [round(float(v), 2) for v in final_values.tolist()],
        "simulation_count": n_sim,
        "var_95":           var_95,
        "var_99":           var_99,
    }

# ── /backtest ─────────────────────────────────────────────────────────────────

@app.get("/")
def health_check():
    return {"status": "ok"}

WATCHLIST = ["AAPL", "NVDA", "TSLA", "MSFT", "SPY"]


@app.get("/stocks")
def stocks():
    """Last price, past-year change and a small price line for each watchlist stock."""
    out = []
    for symbol in WATCHLIST:
        try:
            close = load_data(symbol)["Close"].dropna().iloc[-252:]
        except Exception as e:   # one bad download should not empty the list
            print(f"Skipping {symbol}: {e}")
            continue
        points = close.iloc[np.linspace(0, len(close) - 1, min(40, len(close)), dtype=int)]
        out.append({
            "ticker": symbol,
            "date":   close.index[-1].strftime("%Y-%m-%d"),
            "price":  float(close.iloc[-1]),
            "change": float(close.iloc[-1] / close.iloc[0] - 1),
            "spark":  [round(float(v), 2) for v in points],
        })
    return out


EXAMPLE_TICKERS = ["AAPL", "NVDA"]
EXAMPLE_STRATEGIES = ["moving_average", "rsi", "bollinger_bands", "mean_reversion"]
_examples = {}   # newest price dates -> result, so this only runs again when prices change
_examples_lock = threading.Lock()


def _run_example(ticker: str, strategy: str) -> dict:
    req = BacktestRequest(symbol=ticker, strategy=strategy)
    result = backtest(req)
    checks = validate(req)
    hold = result["benchmark"]
    return {
        "ticker":       ticker,
        "strategy":     strategy,
        "total_return": float(result["total_return"]),
        "hold_return":  hold["total_return"],
        "checks": {
            "hold": bool(result["sharpe"] > hold["sharpe"]),
            "luck": bool(checks["luck_test"].get("passed", False)),
            "walk": bool(checks["walk_forward"].get("passed", False)),
        },
        "dates":  result["dates"],
        "equity": [round(v, 2) for v in result["equity_curve"]],
        "hold":   [round(v, 2) for v in hold["equity_curve"]],
    }


@app.get("/examples")
def examples():
    """Landing page results: every strategy on two stocks, plus one run in full to feature."""
    with _examples_lock:
        key = tuple(str(_load_prices(t).index[-1]) for t in EXAMPLE_TICKERS)
        if key not in _examples:
            runs = [_run_example(t, s) for t in EXAMPLE_TICKERS for s in EXAMPLE_STRATEGIES]
            # The best story is a strategy that made money and still lost to holding
            featured = next((r for r in runs if 0 < r["total_return"] < r["hold_return"]), runs[0])
            _examples.clear()
            _examples[key] = {
                "featured": featured,
                "runs": [{k: r[k] for k in ("ticker", "strategy", "total_return", "hold_return", "checks")} for r in runs],
            }
        return _examples[key]


@app.post("/backtest")
def backtest(req: BacktestRequest):
    df = _load_prices(req.symbol)
    df = _apply_strategy(df, req)
    df = run_backtest(df, commission=req.commission, slippage=req.slippage)

    returns_series = df['Strategy_Return']
    equity         = df['Equity_Curve']
    initial_value  = float(equity.iloc[0])

    n_sim  = min(req.n_simulations, 5000)
    sim_df = run_simulation(returns_series, n_simulations=n_sim)

    payload = _build_mc_payload(sim_df, initial_value, n_sim)
    payload.update({
        "sharpe":       compute_sharpe(returns_series),
        "drawdown":     compute_drawdown(equity),
        "total_return": compute_total_return(equity),
        "equity_curve": equity.tolist(),
        "benchmark":    benchmark_payload(df, req.commission, req.slippage),
        "dates":        pd.to_datetime(equity.index).strftime('%Y-%m-%d').tolist(),
    })
    return payload

# ── /simulate  (MC-only, no equity/dates in response) ─────────────────────────

@app.post("/simulate")
def simulate(req: BacktestRequest):
    """Progressive MC update — runs backtest to get returns then re-runs MC only."""
    df = _load_prices(req.symbol)
    df = _apply_strategy(df, req)
    df = run_backtest(df, commission=req.commission, slippage=req.slippage)

    returns_series = df['Strategy_Return']
    equity         = df['Equity_Curve']
    initial_value  = float(equity.iloc[0])

    n_sim  = min(req.n_simulations, 5000)
    sim_df = run_simulation(returns_series, n_simulations=n_sim)

    return _build_mc_payload(sim_df, initial_value, n_sim)

# ── /validate  (is the strategy real or luck?) ────────────────────────────────

def _warmup_days(req: BacktestRequest) -> int:
    """Days before the strategy's indicators exist, when it cannot trade."""
    return {
        "moving_average":  max(req.short_window, req.long_window),
        "rsi":             req.rsi_period,
        "bollinger_bands": req.bb_window,
        "mean_reversion":  req.mr_window,
    }[req.strategy]


@app.post("/validate")
def validate(req: BacktestRequest):
    """Luck test on the chosen settings, plus a walk-forward test of the strategy type."""
    prices = _load_prices(req.symbol)
    df = _apply_strategy(prices.copy(), req)
    df = run_backtest(df, commission=req.commission, slippage=req.slippage)

    warmup = _warmup_days(req)
    if len(df) < warmup + 60:
        raise HTTPException(status_code=400, detail=f"Not enough price history for {req.symbol}")

    cost = req.commission + req.slippage
    live = df.iloc[warmup:]   # random strategies must not get days the real one couldn't trade
    return {
        "luck_test":    run_luck_test(live['Daily_Return'], live['Position'], cost),
        "walk_forward": run_walk_forward(prices, req.strategy, cost),
    }
