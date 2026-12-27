import numpy as np

TRADING_DAYS = 252


def sharpe(returns, axis=-1):
    """Annualized Sharpe. Returns 0 where there is no variance (e.g. never traded)."""
    returns = np.asarray(returns, dtype=np.float64)
    mean = returns.mean(axis=axis)
    std = returns.std(axis=axis, ddof=1)
    flat = std < 1e-12
    return np.where(flat, 0.0, np.sqrt(TRADING_DAYS) * mean / np.where(flat, 1.0, std))


def net_returns(asset_returns, positions, cost, prev_position=None):
    """Strategy returns after costs. Works on 1D arrays or (n_strategies, n_days).

    prev_position is the position held the day before the window starts. When it is
    None the first day is free, matching engine.backtester.
    """
    positions = np.asarray(positions, dtype=np.float64)
    first = positions[..., :1] if prev_position is None else np.full_like(positions[..., :1], prev_position)
    trades = np.abs(np.diff(positions, axis=-1, prepend=first))
    return asset_returns * positions - trades * cost


def total_return(returns):
    return float(np.prod(1.0 + np.asarray(returns)) - 1.0)
