import os
import threading
import time

import pandas as pd
import yfinance as yf

DATA_DIR = os.path.dirname(os.path.abspath(__file__))
START = '2020-01-01'
RETRY_SECONDS = 60 * 60   # wait between downloads when the newest day isn't out yet

_lock = threading.Lock()   # yfinance mixes up results when downloads overlap
_last_try = {}             # symbol -> time of the last download attempt


def _today():
    return pd.Timestamp.now(tz='America/New_York').tz_localize(None).normalize()


def _is_current(df, today):
    """True when the last finished weekday is already in the data."""
    return df.index[-1] >= today - pd.offsets.BDay(1)


def load_data(symbol):
    """Daily prices from 2020 through the last finished trading day.

    Saved as CSV and downloaded again once a day. If a refresh fails, the saved
    prices are used. Raises ValueError if there are no prices at all.
    """
    path = os.path.join(DATA_DIR, f'{symbol}.csv')
    today = _today()
    df = _read(path)
    if df is not None and _is_current(df, today):
        return df

    with _lock:
        df = _read(path)   # another request may have just refreshed it
        waited = time.monotonic() - _last_try.get(symbol, float('-inf'))
        if df is not None and (_is_current(df, today) or waited < RETRY_SECONDS):
            return df
        _last_try[symbol] = time.monotonic()
        try:
            _download(symbol, today, path)
        except Exception as e:
            if df is None:
                raise ValueError(f'No prices found for {symbol}') from e
            print(f'Using saved prices for {symbol}, refresh failed: {e}')
        return _read(path)


def _download(symbol, today, path):
    # `end` is not included, so a half-finished trading day never gets in
    fresh = yf.download(symbol, start=START, end=today.strftime('%Y-%m-%d'), auto_adjust=True, progress=False)
    if fresh is None or fresh.empty:
        raise ValueError('nothing returned')
    fresh.columns = fresh.columns.get_level_values(0)
    # Write to the side first so nobody reads half a file
    fresh.to_csv(path + '.tmp')
    os.replace(path + '.tmp', path)


def _read(path):
    if not os.path.exists(path):
        return None
    df = pd.read_csv(path, index_col=0, parse_dates=True)
    df['Close'] = pd.to_numeric(df['Close'], errors='coerce')
    df = df.dropna(subset=['Close'])
    return None if df.empty else df
