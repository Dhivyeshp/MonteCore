"""Walk-forward test: tune on the past, score on the days right after, then roll on.

Each fold picks the best settings by Sharpe on `train` days and trades them on the
next `test` days. Only those unseen days count towards the result.
"""
from itertools import product

import numpy as np

from strategies.bollinger_bands import generate_signals as bb_signals
from strategies.mean_reversion import generate_signals as mr_signals
from strategies.moving_average import generate_signals as sma_signals
from strategies.rsi import generate_signals as rsi_signals
from validation.common import net_returns, sharpe, total_return

WINDOWS = [10, 15, 20, 30, 40, 50]
BANDS = [1.0, 1.5, 2.0, 2.5]

# strategy -> (signal function, settings to try)
SEARCH_SPACE = {
    "moving_average": (sma_signals, [
        {"short_window": s, "long_window": l}
        for s, l in product([5, 10, 15, 20, 30, 40, 50], [20, 30, 40, 50, 60, 80, 100, 120]) if s < l
    ]),
    "rsi": (rsi_signals, [
        {"rsi_period": p, "rsi_oversold": lo, "rsi_overbought": hi}
        for p, lo, hi in product([7, 14, 21], [20, 25, 30, 35], [65, 70, 75, 80])
    ]),
    "bollinger_bands": (bb_signals, [
        {"bb_window": w, "bb_num_std": k} for w, k in product(WINDOWS, BANDS)
    ]),
    "mean_reversion": (mr_signals, [
        {"mr_window": w, "mr_z_threshold": k} for w, k in product(WINDOWS, BANDS)
    ]),
}


def run_walk_forward(df, strategy, cost, train=252, test=63):
    n = len(df)
    if n < train + test:
        return {"available": False, "reason": f"Needs at least {train + test} trading days, got {n}."}

    signal_fn, grid = SEARCH_SPACE[strategy]
    close = df[['Close']]
    asset = close['Close'].pct_change().fillna(0).to_numpy()
    # Signals only look backwards, so computing them once on the full history is safe
    # and lets each fold's indicators warm up on earlier days.
    positions = np.array([
        signal_fn(close.copy(), **params)['Signal'].shift(1).fillna(0).to_numpy() for params in grid
    ])
    returns = net_returns(asset, positions, cost)

    folds, stitched = [], []
    for start in range(train, n, test):
        end = min(start + test, n)
        if end - start < test // 2:   # a few leftover days is too noisy to report
            break
        train_scores = sharpe(returns[:, start - train:start])
        best = int(np.argmax(train_scores))
        chosen = positions[best, start:end]
        prev = stitched[-1][-1] if stitched else 0.0
        fold_returns = net_returns(asset[start:end], chosen, cost, prev_position=prev)
        stitched.append(chosen)
        folds.append({
            "start":        df.index[start].strftime('%Y-%m-%d'),
            "end":          df.index[end - 1].strftime('%Y-%m-%d'),
            "params":       grid[best],
            "train_sharpe": float(train_scores[best]),
            "test_sharpe":  float(sharpe(fold_returns)),
            "test_return":  total_return(fold_returns),
            "hold_return":  total_return(asset[start:end]),
        })

    oos_end = train + sum(len(s) for s in stitched)
    window = asset[train:oos_end]
    oos = net_returns(window, np.concatenate(stitched), cost, prev_position=0.0)
    hold = net_returns(window, np.ones_like(window), cost, prev_position=0.0)
    oos_sharpe, hold_sharpe = float(sharpe(oos)), float(sharpe(hold))
    return {
        "available":          True,
        "settings_tried":     len(grid),
        "train_days":         train,
        "test_days":          test,
        "train_sharpe":       float(np.mean([f["train_sharpe"] for f in folds])),
        "test_sharpe":        oos_sharpe,
        "test_return":        total_return(oos),
        "hold_sharpe":        hold_sharpe,
        "hold_return":        total_return(hold),
        "folds":              folds,
        "passed":             oos_sharpe > 0 and oos_sharpe > hold_sharpe,
    }
