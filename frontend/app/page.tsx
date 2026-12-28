import Link from 'next/link';
import PriceChart from '../components/PriceChart';
import ScrollMotion from '../components/ScrollMotion';
import example from '../lib/example.json';   // real backtests, 2020 to 2022, default settings
import { NAMES, pct, STRATEGY_LABELS } from '../lib/format';

const featured = example.runs[0];
const best = Math.max(...example.runs.map(r => r.passed));

// Both race lines share one scale
const all = [...example.equity, ...example.hold];
const lo = Math.min(...all);
const hi = Math.max(...all);
const y = (v: number) => 4 + (1 - (v - lo) / (hi - lo)) * 392;
const line = (values: number[]) =>
  'M' + values.map((v, i) => `${((i / (values.length - 1)) * 1000).toFixed(1)} ${y(v).toFixed(1)}`).join('L');
const endOf = (values: number[]) => ({ top: `${(y(values[values.length - 1]) / 4).toFixed(1)}%` });

export default function LandingPage() {
  return (
    <div className="landing tone-up">
      <ScrollMotion />
      <header className="topbar">
        <span className="logo">monteCore</span>
        <Link className="pill" href="/app">Open app</Link>
      </header>

      <main>
        <section className="hero" data-scene="pin" data-track="0:0 .38:.5 .6:.5 1:1">
          <div className="stage">
            <svg className="hero-lines" viewBox="0 0 1000 400" preserveAspectRatio="none" aria-hidden="true">
              <path className="far" d={line(example.hold)} />
              <path className="near" d={line(example.equity)} />
            </svg>
            <div className="hero-copy">
              <h1>Skill or luck?</h1>
              <p>Find out if your trading strategy actually works.</p>
              <Link className="pill solid" href="/app">Test a strategy</Link>
            </div>
            <div className="phone">
              <div className="screen">
                <h2>{NAMES[featured.ticker]}</h2>
                <p className="muted">{STRATEGY_LABELS[featured.strategy]} strategy</p>
                <PriceChart dates={example.dates} equity={example.equity} hold={example.hold} />
                <ul>
                  <li>Beats holding <strong className="down">Failed</strong></li>
                  <li>Beats random timing <strong className="down">Failed</strong></li>
                  <li>Works on new data <strong className="down">Failed</strong></li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        <section className="race" data-scene="pin" data-track="0:0 .38:.44 .56:.44 .82:.9 1:.9">
          <div className="stage">
            <h2>
              <span>Up {Math.round(featured.total_return * 100)}% feels great.</span>{' '}
              <span>Doing nothing made {Math.round(featured.hold_return * 100)}%.</span>
            </h2>
            <div className="race-chart">
              <svg viewBox="0 0 1000 400" preserveAspectRatio="none" role="img" aria-label="Holding the stock finishes well above the strategy">
                <path className="line hold" d={line(example.hold)} />
                <path className="line" d={line(example.equity)} />
              </svg>
              <span className="race-end hold" style={endOf(example.hold)}>Doing nothing</span>
              <span className="race-end" style={endOf(example.equity)}>The strategy</span>
            </div>
          </div>
        </section>

        <section className="board" data-scene="enter">
          <div className="board-stage">
            <h2>{example.runs.length} backtests. {best < 3 ? 'Zero passed.' : 'Some passed.'}</h2>
            <ul>
              {example.runs.map(r => (
                <li key={r.ticker + r.strategy}>
                  <Link href={`/app?ticker=${r.ticker}&strategy=${r.strategy}`}>
                    <strong>{r.ticker}</strong>
                    <span>{STRATEGY_LABELS[r.strategy]}</span>
                    <strong className={r.total_return >= 0 ? 'up' : 'down'}>{r.total_return >= 0 ? '+' : ''}{pct(r.total_return)}</strong>
                    <span className="muted">{r.passed} of 3 checks</span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="fine-print">2020 to 2022, default settings, trading costs included. Passing means all three checks.</p>
          </div>
        </section>

        <section className="closing" data-scene="enter">
          <h2>Think yours is better?</h2>
          <Link className="pill solid" href="/app">Prove it</Link>
        </section>
      </main>

      <footer>
        <span>For learning only. Not financial advice.</span>
        <a href="https://github.com/Dhivyeshp/MonteCore">GitHub</a>
      </footer>
    </div>
  );
}
