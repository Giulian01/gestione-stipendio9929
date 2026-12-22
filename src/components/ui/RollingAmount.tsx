import React from 'react';
import { formatCurrency, formatNumber } from '../../utils/formatters';

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const LINE = 1.1;
/** Larghezze in em, abbondanti, per far stare la cifra nello spazio che ha. */
const DIGIT_WIDTH = 0.62;
const SEPARATOR_WIDTH = 0.3;
const CENTS_SCALE = 0.36;

const Digit: React.FC<{ value: string }> = ({ value }) => (
  <span className="relative inline-block overflow-hidden" style={{ height: `${LINE}em` }}>
    <span className="invisible">{value}</span>
    <span
      className="digit-strip absolute inset-x-0 top-0 flex flex-col items-center"
      style={{ transform: `translateY(${-Number(value) * LINE}em)` }}
    >
      {DIGITS.map((d) => (
        <span key={d} style={{ height: `${LINE}em` }}>
          {d}
        </span>
      ))}
    </span>
  </span>
);

/** Le posizioni si contano da destra: così le unità restano unità anche se il numero si allunga. */
const Rolling: React.FC<{ text: string }> = ({ text }) => (
  <>
    {[...text].map((char, i) => {
      const key = text.length - i;
      return /\d/.test(char) ? <Digit key={key} value={char} /> : <span key={key}>{char}</span>;
    })}
  </>
);

function widthInEm(value: number): number {
  const whole = formatNumber(Math.abs(value)).split(',')[0];
  return (
    [...whole].reduce((sum, c) => sum + (/\d/.test(c) ? DIGIT_WIDTH : SEPARATOR_WIDTH), 0) +
    (value <= -0.005 ? DIGIT_WIDTH : 0) +
    2.6 * CENTS_SCALE
  );
}

/** Importo in grande: le cifre scorrono quando cambia e i centesimi restano piccoli. */
export const RollingAmount: React.FC<{
  value: number;
  maxRem: number;
  /** Importo che decide l'altezza, se quello mostrato cambia sotto il dito. */
  restValue?: number;
  className?: string;
}> = ({ value, maxRem, restValue = value, className = '' }) => {
  const [whole, cents] = formatNumber(Math.abs(value)).split(',');
  const size = (widest: number) => `min(${maxRem}rem, ${(100 / widest).toFixed(1)}cqw)`;
  const restWidth = widthInEm(restValue);

  return (
    <div className={`@container ${className}`}>
      <span className="sr-only">{formatCurrency(value)}</span>
      <div className="flex items-end" style={{ height: `calc(${LINE} * ${size(restWidth)})` }}>
        <span
          aria-hidden="true"
          className="-ml-[0.04em] flex items-start font-light tracking-[-0.045em] whitespace-nowrap tabular-nums"
          style={{ fontSize: size(Math.max(restWidth, widthInEm(value))), lineHeight: LINE }}
        >
          {value <= -0.005 ? '−' : ''}
          <Rolling text={whole} />
          <span
            className="ml-[0.12em] flex tracking-[-0.02em] text-slate-500 dark:text-slate-400"
            style={{ fontSize: `${CENTS_SCALE}em`, marginTop: '0.3em' }}
          >
            ,<Rolling text={cents} />
            <span className="ml-[0.2em]">€</span>
          </span>
        </span>
      </div>
    </div>
  );
};
