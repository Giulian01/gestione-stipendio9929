import React, { useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import type { DebtItem, TipologiaSpesa } from '../types/finance';
import { formatAmountInput, parseAmount } from '../utils/amount';
import { residualDebt } from '../utils/debts';
import { getCurrentMonthKey, getSelectableMonths, toLocalIsoDate } from '../utils/financeEngine';
import { formatCurrency, formatMonthLabel } from '../utils/formatters';
import { tapFeedback } from '../utils/haptics';
import { ModalDialog } from './ui/ModalDialog';

const FIELD_CLASS =
  'field mt-1 block w-full';

export const PayDebtModal: React.FC<{ debt: DebtItem | null; onClose: () => void }> = ({
  debt,
  onClose,
}) => (
  <ModalDialog
    open={debt !== null}
    onClose={onClose}
    title="Registra un pagamento"
    subtitle={debt ? `${debt.voce}, restano ${formatCurrency(residualDebt(debt))}` : undefined}
  >
    {debt && <PayDebtForm key={debt.id} debt={debt} onClose={onClose} />}
  </ModalDialog>
);

const PayDebtForm: React.FC<{ debt: DebtItem; onClose: () => void }> = ({ debt, onClose }) => {
  const { state, payDebt } = useFinance();
  const residual = residualDebt(debt);
  const [amount, setAmount] = useState(() =>
    formatAmountInput(Math.min(debt.rata || residual, residual))
  );
  const [createExpense, setCreateExpense] = useState(true);
  const [monthKey, setMonthKey] = useState(getCurrentMonthKey);
  const [data, setData] = useState(() => toLocalIsoDate(new Date()));
  const [tipologia, setTipologia] = useState<TipologiaSpesa>('ORDINARIA');

  const importo = parseAmount(amount);
  const tooMuch = importo > residual + 0.005;
  const valid = importo > 0 && !tooMuch;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        payDebt(debt.id, { importo, data, createExpense, monthKey, tipologia });
        tapFeedback();
        onClose();
      }}
      className="space-y-4"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="hint block">
          Importo pagato (€)
          <input
            type="text"
            inputMode="decimal"
            autoFocus
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            aria-invalid={!valid}
            className={FIELD_CLASS}
          />
        </label>
        <label className="hint block">
          Data
          <input
            type="date"
            required
            value={data}
            onChange={(e) => setData(e.target.value)}
            className={FIELD_CLASS}
          />
        </label>
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400" role="status">
        {tooMuch
          ? `Supera quanto resta da pagare (${formatCurrency(residual)}).`
          : valid && importo >= residual - 0.005
          ? 'Con questo pagamento il debito è saldato.'
          : valid
          ? `Dopo questo pagamento restano ${formatCurrency(residual - importo)}.`
          : 'Scrivi un importo maggiore di zero.'}
      </p>

      <label className="flex cursor-pointer items-start gap-2.5">
        <input
          type="checkbox"
          checked={createExpense}
          onChange={(e) => setCreateExpense(e.target.checked)}
          className="mt-1 rounded"
        />
        <span>Registra anche la spesa nei movimenti del mese</span>
      </label>

      {createExpense && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="hint block">
            Mese
            <select value={monthKey} onChange={(e) => setMonthKey(e.target.value)} className={FIELD_CLASS}>
              {getSelectableMonths(state).map((key) => (
                <option key={key} value={key}>
                  {formatMonthLabel(key)}
                </option>
              ))}
            </select>
          </label>
          <label className="hint block">
            Tipologia
            <select
              value={tipologia}
              onChange={(e) => setTipologia(e.target.value as TipologiaSpesa)}
              className={FIELD_CLASS}
            >
              <option value="ORDINARIA">Ordinaria</option>
              <option value="X">Imprevisto</option>
            </select>
          </label>
        </div>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <button
          type="button"
          onClick={onClose}
          className="btn-2"
        >
          Annulla
        </button>
        <button
          type="submit"
          disabled={!valid}
          className="btn"
        >
          Conferma pagamento
        </button>
      </div>
    </form>
  );
};
