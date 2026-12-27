"""Buy and hold benchmark: what you would have made by doing nothing clever."""
from engine.backtester import run_backtest
from metrics.performance import compute_drawdown, compute_sharpe, compute_total_return


def buy_and_hold(df, commission=0.001, slippage=0.0005):
    """Buy at the first close, pay entry costs once, never sell."""
    held = df[['Close']].copy()
    held['Signal'] = 1
    return run_backtest(held, commission=commission, slippage=slippage)


def benchmark_payload(df, commission=0.001, slippage=0.0005):
    held = buy_and_hold(df, commission, slippage)
    equity = held['Equity_Curve']
    return {
        "sharpe":       float(compute_sharpe(held['Strategy_Return'])),
        "drawdown":     float(compute_drawdown(equity)),
        "total_return": float(compute_total_return(equity)),
        "final_value":  float(equity.iloc[-1]),
        "equity_curve": equity.tolist(),
    }
