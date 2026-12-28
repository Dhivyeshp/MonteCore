export interface BacktestParams {
  ticker: string;
  strategy: string;
  // SMA
  shortWindow: number;
  longWindow: number;
  // RSI
  rsiPeriod: number;
  rsiOversold: number;
  rsiOverbought: number;
  // Bollinger Bands
  bbWindow: number;
  bbNumStd: number;
  // Mean Reversion
  mrWindow: number;
  mrZThreshold: number;
  // Common
  simulations: number;
  commission: number;
  slippage: number;
}

const API_URL = '/api';

function buildBody(params: BacktestParams, nSims: number) {
  return JSON.stringify({
    symbol:         params.ticker,
    strategy:       params.strategy,
    short_window:   params.shortWindow,
    long_window:    params.longWindow,
    rsi_period:     params.rsiPeriod,
    rsi_oversold:   params.rsiOversold,
    rsi_overbought: params.rsiOverbought,
    bb_window:      params.bbWindow,
    bb_num_std:     params.bbNumStd,
    mr_window:      params.mrWindow,
    mr_z_threshold: params.mrZThreshold,
    n_simulations:  nSims,
    commission:     params.commission,
    slippage:       params.slippage,
  });
}

/** Full backtest + initial MC run (100 sims). Returns equity curve, metrics, and MC data. */
export async function runBacktest(params: BacktestParams, signal?: AbortSignal) {
  const res = await fetch(`${API_URL}/backtest`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: buildBody(params, 100),   // stage 1 always starts at 100
    signal,
  });
  if (!res.ok) {
    // 404 and 422 mean the ticker is wrong, anything else is on our side
    throw new Error(res.status === 404 || res.status === 422 ? `No prices found for ${params.ticker}.` : 'The backtest failed to run. Try again.');
  }
  return res.json();
}

export interface Stock {
  ticker: string;
  date: string;
  price: number;
  change: number;
  spark: number[];
}

export async function getStocks(): Promise<Stock[]> {
  const res = await fetch(`${API_URL}/stocks`);
  if (!res.ok) throw new Error('Stocks failed to load');
  return res.json();
}

export interface Benchmark {
  sharpe: number;
  drawdown: number;
  total_return: number;
  final_value: number;
  equity_curve: number[];
}

type Unavailable = { available: false; reason: string };

export type LuckTest = Unavailable | {
  available: true;
  sharpe: number;
  random_median: number;
  percentile: number;
  p_value: number;
  n_random: number;
  time_in_market: number;
  trades: number;
  histogram: { counts: number[]; edges: number[] };
  passed: boolean;
};

export interface WalkForwardFold {
  start: string;
  end: string;
  params: Record<string, number>;
  train_sharpe: number;
  test_sharpe: number;
  test_return: number;
  hold_return: number;
}

export type WalkForward = Unavailable | {
  available: true;
  settings_tried: number;
  train_days: number;
  test_days: number;
  train_sharpe: number;
  test_sharpe: number;
  test_return: number;
  hold_sharpe: number;
  hold_return: number;
  folds: WalkForwardFold[];
  passed: boolean;
};

export interface Validation {
  luck_test: LuckTest;
  walk_forward: WalkForward;
}

/** Luck test + walk-forward test. */
export async function runValidate(params: BacktestParams, signal?: AbortSignal): Promise<Validation> {
  const res = await fetch(`${API_URL}/validate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: buildBody(params, 100),
    signal,
  });
  if (!res.ok) throw new Error('Validation failed');
  return res.json();
}

/** MC-only progressive update — no equity curve in response, faster for stages 2-4. */
export async function runSimulate(params: BacktestParams, nSims: number, signal?: AbortSignal) {
  const res = await fetch(`${API_URL}/simulate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: buildBody(params, nSims),
    signal,
  });
  if (!res.ok) throw new Error('Simulation failed');
  return res.json();
}
