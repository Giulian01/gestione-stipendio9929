import React from 'react';
import { useFinance } from '../context/FinanceContext';
import { computeBalanceAtPayday } from '../utils/balanceAtPayday';
import { toLocalIsoDate } from '../utils/financeEngine';
import { formatCurrency, formatDayMonth } from '../utils/formatters';
import { SalaryArrival } from './SalaryArrival';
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
  const written = bustaNonArrivata !== 0;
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
      {/* Chi l'ha già scritta non deve leggere che è in ritardo, ma che manca la conferma */}
      {!(written && daysLate > 0) && <p className="hint mt-1 tabular-nums">Stipendio {when}.</p>}
      {written && (
        <p className="mt-3 tabular-nums">
          Hai già scritto la busta paga di {formatCurrency(bustaNonArrivata)}, ma non hai confermato
          che è arrivata.{' '}
          {expected.monthKey <= today.slice(0, 7)
            ? 'La cifra in alto la conta, questa no.'
            : 'Per ora qui non è contata.'}
        </p>
      )}
      <SalaryArrival
        expected={expected}
        written={bustaNonArrivata}
        label={
          written ? 'Sì, è arrivata' : expected.data <= today ? 'È arrivato lo stipendio' : null
        }
        className="btn mt-3"
      />
    </div>
  );
};
