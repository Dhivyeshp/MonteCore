"use client";
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import Checks from '../../components/Checks';
import Outlook from '../../components/Outlook';
import PriceChart from '../../components/PriceChart';
import Stocks from '../../components/Stocks';
import Ticket from '../../components/Ticket';
import { runBacktest, runSimulate, runValidate, type BacktestParams, type Benchmark, type Validation } from '../../lib/api';
import { NAMES, num, pct, STRATEGY_LABELS, TICKERS } from '../../lib/format';

// The first run uses 100 simulations, then these refine it
const MC_STAGES = [500, 1000, 5000];

const DEFAULTS: BacktestParams = {
  ticker: 'AAPL',
  strategy: 'moving_average',
  shortWindow: 20,
  longWindow: 50,
  rsiPeriod: 14,
  rsiOversold: 30,
  rsiOverbought: 70,
  bbWindow: 20,
  bbNumStd: 2.0,
  mrWindow: 20,
  mrZThreshold: 1.5,
  simulations: 1000,
  commission: 0.001,
  slippage: 0.0005,
};

type Simulation = { paths: number[][]; final_values: number[]; simulation_count: number };
type Backtest = Simulation & {
  sharpe: number;
  drawdown: number;
  total_return: number;
  equity_curve: number[];
  dates: string[];
  benchmark: Benchmark;
};

export default function DashboardPage() {
  const [form, setForm] = useState<BacktestParams>(DEFAULTS);
  const [ran, setRan] = useState<BacktestParams | null>(null);   // settings behind the results on screen
  const [result, setResult] = useState<Backtest | null>(null);
  const [simulation, setSimulation] = useState<Simulation | null>(null);
  const [validation, setValidation] = useState<Validation | null>(null);
  const [validationFailed, setValidationFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const handleRun = useCallback(async (params: BacktestParams) => {
    // A new run replaces any run still in progress
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const { signal } = controller;

    setLoading(true);
    setError(null);

    try {
      const backtest: Backtest = await runBacktest(params, signal);
      if (signal.aborted) return;
      setResult(backtest);
      setSimulation(backtest);
      setRan(params);
      setValidation(null);
      setValidationFailed(false);
      setLoading(false);
    } catch (e) {
      if (signal.aborted) return;
      console.error('Backtest failed:', e);
      setError(e instanceof Error && !(e instanceof TypeError) ? e.message : 'The backtest failed to run. Try again.');
      setLoading(false);
      return;
    }

    runValidate(params, signal)
      .then(v => { if (!signal.aborted) setValidation(v); })
      .catch(e => {
        if (signal.aborted) return;
        console.error('Validation failed:', e);
        setValidationFailed(true);
      });

    for (const n of MC_STAGES.filter(n => n <= params.simulations)) {
      try {
        const next: Simulation = await runSimulate(params, n, signal);
        if (signal.aborted) return;
        setSimulation(next);
      } catch (e) {
        if (!signal.aborted) console.error(`Simulation stage ${n} failed:`, e);
        return;
      }
    }
  }, []);

  // Open with a finished example instead of an empty page
  useEffect(() => {
    // Landing page links pick the example, e.g. /app?ticker=NVDA&strategy=rsi
    const query = new URLSearchParams(window.location.search);
    const ticker = (query.get('ticker') ?? '').toUpperCase();
    const strategy = query.get('strategy') ?? '';
    const first = {
      ...DEFAULTS,
      ticker: ticker || DEFAULTS.ticker,
      strategy: Object.hasOwn(STRATEGY_LABELS, strategy) ? strategy : DEFAULTS.strategy,
    };
    setForm(first);
    handleRun(first);
    return () => abortRef.current?.abort();
  }, [handleRun]);

  const runTicker = (ticker: string) => {
    const next = { ...form, ticker };
    setForm(next);
    handleRun(next);
  };

  const stats: [string, string, string][] = result ? [
    ['Return', pct(result.total_return), pct(result.benchmark.total_return)],
    ['Sharpe ratio', num(result.sharpe), num(result.benchmark.sharpe)],
    ['Worst drop', pct(result.drawdown), pct(result.benchmark.drawdown)],
  ] : [];
  const tone = result && result.total_return < 0 ? 'tone-down' : 'tone-up';

  return (
    <div className={`app ${tone}`}>
      <header className="topbar">
        <Link className="logo" href="/">monteCore</Link>
        <form className="search" role="search" onSubmit={e => {
          e.preventDefault();
          const input = e.currentTarget.elements.namedItem('ticker') as HTMLInputElement;
          const ticker = input.value.trim().toUpperCase();
          if (!ticker) return;
          input.value = '';
          input.blur();
          runTicker(ticker);
        }}>
          <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" /><path d="M13 13l4.5 4.5" /></svg>
          <input name="ticker" list="tickers" placeholder="Search a ticker" aria-label="Search a ticker" autoComplete="off" maxLength={12} />
          <datalist id="tickers">{TICKERS.map(t => <option key={t} value={t}>{NAMES[t]}</option>)}</datalist>
        </form>
      </header>

      <div className="layout">
        <main aria-busy={loading}>
          {error && <p className="error" role="alert">{error}</p>}

          {ran && result ? (
            <div className={loading ? 'results stale' : 'results'}>
              <h1>{NAMES[ran.ticker] ?? ran.ticker}</h1>
              <p className="strategy-name muted">{STRATEGY_LABELS[ran.strategy]} strategy, starting with $10,000</p>
              <PriceChart dates={result.dates} equity={result.equity_curve} hold={result.benchmark.equity_curve} />
              <Checks sharpe={result.sharpe} benchmark={result.benchmark} validation={validation} failed={validationFailed} />

              <section>
                <h2>Stats</h2>
                <dl className="stats three">
                  {stats.map(([label, ours, hold]) => (
                    <div key={label}><dt>{label}</dt><dd>{ours}</dd><dd className="muted">{hold} held</dd></div>
                  ))}
                </dl>
              </section>

              {simulation && <Outlook paths={simulation.paths} finalValues={simulation.final_values} count={simulation.simulation_count} />}
              <p className="fine-print">Past results don&apos;t predict future ones. Not financial advice.</p>
            </div>
          ) : loading && (
            <div className="skeleton" role="status" aria-label="Running the first backtest"><i /><i /><i /></div>
          )}
        </main>

        <aside>
          <Ticket
            form={form}
            onChange={(key, value) => setForm(prev => ({ ...prev, [key]: value }))}
            onRun={() => {
              // On phones the form sits below the results
              if (window.matchMedia('(max-width: 860px)').matches) window.scrollTo({ top: 0 });
              handleRun(form);
            }}
            loading={loading}
          />
          <Stocks current={form.ticker} onPick={ticker => { window.scrollTo({ top: 0 }); runTicker(ticker); }} />
        </aside>
      </div>

      <div className="bottom-bar"><a href="#ticket">Change strategy</a></div>
    </div>
  );
}
