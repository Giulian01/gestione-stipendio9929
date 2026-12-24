import React from 'react';
import { useFinance } from '../context/FinanceContext';
import { computeBalanceAtPayday } from '../utils/balanceAtPayday';
import { toLocalIsoDate } from '../utils/financeEngine';
import { formatCurrency, formatDayMonth } from '../utils/formatters';
import { RollingAmount } from './ui/RollingAmount';

/** Nel mese in corso: quanto resta sul conto fino al prossimo stipendio. */
export const PaydayBalance: React.FC = () => {
  const { state, timeline } = useFinance();
  const today = toLocalIsoDate(new Date());
  const expected = state.settings.stipendioAtteso;

  if (!expected) {
    return (
      <p className="hint mt-4">
        Scrivi in Home quando aspetti lo stipendio e qui vedrai quanto ti resta fino a quel giorno.
      </p>
    );
  }

  const { saldo, bustaNonArrivata, daysLate } = computeBalanceAtPayday(
    state,
    timeline,
    expected,
    today,
  );
  const date = formatDayMonth(expected.data);
  let when = `previsto verso il ${date}`;
  if (expected.data === today) when = 'previsto oggi';
  if (daysLate > 0) {
    when = `previsto il ${date}, in ritardo di ${daysLate === 1 ? '1 giorno' : `${daysLate} giorni`}`;
  }

  return (
    <div className="mt-4 rounded-2xl bg-[var(--well)] p-4">
      <p className="font-semibold">Fino al prossimo stipendio</p>
      <RollingAmount
        value={saldo}
        maxRem={2.25}
        className={saldo < 0 ? 'text-rose-600 dark:text-rose-400' : ''}
      />
      <p className="text-[var(--dim)]">
        {expected.data > today
          ? 'dopo le spese inserite e quelle fisse in arrivo'
          : 'dopo le spese inserite fino a oggi'}
      </p>
      <p className="hint mt-1 tabular-nums">
        Stipendio {when}.
        {bustaNonArrivata !== 0 &&
          ` I suoi ${formatCurrency(bustaNonArrivata)} qui non sono contati.`}
      </p>
    </div>
  );
};
