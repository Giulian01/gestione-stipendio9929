import React from 'react';
import { useFinance } from '../context/FinanceContext';
import type { DebtItem } from '../types/finance';
import { installmentsLeft, paidAmount, residualDebt } from '../utils/debts';
import { formatCurrency, formatDateFull } from '../utils/formatters';
import { Meter } from './ui/Meter';

/** Avanzamento di un debito pagato in più volte; non mostra nulla per i debiti semplici. */
export const DebtProgress: React.FC<{ debt: DebtItem }> = ({ debt }) => {
  const { deleteDebtPayment } = useFinance();
  const payments = debt.pagamenti ?? [];
  const left = installmentsLeft(debt);
  if (payments.length === 0 && !left) return null;

  const paid = paidAmount(debt);
  const percent = debt.importo > 0 ? Math.min(100, (paid / debt.importo) * 100) : 0;

  return (
    <div className="space-y-2 text-sm">
      <Meter label={`Pagato di ${debt.voce}`} percent={percent} />
      <p className="text-slate-600 tabular-nums dark:text-slate-300">
        Pagati {formatCurrency(paid)} di {formatCurrency(debt.importo)}
        {debt.stato !== 'Saldato' && (
          <>
            , restano {formatCurrency(residualDebt(debt))}
            {left ? `, ${left === 1 ? 'ultima rata' : `${left} rate`} da ${formatCurrency(debt.rata!)}` : ''}
          </>
        )}
      </p>
      {payments.length > 0 && (
        <details>
          <summary className="cursor-pointer font-medium text-slate-600 dark:text-slate-300">
            {payments.length === 1 ? '1 pagamento' : `${payments.length} pagamenti`}
          </summary>
          <ul className="rows mt-1">
            {payments.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-1 tabular-nums">
                <span>{formatDateFull(p.data)}</span>
                <span className="flex items-center gap-2 font-medium">
                  {formatCurrency(p.importo)}
                  <button
                    type="button"
                    onClick={() => deleteDebtPayment(debt.id, p.id)}
                    aria-label={`Elimina pagamento del ${formatDateFull(p.data)}`}
                    className="link hint min-h-11"
                  >
                    Elimina
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
};
