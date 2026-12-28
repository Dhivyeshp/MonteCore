import Link from 'next/link';
import { type Examples } from '../lib/examples';
import { NAMES, pct, STRATEGY_LABELS } from '../lib/format';
import PriceChart from './PriceChart';
import ScrollMotion from './ScrollMotion';

const whole = (v: number) => `${v < 0 ? '−' : ''}${Math.abs(Math.round(v * 100)).toLocaleString('en-US')}%`;

export default function Landing({ featured, runs }: Examples) {
  // Both race lines share one scale
  const all = [...featured.equity, ...featured.hold];
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const y = (v: number) => 4 + (1 - (v - lo) / (hi - lo)) * 392;
  const line = (values: number[]) =>
    'M' + values.map((v, i) => `${((i / (values.length - 1)) * 1000).toFixed(1)} ${y(v).toFixed(1)}`).join('L');

  // Labels sit at the line ends, nudged apart when the lines finish close together
  const ends = [featured.equity, featured.hold].map(values => y(values[values.length - 1]) / 4);
  const middle = (ends[0] + ends[1]) / 2;
  const gap = Math.max(Math.abs(ends[0] - ends[1]), 9) / 2;
  const oursLower = ends[0] >= ends[1];
  const top = (lower: boolean) => ({ top: `${(middle + (lower ? gap : -gap)).toFixed(1)}%` });

  const madeMoneyButLost = featured.total_return > 0 && featured.total_return < featured.hold_return;
  const score = (run: Examples['runs'][number]) => Object.values(run.checks).filter(Boolean).length;
  const winners = runs.filter(run => score(run) === 3).length;
  const years = `${featured.dates[0].slice(0, 4)} to ${featured.dates[featured.dates.length - 1].slice(0, 4)}`;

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
              <path className="far" d={line(featured.hold)} />
              <path className="near" d={line(featured.equity)} />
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
                <PriceChart dates={featured.dates} equity={featured.equity} hold={featured.hold} />
                <ul>
                  {([['Beats holding', featured.checks.hold], ['Beats random timing', featured.checks.luck], ['Works on new data', featured.checks.walk]] as const).map(([name, passed]) => (
                    <li key={name}>{name} <strong className={passed ? 'up' : 'down'}>{passed ? 'Passed' : 'Failed'}</strong></li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        <section className="race" data-scene="pin" data-track="0:0 .38:.44 .56:.44 .82:.9 1:.9">
          <div className="stage">
            <h2>
              <span>{madeMoneyButLost ? `Up ${whole(featured.total_return)} feels great.` : `The strategy made ${whole(featured.total_return)}.`}</span>{' '}
              <span>Doing nothing made {whole(featured.hold_return)}.</span>
            </h2>
            <div className="race-chart">
              <svg viewBox="0 0 1000 400" preserveAspectRatio="none" role="img" aria-label={`The strategy returned ${whole(featured.total_return)}. Holding returned ${whole(featured.hold_return)}.`}>
                <path className="line hold" d={line(featured.hold)} />
                <path className="line" d={line(featured.equity)} />
              </svg>
              <span className="race-end hold" style={top(!oursLower)}>Doing nothing</span>
              <span className="race-end" style={top(oursLower)}>The strategy</span>
            </div>
          </div>
        </section>

        <section className="board" data-scene="enter">
          <div className="board-stage">
            <h2>{runs.length} backtests. {winners === 0 ? 'Zero passed.' : `${winners} passed.`}</h2>
            <ul>
              {runs.map(r => (
                <li key={r.ticker + r.strategy}>
                  <Link href={`/app?ticker=${r.ticker}&strategy=${r.strategy}`}>
                    <strong>{r.ticker}</strong>
                    <span>{STRATEGY_LABELS[r.strategy]}</span>
                    <strong className={r.total_return >= 0 ? 'up' : 'down'}>{r.total_return >= 0 ? '+' : ''}{pct(r.total_return)}</strong>
                    <span className="muted">{score(r)} of 3 checks</span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="fine-print">{years}, default settings, trading costs included. Passing means all three checks.</p>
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
