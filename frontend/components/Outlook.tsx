import React from 'react';
import { usd } from '../lib/format';

type Props = { paths: number[][]; finalValues: number[]; count: number };

const W = 1000;
const H = 220;
const quantile = (sorted: number[], q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];

/** Where the money could be in a year: the middle 80% of simulated outcomes. */
const Outlook: React.FC<Props> = ({ paths, finalValues, count }) => {
  if (!paths.length || !finalValues.length) return null;

  const steps = paths[0].map((_, i) => {
    const values = paths.map(p => p[i]).sort((a, b) => a - b);
    return { low: quantile(values, 0.1), mid: quantile(values, 0.5), high: quantile(values, 0.9) };
  });
  const lo = Math.min(...steps.map(s => s.low));
  const hi = Math.max(...steps.map(s => s.high));
  const point = (v: number, i: number) => `${((i / (steps.length - 1)) * W).toFixed(1)} ${(4 + (1 - (v - lo) / (hi - lo || 1)) * (H - 8)).toFixed(1)}`;
  const band = [...steps.map((s, i) => point(s.high, i)), ...steps.map((s, i) => point(s.low, i)).reverse()].join('L');

  const sorted = [...finalValues].sort((a, b) => a - b);
  const outcomes: [string, number][] = [
    ['Good year', quantile(sorted, 0.9)],
    ['Typical year', quantile(sorted, 0.5)],
    ['Bad year', quantile(sorted, 0.1)],
    ['1 in 100 end below', quantile(sorted, 0.01)],
  ];

  return (
    <section>
      <div className="section-head">
        <h2>$10,000 a year from now</h2>
        <span className="muted">{count.toLocaleString('en-US')} simulations</span>
      </div>
      <svg className="outlook" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img"
        aria-label={`Most simulated years end between ${usd(outcomes[2][1])} and ${usd(outcomes[0][1])}`}>
        <path className="band" d={`M${band}Z`} />
        <path className="line mid" d={`M${steps.map((s, i) => point(s.mid, i)).join('L')}`} />
      </svg>
      <div className="mini-labels"><span>Today</span><span>Shaded area holds 8 in 10 outcomes</span><span>1 year</span></div>
      <dl className="stats">
        {outcomes.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{usd(value)}</dd></div>)}
      </dl>
    </section>
  );
};

export default Outlook;
