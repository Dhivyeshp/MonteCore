"""Luck test: does the timing beat random timing with the same trading habits?

Each random strategy reuses the real strategy's holding periods and gaps in a
shuffled order, then starts at a random point. So it spends the same number of days
in the market and trades about as often. The only thing removed is *when* it trades.
"""
import numpy as np

from validation.common import net_returns, sharpe


def _spells(positions):
    """Split a 0/1 series into lengths of consecutive runs, returned as (long, flat)."""
    edges = np.flatnonzero(np.diff(positions)) + 1
    starts = np.concatenate(([0], edges))
    lengths = np.diff(np.concatenate((starts, [len(positions)])))
    is_long = positions[starts] == 1
    return lengths[is_long], lengths[~is_long]


def random_positions(positions, n_random, rng):
    n = len(positions)
    longs, flats = _spells(positions)
    n_spells = len(longs) + len(flats)
    values = np.empty(n_spells)
    lengths = np.empty(n_spells, dtype=int)
    # Alternate states, beginning with whichever has the extra spell
    first_long = positions[0] == 1
    long_slots = slice(0 if first_long else 1, None, 2)
    flat_slots = slice(1 if first_long else 0, None, 2)
    values[long_slots], values[flat_slots] = 1.0, 0.0

    out = np.empty((n_random, n))
    for i in range(n_random):
        lengths[long_slots] = rng.permutation(longs)
        lengths[flat_slots] = rng.permutation(flats)
        out[i] = np.roll(np.repeat(values, lengths), rng.integers(n))
    return out


def run_luck_test(asset_returns, positions, cost, n_random=2000, seed=0, bins=30):
    """asset_returns and positions must already exclude the indicator warm-up."""
    asset_returns = np.asarray(asset_returns, dtype=np.float64)
    positions = np.asarray(positions, dtype=np.float64)
    exposure = float(positions.mean())
    if exposure in (0.0, 1.0):
        habit = "never bought" if exposure == 0 else "never sold"
        return {"available": False, "reason": f"The strategy {habit}, so there is no timing to test."}

    rng = np.random.default_rng(seed)
    actual = float(sharpe(net_returns(asset_returns, positions, cost)))
    rand = sharpe(net_returns(asset_returns, random_positions(positions, n_random, rng), cost))

    counts, edges = np.histogram(rand, bins=bins)
    # The +1s count the real strategy itself, so p can never be exactly 0
    p_value = (1 + int((rand >= actual).sum())) / (n_random + 1)
    return {
        "available":      True,
        "sharpe":         actual,
        "random_median":  float(np.median(rand)),
        "percentile":     float((rand < actual).mean() * 100),
        "p_value":        p_value,
        "n_random":       n_random,
        "time_in_market": exposure,
        "trades":         int(np.abs(np.diff(positions)).sum()),
        "histogram":      {"counts": counts.tolist(), "edges": edges.tolist()},
        "passed":         p_value <= 0.05,
    }
