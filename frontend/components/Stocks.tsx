"use client";
import React, { useEffect, useState } from 'react';
import { getStocks, type Stock } from '../lib/api';
import { day, NAMES, pct, TICKERS, usd } from '../lib/format';

const Spark: React.FC<{ values: number[] }> = ({ values }) => {
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const points = values.map((v, i) => `${((i / (values.length - 1)) * 64).toFixed(1)},${(22 - ((v - lo) / (hi - lo || 1)) * 20).toFixed(1)}`);
  return <svg className="spark" viewBox="0 0 64 24" aria-hidden="true"><polyline points={points.join(' ')} /></svg>;
};

/** Watchlist. Pick a stock to run the current strategy on it. */
const Stocks: React.FC<{ current: string; onPick: (ticker: string) => void }> = ({ current, onPick }) => {
  const [stocks, setStocks] = useState<Stock[]>([]);

  useEffect(() => {
    let live = true;
    getStocks()
      .then(s => { if (live) setStocks(s); })
      .catch(e => console.error('Stocks failed to load:', e));   // the names still work without prices
    return () => { live = false; };
  }, []);

  return (
    <section className="stocks">
      <h2>Stocks</h2>
      {TICKERS.map(ticker => {
        const stock = stocks.find(s => s.ticker === ticker);
        return (
          <button key={ticker} type="button" aria-current={ticker === current} onClick={() => onPick(ticker)}>
            <span className="stock-name"><strong>{ticker}</strong><span className="muted">{NAMES[ticker]}</span></span>
            {stock && (
              <span className={`stock-line ${stock.change >= 0 ? 'up' : 'down'}`}>
                <Spark values={stock.spark} />
                <span className="stock-price">{usd(stock.price, 2)}<strong>{stock.change >= 0 ? '+' : ''}{pct(stock.change)}</strong></span>
              </span>
            )}
          </button>
        );
      })}
      <p className="fine-print">
        Change over the past year.{stocks.length > 0 && ` Prices through ${day(stocks.map(s => s.date).sort()[stocks.length - 1])}.`}
      </p>
    </section>
  );
};

export default Stocks;
