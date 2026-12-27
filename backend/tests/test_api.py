import sys
from pathlib import Path

import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
pytest.importorskip("yfinance")
pytest.importorskip("fastapi")

import main
from data import data_loader


def test_unknown_ticker_is_an_error_and_leaves_no_file(tmp_path, monkeypatch):
    monkeypatch.setattr(data_loader, "DATA_DIR", str(tmp_path))
    monkeypatch.setattr(data_loader.yf, "download", lambda *a, **k: pd.DataFrame(), raising=False)
    with pytest.raises(ValueError):
        data_loader.load_data("NOPE")
    assert not list(tmp_path.iterdir())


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
        return pd.DataFrame({"Close": [100.0, 110.0, 120.0]})
    monkeypatch.setattr(main, "load_data", fake)
    got = main.stocks()
    assert [s["ticker"] for s in got] == ["AAPL"]
    assert got[0]["change"] == pytest.approx(0.2)
