import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
pytest.importorskip("yfinance")
pytest.importorskip("fastapi")

import main
from data import data_loader


TODAY = pd.Timestamp("2026-12-23")   # a Wednesday


@pytest.fixture
def loader(tmp_path, monkeypatch):
    """The data loader with an empty cache, a fixed date and a fake Yahoo."""
    monkeypatch.setattr(data_loader, "DATA_DIR", str(tmp_path))
    monkeypatch.setattr(data_loader, "_today", lambda: TODAY)
    monkeypatch.setattr(data_loader, "_last_try", {})
    calls = []

    def set_yahoo(df):
        def download(symbol, **kwargs):
            calls.append(kwargs)
            if isinstance(df, Exception):
                raise df
            return df.copy()
        monkeypatch.setattr(data_loader.yf, "download", download, raising=False)

    return set_yahoo, calls, tmp_path


def frame(last_day):
    index = pd.bdate_range(end=last_day, periods=5, name="Date")
    return pd.DataFrame({"Close": [1.0, 2, 3, 4, 5]}, index=index)


def test_current_prices_download_once(loader):
    set_yahoo, calls, _ = loader
    set_yahoo(frame("2026-12-22"))
    data_loader.load_data("AAPL")
    assert data_loader.load_data("AAPL").index[-1] == pd.Timestamp("2026-12-22")
    assert len(calls) == 1
    assert calls[0]["end"] == "2026-12-23"   # today is left out until it is finished


def test_old_prices_are_replaced(loader):
    set_yahoo, calls, folder = loader
    frame("2022-12-30").to_csv(folder / "AAPL.csv")
    set_yahoo(frame("2026-12-22"))
    assert data_loader.load_data("AAPL").index[-1] == pd.Timestamp("2026-12-22")


def test_failed_refresh_keeps_old_prices_and_waits(loader):
    set_yahoo, calls, folder = loader
    frame("2026-12-18").to_csv(folder / "AAPL.csv")
    set_yahoo(RuntimeError("rate limited"))
    for _ in range(3):
        assert data_loader.load_data("AAPL").index[-1] == pd.Timestamp("2026-12-18")
    assert len(calls) == 1


def test_unknown_ticker_is_an_error_and_leaves_no_file(loader):
    set_yahoo, _, folder = loader
    set_yahoo(pd.DataFrame())
    with pytest.raises(ValueError):
        data_loader.load_data("NOPE")
    assert not list(folder.iterdir())


def test_examples_feature_a_run_that_made_money_but_lost_to_holding(monkeypatch):
    rng = np.random.default_rng(3)
    close = 100 * np.cumprod(1 + rng.normal(0.0012, 0.015, 700))
    df = pd.DataFrame({"Close": close}, index=pd.bdate_range("2020-01-01", periods=700))
    monkeypatch.setattr(main, "load_data", lambda symbol: df.copy())
    monkeypatch.setattr(main, "_examples", {})
    got = main.examples()
    json.dumps(got, allow_nan=False)
    assert len(got["runs"]) == 8
    assert 0 < got["featured"]["total_return"] < got["featured"]["hold_return"]
    assert len(got["featured"]["dates"]) == len(got["featured"]["equity"]) == 700
    assert main.examples() is got


@pytest.mark.parametrize("symbol", ["../secrets", "a/b", "", "aapl", ".."])
def test_symbol_must_look_like_a_ticker(symbol):
    with pytest.raises(ValueError):
        main.BacktestRequest(symbol=symbol)


@pytest.mark.parametrize("symbol", ["AAPL", "BRK-B", "^GSPC"])
def test_real_tickers_are_allowed(symbol):
    assert main.BacktestRequest(symbol=symbol).symbol == symbol


def test_stocks_skips_failed_downloads(monkeypatch):
    def fake(symbol):
        if symbol != "AAPL":
            raise ValueError("offline")
        return pd.DataFrame({"Close": [100.0, 110.0, 120.0]}, index=pd.bdate_range("2026-12-18", periods=3))
    monkeypatch.setattr(main, "load_data", fake)
    got = main.stocks()
    assert [s["ticker"] for s in got] == ["AAPL"]
    assert got[0]["date"] == "2026-12-22"
    assert got[0]["change"] == pytest.approx(0.2)
