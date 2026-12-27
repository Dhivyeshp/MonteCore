import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from engine.backtester import run_backtest
from strategies.moving_average import generate_signals
from validation.benchmark import benchmark_payload
from validation.common import net_returns
from validation.luck_test import random_positions, run_luck_test
from validation.walk_forward import SEARCH_SPACE, run_walk_forward

COST = 0.0015


def prices(n=900, seed=1, drift=0.0003):
    r = np.random.default_rng(seed).normal(drift, 0.015, n)
    r[0] = 0
    return pd.DataFrame({'Close': 100 * np.cumprod(1 + r)}, index=pd.bdate_range('2020-01-01', periods=n))


def test_benchmark_is_price_change_minus_entry_cost():
    df = prices()
    growth = df['Close'].iloc[-1] / df['Close'].iloc[0]
    got = benchmark_payload(df)['final_value']
    assert got == pytest.approx(10000 * growth, rel=0.003)
    assert got < 10000 * growth


def test_net_returns_matches_backtester():
    bt = run_backtest(generate_signals(prices()))
    mine = net_returns(bt['Daily_Return'].to_numpy(), bt['Position'].to_numpy(), COST)
    np.testing.assert_allclose(mine, bt['Strategy_Return'].to_numpy(), atol=1e-12)


@pytest.mark.parametrize("pattern", [[0, 0, 1, 1, 1, 0, 1, 0, 0], [1, 0, 0, 1, 1], [0, 1, 1], [1, 1, 0]])
def test_random_strategies_keep_time_in_market(pattern):
    pos = np.array(pattern, dtype=float)
    out = random_positions(pos, 200, np.random.default_rng(0))
    assert (out.sum(axis=1) == pos.sum()).all()
    assert len(np.unique(out, axis=0)) > 1


def test_luck_test_catches_real_skill():
    r = prices()['Close'].pct_change().fillna(0).to_numpy()
    cheat = (pd.Series(r).rolling(10).mean().shift(-9).fillna(0) > 0).astype(float).to_numpy()
    assert run_luck_test(r, cheat, COST)['passed']


def test_luck_test_rarely_passes_random_timing():
    rng = np.random.default_rng(5)
    passes = 0
    for seed in range(200):
        r = prices(500, seed)['Close'].pct_change().fillna(0).to_numpy()
        pos = np.repeat(rng.integers(0, 2, 50), 10).astype(float)
        passes += run_luck_test(r, pos, COST, n_random=200)['passed']
    assert passes / 200 < 0.10   # should sit near 5%


def test_luck_test_handles_no_trades():
    r = np.zeros(100)
    assert not run_luck_test(r, np.zeros(100), COST)['available']
    assert not run_luck_test(r, np.ones(100), COST)['available']


@pytest.mark.parametrize("strategy", list(SEARCH_SPACE))
def test_walk_forward_does_not_peek(strategy):
    """Changing prices after a fold must not change that fold."""
    df = prices()
    changed = df.copy()
    changed.iloc[252 + 126:] *= np.linspace(1, 3, len(df) - 252 - 126)[:, None]
    a, b = (run_walk_forward(d, strategy, COST)['folds'] for d in (df, changed))
    assert a[:2] == b[:2]
    assert a[3:] != b[3:]


def test_walk_forward_needs_enough_data():
    assert not run_walk_forward(prices(200), 'rsi', COST)['available']
