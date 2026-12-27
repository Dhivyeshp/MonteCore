const sign = (v: number) => (v < 0 ? '−' : '');

export const pct = (v: number) => `${sign(v)}${Math.abs(v * 100).toFixed(1)}%`;
export const num = (v: number) => `${sign(v)}${Math.abs(v).toFixed(2)}`;
export const usd = (v: number, digits = 0) =>
  `${sign(v)}$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
export const gain = (from: number, to: number) => `${to >= from ? '+' : ''}${usd(to - from, 2)} (${pct(to / from - 1)})`;

/** '2022-12-30' -> 'Dec 30, 2022' */
export const day = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

export const NAMES: Record<string, string> = {
  AAPL: 'Apple',
  NVDA: 'NVIDIA',
  TSLA: 'Tesla',
  MSFT: 'Microsoft',
  SPY: 'S&P 500 ETF',
};
export const TICKERS = Object.keys(NAMES);

export const STRATEGY_LABELS: Record<string, string> = {
  moving_average: 'moving average',
  rsi: 'RSI',
  bollinger_bands: 'Bollinger Bands',
  mean_reversion: 'mean reversion',
};
