import React from 'react';
import { formatCurrency, formatDayMonth, formatNumber } from '../../utils/formatters';
import { textOn } from '../../utils/categoryStyle';

export interface CalendarDay {
  spent: number;
  /** Colore della categoria con più spesa. */
  color?: string;
  /** Spese fisse non ancora registrate che cadono quel giorno. */
  upcoming: number;
}

const WEEKDAYS = ['lun', 'mar', 'mer', 'gio', 'ven', 'sab', 'dom'];
const short = (value: number) => formatNumber(Math.round(value)).split(',')[0];

/** Il mese a quadretti: ogni giorno ha il colore della categoria in cui si è speso di più. */
export const MonthCalendar: React.FC<{
  monthKey: string;
  days: CalendarDay[];
  today: string;
  /** Giorno previsto per lo stipendio, se cade in questo mese. */
  payday?: string;
  selected: number | null;
  onSelect: (day: number | null) => void;
}> = ({ monthKey, days, today, payday, selected, onSelect }) => {
  const [year, month] = monthKey.split('-').map(Number);
  const blanks = (new Date(year, month - 1, 1).getDay() + 6) % 7;

  return (
    <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
      {WEEKDAYS.map((d) => (
        <span key={d} aria-hidden="true" className="pb-0.5 text-center text-sm text-[var(--dim)]">
          {d}
        </span>
      ))}
      {days.map(({ spent, color = '#64748b', upcoming }, i) => {
        const day = i + 1;
        const date = `${monthKey}-${String(day).padStart(2, '0')}`;
        const isPayday = date === payday;
        const planned = date > today && spent > 0;
        const filled = spent > 0 && !planned;
        const outline = planned || (upcoming > 0 && !filled);
        const amount = spent > 0 ? spent : upcoming;
        const label = [
          formatDayMonth(date),
          spent > 0 && `${planned ? 'in arrivo' : 'spesi'} ${formatCurrency(spent)}`,
          upcoming > 0 && `spese fisse in arrivo ${formatCurrency(upcoming)}`,
          isPayday && 'stipendio previsto',
        ]
          .filter(Boolean)
          .join(', ');
        return (
          <button
            key={day}
            type="button"
            aria-label={label}
            aria-pressed={selected === day}
            aria-current={date === today ? 'date' : undefined}
            onClick={() => onSelect(selected === day ? null : day)}
            className={`flex h-13 min-w-0 flex-col items-stretch justify-between rounded-lg px-1.5 py-1 text-left leading-none tabular-nums transition-opacity lg:h-17 lg:rounded-xl lg:px-2.5 lg:py-2 ${
              outline ? 'border-2 border-dashed border-amber-500' : ''
            } ${date === today ? 'outline-2 outline-offset-1 outline-[var(--ink)]' : ''} ${
              selected !== null && selected !== day ? 'opacity-35' : ''
            }`}
            style={{
              gridColumnStart: day === 1 ? blanks + 1 : undefined,
              ...(filled
                ? { backgroundColor: color, color: textOn(color) }
                : isPayday
                  ? { backgroundColor: 'var(--ink)', color: 'var(--card)' }
                  : { backgroundColor: outline ? 'transparent' : 'var(--well)' }),
            }}
          >
            <span className={`text-xs lg:text-sm ${filled || isPayday ? '' : 'text-[var(--dim)]'}`}>
              {day}
            </span>
            <span className="text-right text-[0.8125rem] font-bold tracking-tight lg:text-lg">
              {amount > 0 ? (
                short(amount)
              ) : isPayday ? (
                <>
                  <span className="lg:hidden">paga</span>
                  <span className="hidden text-sm lg:inline">stipendio</span>
                </>
              ) : (
                ''
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
};
