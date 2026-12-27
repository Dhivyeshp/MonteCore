import React from 'react';
import { type Benchmark, type LuckTest, type Validation, type WalkForward } from '../lib/api';
import { day, num, pct } from '../lib/format';

type Props = {
  sharpe: number;
  benchmark: Benchmark;
  validation: Validation | null;
  failed: boolean;
};

const Check: React.FC<{ title: string; summary: string; passed: boolean | null; children?: React.ReactNode }> = ({ title, summary, passed, children }) => (
  <details className="check">
    <summary>
      <span>
        <span className="check-title">{title}</span>
        <span className="muted">{summary}</span>
      </span>
      <span className={`status ${passed === null ? '' : passed ? 'up' : 'down'}`}>
        {passed === null ? 'No result' : passed ? 'Passed' : 'Failed'}
      </span>
    </summary>
    <div className="check-body">{children}</div>
  </details>
);

export const LuckChart: React.FC<{ test: Extract<LuckTest, { available: true }> }> = ({ test }) => {
  const { counts, edges } = test.histogram;
  const lo = Math.min(edges[0], test.sharpe);
  const hi = Math.max(edges[edges.length - 1], test.sharpe);
  const x = (v: number) => ((v - lo) / (hi - lo || 1)) * 100;
  const top = Math.max(...counts);
  return (
    <div className="mini">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {counts.map((c, i) => (
          <rect key={i} className="bar" x={x(edges[i])} width={Math.max((x(edges[i + 1]) - x(edges[i])) * 0.86, 0.2)} y={100 - (c / top) * 100} height={(c / top) * 100} />
        ))}
        <line className="cursor" x1={x(test.sharpe)} x2={x(test.sharpe)} y1={0} y2={100} />
      </svg>
      <div className="mini-labels"><span>Worse</span><span>Line marks this strategy</span><span>Better</span></div>
    </div>
  );
};

export const FoldChart: React.FC<{ test: Extract<WalkForward, { available: true }> }> = ({ test }) => {
  const gaps = test.folds.map(f => f.test_return - f.hold_return);
  const biggest = Math.max(...gaps.map(Math.abs)) || 1;
  const slot = 100 / gaps.length;
  return (
    <div className="mini">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {gaps.map((g, i) => {
          const h = (Math.abs(g) / biggest) * 49;
          return <rect key={i} className={g >= 0 ? 'bar up' : 'bar down'} x={i * slot + slot * 0.08} width={slot * 0.84} y={g >= 0 ? 50 - h : 50} height={h} />;
        })}
        <line className="baseline" x1={0} x2={100} y1={50} y2={50} />
      </svg>
      <div className="mini-labels">
        <span>{day(test.folds[0].start)}</span><span>Ahead or behind holding</span><span>{day(test.folds[test.folds.length - 1].end)}</span>
      </div>
    </div>
  );
};

const Checks: React.FC<Props> = ({ sharpe, benchmark, validation, failed }) => {
  const luck = validation?.luck_test;
  const walk = validation?.walk_forward;
  const beatsHold = sharpe > benchmark.sharpe;
  const results = [beatsHold, luck?.available ? luck.passed : null, walk?.available ? walk.passed : null].filter(r => r !== null);
  const passed = results.filter(Boolean).length;

  return (
    <section>
      <div className="section-head">
        <h2>Skill or luck?</h2>
        {validation && <span className="muted">{passed} of {results.length} passed</span>}
      </div>

      <Check title="Beats holding" passed={beatsHold}
        summary={`Sharpe ${num(sharpe)}, holding ${num(benchmark.sharpe)}`}>
        <p>Sharpe is return for the risk taken. A strategy passes when its Sharpe is higher than just holding the stock.</p>
      </Check>

      {luck && walk ? (
        <>
          <Check title="Beats random timing" passed={luck.available ? luck.passed : null}
            summary={luck.available ? `Better than ${luck.percentile.toFixed(0)}% of random strategies` : luck.reason}>
            {luck.available ? (
              <>
                <p>Compared with {luck.n_random.toLocaleString('en-US')} strategies that trade about as often, but at random times. Passing takes about 95%.</p>
                <LuckChart test={luck} />
              </>
            ) : <p>Try settings that trade at least once.</p>}
          </Check>
          <Check title="Works on new data" passed={walk.available ? walk.passed : null}
            summary={walk.available ? `Sharpe ${num(walk.train_sharpe)} when tuned, ${num(walk.test_sharpe)} after` : walk.reason}>
            {walk.available ? (
              <>
                <p>
                  Picks the best of {walk.settings_tried} settings on {walk.train_days} days, trades the next {walk.test_days}, then repeats.
                  On those new days it returned {pct(walk.test_return)} and holding returned {pct(walk.hold_return)}. It passes with a
                  positive Sharpe above holding&apos;s {num(walk.hold_sharpe)}.
                </p>
                <FoldChart test={walk} />
              </>
            ) : <p>This stock needs a longer price history.</p>}
          </Check>
        </>
      ) : (
        <p className="pending muted">
          {failed ? 'The other two checks failed to run. Run the backtest again to retry.' : 'Running two more checks…'}
        </p>
      )}
    </section>
  );
};

export default Checks;
