import React from 'react';
import { Trash2 } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import type { DebtItem } from '../types/finance';
import { installmentsLeft, paidAmount, residualDebt } from '../utils/debts';
import { formatCurrency, formatDateFull } from '../utils/formatters';

/** Avanzamento di un debito pagato in più volte; non mostra nulla per i debiti semplici. */
export const DebtProgress: React.FC<{ debt: DebtItem }> = ({ debt }) => {
  const { deleteDebtPayment } = useFinance();
  const payments = debt.pagamenti ?? [];
  const left = installmentsLeft(debt);
  if (payments.length === 0 && !left) return null;

  const paid = paidAmount(debt);
  const percent = debt.importo > 0 ? Math.min(100, (paid / debt.importo) * 100) : 0;

  return (
    <div className="space-y-1.5 text-xs">
      <div
        role="progressbar"
        aria-label={`Pagato di ${debt.voce}`}
        aria-valuenow={Math.round(percent)}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"
      >
        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${percent}%` }} />
      </div>
      <p className="text-slate-600 tabular-nums dark:text-slate-300">
        Pagati {formatCurrency(paid)} di {formatCurrency(debt.importo)}
        {debt.stato !== 'Saldato' && (
          <>
            {' '}· restano <strong>{formatCurrency(residualDebt(debt))}</strong>
            {left ? ` · ${left === 1 ? 'ultima rata' : `${left} rate`} da ${formatCurrency(debt.rata!)}` : ''}
          </>
        )}
      </p>
      {payments.length > 0 && (
        <details>
          <summary className="cursor-pointer font-medium text-slate-600 dark:text-slate-300">
            {payments.length === 1 ? '1 pagamento' : `${payments.length} pagamenti`}
          </summary>
          <ul className="mt-1 divide-y divide-slate-200 dark:divide-slate-700">
            {payments.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-1 tabular-nums">
                <span>{formatDateFull(p.data)}</span>
                <span className="flex items-center gap-2 font-semibold">
                  {formatCurrency(p.importo)}
                  <button
                    type="button"
                    onClick={() => deleteDebtPayment(debt.id, p.id)}
                    aria-label={`Elimina pagamento del ${formatDateFull(p.data)}`}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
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
