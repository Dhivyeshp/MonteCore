import React from 'react';
import { type BacktestParams } from '../lib/api';

type Props = {
  form: BacktestParams;
  onChange: <K extends keyof BacktestParams>(key: K, value: BacktestParams[K]) => void;
  onRun: () => void;
  loading: boolean;
};

type NumericKey = { [K in keyof BacktestParams]: BacktestParams[K] extends number ? K : never }[keyof BacktestParams];
type Field = { key: NumericKey; label: string; min: number; max: number; step?: number };

const STRATEGY_FIELDS: Record<string, Field[]> = {
  moving_average: [
    { key: 'shortWindow', label: 'Short average, days', min: 1, max: 199 },
    { key: 'longWindow', label: 'Long average, days', min: 2, max: 200 },
  ],
  rsi: [
    { key: 'rsiPeriod', label: 'Period', min: 2, max: 50 },
    { key: 'rsiOversold', label: 'Buy below', min: 10, max: 45 },
    { key: 'rsiOverbought', label: 'Sell above', min: 55, max: 90 },
  ],
  bollinger_bands: [
    { key: 'bbWindow', label: 'Window', min: 5, max: 100 },
    { key: 'bbNumStd', label: 'Band width', min: 0.5, max: 4, step: 0.1 },
  ],
  mean_reversion: [
    { key: 'mrWindow', label: 'Window', min: 5, max: 100 },
    { key: 'mrZThreshold', label: 'Z-score', min: 0.5, max: 4, step: 0.1 },
  ],
};

const TABS = [
  ['moving_average', 'Average'],
  ['rsi', 'RSI'],
  ['bollinger_bands', 'Bollinger'],
  ['mean_reversion', 'Reversion'],
];

const HOW: Record<string, string> = {
  moving_average: 'Buys when the short average rises above the long one. Sells when it drops back.',
  rsi: 'Buys after a sharp fall. Sells after a sharp rise.',
  bollinger_bands: 'Buys below the lower band. Sells above the upper one.',
  mean_reversion: 'Buys far below the recent average. Sells far above it.',
};

const Ticket: React.FC<Props> = ({ form, onChange, onRun, loading }) => (
  <form id="ticket" className="ticket" onSubmit={e => { e.preventDefault(); onRun(); }}>
    <h2>Test {form.ticker}</h2>

    <div className="tabs" role="group" aria-label="Strategy">
      {TABS.map(([key, label]) => (
        <button key={key} type="button" aria-pressed={form.strategy === key} onClick={() => onChange('strategy', key)}>{label}</button>
      ))}
    </div>
    <p className="how muted">{HOW[form.strategy]}</p>

    {STRATEGY_FIELDS[form.strategy].map(f => (
      <label className="row" key={f.key}>
        {f.label}
        <input type="number" required min={f.min} max={f.key === 'shortWindow' ? form.longWindow - 1 : f.max} step={f.step ?? 1}
          value={form[f.key]} onChange={e => onChange(f.key, Number(e.target.value))} />
      </label>
    ))}

    <details className="advanced">
      <summary>Advanced</summary>
      {/* Costs are stored as fractions but typed as percentages */}
      {(['commission', 'slippage'] as const).map(key => (
        <label className="row" key={key}>
          {key === 'commission' ? 'Commission, %' : 'Slippage, %'}
          <input type="number" required min={0} max={5} step={0.01}
            value={Number((form[key] * 100).toFixed(4))}
            onChange={e => onChange(key, Number(e.target.value) / 100)} />
        </label>
      ))}
      <label className="row">
        Simulations
        <select value={form.simulations} onChange={e => onChange('simulations', Number(e.target.value))}>
          {[100, 500, 1000, 5000].map(n => <option key={n} value={n}>{n.toLocaleString('en-US')}</option>)}
        </select>
      </label>
    </details>

    <button type="submit" className="primary" disabled={loading}>{loading ? 'Running…' : 'Run backtest'}</button>
  </form>
);

export default Ticket;
