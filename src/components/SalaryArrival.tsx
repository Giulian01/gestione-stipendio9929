import React, { useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import type { ExpectedSalary } from '../types/finance';
import { formatAmountInput, parseAmount } from '../utils/amount';
import { DEFAULT_PAYDAY, salaryAfter } from '../utils/dailyBudget';
import { toLocalIsoDate } from '../utils/financeEngine';
import { formatCurrency, formatMonthLabel } from '../utils/formatters';
import { tapFeedback } from '../utils/haptics';
import { SalarySplitForm } from './SalarySplitForm';
import { ModalDialog } from './ui/ModalDialog';

/**
 * Conferma che lo stipendio è arrivato, poi propone come dividerlo. Va tenuto montato anche senza
 * pulsante (`label` null): la proposta si apre quando la conferma l'ha già fatto sparire.
 */
export const SalaryArrival: React.FC<{
  expected: ExpectedSalary;
  /** Busta già scritta ma non confermata, proposta come importo. */
  written: number;
  label: string | null;
  className?: string;
}> = ({ expected, written, label, className = 'btn-2' }) => {
  const { state, updateSettings, updateMonthIncome } = useFinance();
  const [arriving, setArriving] = useState(false);
  const [amount, setAmount] = useState('');
  /** Importo appena confermato, per proporre come dividerlo. */
  const [toSplit, setToSplit] = useState<number | null>(null);
  const bustaPaga = parseAmount(amount);

  const confirmArrival = (e: React.FormEvent) => {
    e.preventDefault();
    if (!(bustaPaga > 0)) return;
    updateMonthIncome(expected.monthKey, { bustaPaga });
    updateSettings({
      stipendioAtteso: salaryAfter(
        expected,
        toLocalIsoDate(new Date()),
        state.settings.giornoStipendio ?? DEFAULT_PAYDAY,
      ),
    });
    tapFeedback();
    setArriving(false);
    setToSplit(bustaPaga);
  };

  return (
    <>
      {label && (
        <button
          type="button"
          onClick={() => {
            setAmount(written ? formatAmountInput(written) : '');
            setArriving(true);
          }}
          className={className}
        >
          {label}
        </button>
      )}

      <ModalDialog
        open={arriving}
        onClose={() => setArriving(false)}
        title="Stipendio arrivato"
        subtitle={`Viene salvato come busta paga di ${formatMonthLabel(expected.monthKey)}.`}
      >
        <form onSubmit={confirmArrival} className="space-y-6">
          <label className="block">
            <span className="hint">Importo ricevuto (€)</span>
            <input
              type="text"
              inputMode="decimal"
              autoFocus
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="field field-big block w-full"
            />
          </label>
          <button type="submit" disabled={!(bustaPaga > 0)} className="btn w-full">
            Conferma
          </button>
        </form>
      </ModalDialog>

      <ModalDialog
        open={toSplit !== null}
        onClose={() => setToSplit(null)}
        title="Come lo dividi?"
        subtitle={`Stipendio salvato: ${formatCurrency(toSplit ?? 0)}. Questa è solo una proposta.`}
      >
        {toSplit !== null && (
          <SalarySplitForm busta={toSplit} next={expected} onClose={() => setToSplit(null)} />
        )}
      </ModalDialog>
    </>
  );
};
