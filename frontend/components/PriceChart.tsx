"use client";
import React, { useState } from 'react';
import { day, gain, usd } from '../lib/format';

type Props = { dates: string[]; equity: number[]; hold: number[] };

// Trading days per range
const RANGES = [['1M', 21], ['3M', 63], ['1Y', 252], ['All', Infinity]] as const;
const W = 1000;
const H = 320;
const PAD = 8;

/** Portfolio value over time. Drag or hover to read any day. */
const PriceChart: React.FC<Props> = ({ dates, equity, hold }) => {
  const [range, setRange] = useState<string>('All');
  const [hover, setHover] = useState<number | null>(null);

  const days = RANGES.find(([label]) => label === range)![1];
  const from = Math.max(0, equity.length - 1 - days);
  const ours = equity.slice(from);
  const theirs = hold.slice(from);
  const last = ours.length - 1;
  const at = Math.min(hover ?? last, last);

  const lo = Math.min(...ours, ...theirs);
  const hi = Math.max(...ours, ...theirs);
  const x = (i: number) => (i / last) * W;
  const y = (v: number) => PAD + (1 - (v - lo) / (hi - lo || 1)) * (H - 2 * PAD);
  const path = (values: number[]) => values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  const left = (at / last) * 100;

  const scrub = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const t = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
    setHover(Math.round(t * last));
  };

  return (
    <div className={`price ${ours[last] >= ours[0] ? 'up' : 'down'}`}>
      <div className="big-number">{usd(ours[at], 2)}</div>
      <p className="change"><strong>{gain(ours[0], ours[at])}</strong> Strategy</p>
      <p className="change muted">{usd(theirs[at], 2)} if you just held</p>

      <div className="price-chart" onPointerMove={scrub} onPointerDown={scrub} onPointerLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img"
          aria-label={`The strategy went from ${usd(ours[0])} to ${usd(ours[last])}. Holding went from ${usd(theirs[0])} to ${usd(theirs[last])}.`}>
          <line className="baseline" x1={0} x2={W} y1={y(ours[0])} y2={y(ours[0])} />
          <path className="line hold" d={path(theirs)} />
          <path className="line" d={path(ours)} />
          {hover !== null && <line className="cursor" x1={x(at)} x2={x(at)} y1={0} y2={H} />}
        </svg>
        {hover !== null && (
          <>
            <span className="dot" style={{ left: `${left}%`, top: `${(y(ours[at]) / H) * 100}%` }} />
            <span className="cursor-date" style={{ left: `clamp(48px, ${left}%, calc(100% - 48px))` }}>{day(dates[from + at])}</span>
          </>
        )}
      </div>

      <div className="ranges">
        <div role="group" aria-label="Time range">
          {RANGES.map(([label]) => (
            <button key={label} type="button" aria-pressed={label === range}
              onClick={() => { setRange(label); setHover(null); }}>{label}</button>
          ))}
        </div>
        <span className="muted">{dates[from].slice(0, 4)} to {dates[dates.length - 1].slice(0, 4)}</span>
      </div>
    </div>
  );
};

export default PriceChart;
