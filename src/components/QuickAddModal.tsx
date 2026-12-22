import React, { useEffect, useMemo, useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import type { Expense, TipologiaSpesa } from '../types/finance';
import { tapFeedback } from '../utils/haptics';
import { getCurrentMonthKey, getSelectableMonths, matchCategory, toLocalIsoDate } from '../utils/financeEngine';
import { formatAmountInput, parseAmount } from '../utils/amount';
import type { FrequentExpense } from '../utils/frequentExpenses';
import { formatDayLabel, MONTH_NAMES_IT } from '../utils/formatters';
import { BudgetHint } from './BudgetHint';
import { FrequentExpenses } from './FrequentExpenses';
import { CategoryIcon } from './ui/CategoryIcon';
import { ModalDialog } from './ui/ModalDialog';

export interface QuickAddEditTarget {
  monthKey: string;
  expense: Expense;
}

interface QuickAddModalProps {
  open: boolean;
  onClose: () => void;
  defaultMonthKey: string;
  editTarget?: QuickAddEditTarget | null;
}

export const QuickAddModal: React.FC<QuickAddModalProps> = ({
  open,
  onClose,
  defaultMonthKey,
  editTarget,
}) => {
  const { state, addExpense, addFrequentExpense, updateExpense, deleteExpense, addExtraIncome, ensureMonthOpen } = useFinance();

  const [mode, setMode] = useState<'uscita' | 'entrata'>('uscita');
  const [monthKey, setMonthKey] = useState(defaultMonthKey);
  const [data, setData] = useState(() => toLocalIsoDate(new Date()));
  const [noDate, setNoDate] = useState(false);
  const [descrizione, setDescrizione] = useState('');
  const [importoStr, setImportoStr] = useState('');
  const [isRefund, setIsRefund] = useState(false);
  const [tipologia, setTipologia] = useState<TipologiaSpesa>('ORDINARIA');
  const [catManuale, setCatManuale] = useState<string>('');
  const [isInvestimento, setIsInvestimento] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    if (editTarget) {
      const exp = editTarget.expense;
      setMode('uscita');
      setMonthKey(editTarget.monthKey);
      setData(exp.data ?? toLocalIsoDate(new Date()));
      setNoDate(exp.data === null);
      setDescrizione(exp.descrizione);
      setIsRefund(exp.importo < 0);
      setImportoStr(formatAmountInput(Math.abs(exp.importo)));
      setTipologia(exp.tipologia);
      setCatManuale(exp.catManuale ?? '');
      setIsInvestimento(exp.isInvestimento);
    } else {
      setMode('uscita');
      setMonthKey(defaultMonthKey);
      setData(
        defaultMonthKey === getCurrentMonthKey()
          ? toLocalIsoDate(new Date())
          : `${defaultMonthKey}-01`
      );
      setNoDate(false);
      setDescrizione('');
      setImportoStr('');
      setIsRefund(false);
      setTipologia('ORDINARIA');
      setCatManuale('');
      setIsInvestimento(false);
    }
  }, [open, editTarget, defaultMonthKey]);

  const historicalDescriptions = useMemo(() => {
    const set = new Set<string>();
    for (const m of Object.values(state.months)) {
      for (const u of m.uscite) {
        if (u.descrizione) set.add(u.descrizione);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'it'));
  }, [state.months]);

  const autoCategory = useMemo(
    () => matchCategory(descrizione, state.keywordRules),
    [descrizione, state.keywordRules]
  );

  const effectivePreviewCategory = useMemo(() => {
    if (catManuale) return catManuale;
    if (isInvestimento) return 'Investimenti';
    return autoCategory;
  }, [catManuale, isInvestimento, autoCategory]);

  const monthOptions = useMemo(
    () => getSelectableMonths(state, defaultMonthKey),
    [state, defaultMonthKey]
  );

  /** Toccare la categoria riconosciuta, o quella già scelta, torna alla scelta automatica. */
  const handleCategoryTap = (nome: string) => {
    const next = nome === catManuale || nome === autoCategory ? '' : nome;
    setCatManuale(next);
    setIsInvestimento(next === 'Investimenti');
  };

  const handleToggleInvestimento = (checked: boolean) => {
    setIsInvestimento(checked);
    if (checked) {
      setCatManuale('Investimenti');
    } else if (catManuale === 'Investimenti') {
      setCatManuale('');
    }
  };

  const handleFrequent = (item: FrequentExpense) => {
    if (item.importo === null) {
      setDescrizione(item.descrizione);
      setTipologia(item.tipologia);
      setCatManuale(item.catManuale ?? '');
      setIsInvestimento(false);
      document.getElementById('qa-amount')?.focus();
      return;
    }
    addFrequentExpense(monthKey, {
      data: noDate ? null : data || null,
      descrizione: item.descrizione,
      importo: item.importo,
      tipologia: item.tipologia,
      catManuale: item.catManuale,
      isInvestimento: false,
    });
    tapFeedback();
    onClose();
  };

  const handleDelete = () => {
    if (!editTarget) return;
    deleteExpense(editTarget.monthKey, editTarget.expense.id);
    onClose();
  };

  const [selYear, selMonth] = monthKey.split('-').map(Number);
  const detailsSummary = [
    formatDayLabel(noDate ? null : data || null, toLocalIsoDate(new Date())),
    monthKey !== getCurrentMonthKey() && `${MONTH_NAMES_IT[selMonth - 1]} ${selYear}`,
    mode === 'uscita' &&
      (tipologia === 'X' ? 'imprevisto' : tipologia === 'SI' ? 'fissa' : 'ordinaria'),
    mode === 'uscita' && isRefund && 'rimborso',
  ]
    .filter(Boolean)
    .join(', ');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedAmount = parseAmount(importoStr);
    if (!Number.isFinite(cleanedAmount) || cleanedAmount === 0) {
      setErrorMsg('Inserisci un importo valido diverso da zero.');
      return;
    }

    const signedAmount =
      mode === 'uscita' ? (isRefund ? -Math.abs(cleanedAmount) : cleanedAmount) : Math.abs(cleanedAmount);

    ensureMonthOpen(monthKey);
    tapFeedback();

    if (mode === 'entrata') {
      addExtraIncome(monthKey, {
        data: noDate ? null : data || null,
        descrizione: descrizione.trim() || 'Entrata extra / rimborso',
        importo: signedAmount,
      });
      onClose();
      return;
    }

    const finalCatManuale = catManuale || null;
    const finalInv = isInvestimento || effectivePreviewCategory === 'Investimenti';

    if (editTarget) {
      updateExpense(editTarget.monthKey, editTarget.expense.id, {
        data: noDate ? null : data || null,
        descrizione: descrizione.trim(),
        importo: signedAmount,
        tipologia,
        catManuale: finalCatManuale,
        isInvestimento: finalInv,
      });
    } else {
      addExpense(monthKey, {
        data: noDate ? null : data || null,
        descrizione: descrizione.trim(),
        importo: signedAmount,
        tipologia,
        catManuale: finalCatManuale,
        isInvestimento: finalInv,
      });
    }

    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={editTarget ? 'Modifica spesa' : mode === 'uscita' ? 'Nuova spesa' : 'Nuova entrata'}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {!editTarget && (
          <div className="flex gap-2">
            {(['uscita', 'entrata'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                aria-pressed={mode === m}
                className="opt"
              >
                {m === 'uscita' ? 'Spesa' : 'Entrata'}
              </button>
            ))}
          </div>
        )}

        <div>
          <label htmlFor="qa-amount" className="hint block">
            {mode === 'uscita' && isRefund ? 'Importo rimborsato' : 'Importo'}
          </label>
          <div className="flex items-baseline gap-2 border-b border-slate-400 focus-within:border-[var(--accent)]">
            <input
              id="qa-amount"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              autoFocus
              placeholder="0,00"
              value={importoStr}
              onChange={(e) => {
                const val = e.target.value;
                if (val.startsWith('-')) {
                  setIsRefund(true);
                  setImportoStr(val.slice(1));
                } else {
                  setImportoStr(val);
                }
              }}
              className="bare h-20 w-full min-w-0 bg-transparent text-6xl font-bold tracking-[-0.045em] tabular-nums outline-none placeholder:text-slate-300 dark:placeholder:text-slate-700"
            />
            <span className="text-3xl font-bold text-slate-500 dark:text-slate-400">€</span>
          </div>
        </div>

        <div>
          <label htmlFor="qa-desc" className="hint block">
            Descrizione
          </label>
          <input
            id="qa-desc"
            type="text"
            list="qa-desc-suggestions"
            placeholder={mode === 'entrata' ? 'es. Rimborso spese, Bonus...' : 'es. Lidl, Benzina, Netflix...'}
            value={descrizione}
            onChange={(e) => setDescrizione(e.target.value)}
            className="field w-full"
          />
          <datalist id="qa-desc-suggestions">
            {historicalDescriptions.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
        </div>

        {!editTarget && mode === 'uscita' && <FrequentExpenses onPick={handleFrequent} />}

        {mode === 'uscita' && (
          <fieldset>
            <legend className="hint">
              Categoria
            </legend>
            <div className="mt-1 grid grid-cols-4 gap-1.5 sm:grid-cols-5">
              {state.categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleCategoryTap(cat.nome)}
                  aria-pressed={cat.nome === effectivePreviewCategory}
                  className="flex min-w-0 flex-col items-center gap-1 rounded-2xl border-2 border-transparent py-2 text-center text-[0.8125rem] leading-tight tracking-tight hyphens-auto hover:bg-[var(--well)] aria-pressed:border-[var(--accent)] aria-pressed:bg-[var(--well)] aria-pressed:font-semibold"
                >
                  <CategoryIcon name={cat.nome} />
                  <span className="line-clamp-2 w-full">{cat.nome}</span>
                </button>
              ))}
            </div>
            <BudgetHint
              categoryName={effectivePreviewCategory}
              monthKey={monthKey}
              importo={(isRefund ? -1 : 1) * Math.abs(parseAmount(importoStr) || 0)}
              edited={editTarget?.expense}
            />
          </fieldset>
        )}

        <details
          key={editTarget?.expense.id ?? 'nuovo'}
          open={Boolean(editTarget)}
          className="border-t border-[var(--line)]"
        >
          <summary className="cursor-pointer py-3 text-sm font-medium">
            Altri dettagli
            <span className="ml-1.5 text-xs font-normal text-slate-500 dark:text-slate-400">
              {detailsSummary}
            </span>
          </summary>
          <div className="space-y-3.5 pb-3.5">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label htmlFor="qa-date" className="hint">
                  Data
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <input
                    type="checkbox"
                    checked={noDate}
                    onChange={(e) => setNoDate(e.target.checked)}
                    className="rounded"
                  />
                  Senza data
                </label>
              </div>
              <input
                id="qa-date"
                type="date"
                disabled={noDate}
                value={data}
                onChange={(e) => setData(e.target.value)}
                className="field w-full"
              />
            </div>

            <div>
              <label htmlFor="qa-month" className="hint block">
                Mese in cui conta
              </label>
              <select
                id="qa-month"
                value={monthKey}
                disabled={Boolean(editTarget)}
                onChange={(e) => setMonthKey(e.target.value)}
                className="field w-full"
              >
                {monthOptions.map((key) => {
                  const [y, m] = key.split('-').map(Number);
                  return (
                    <option key={key} value={key}>
                      {MONTH_NAMES_IT[m - 1]} {y}
                    </option>
                  );
                })}
              </select>
            </div>

            {mode === 'uscita' && (
              <div>
                <span className="hint block">
                  Tipo di spesa
                </span>
                <div className="flex gap-2">
                  {(['ORDINARIA', 'X', 'SI'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTipologia(t)}
                      aria-pressed={tipologia === t}
                      className="opt"
                    >
                      {t === 'ORDINARIA' ? 'Ordinaria' : t === 'X' ? 'Imprevisto' : 'Fissa'}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {mode === 'uscita' && (
              <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
                <label className="inline-flex cursor-pointer items-center gap-2 py-1">
                  <input
                    type="checkbox"
                    checked={isRefund}
                    onChange={(e) => setIsRefund(e.target.checked)}
                    className="h-4 w-4"
                  />
                  È un rimborso
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 py-1">
                  <input
                    type="checkbox"
                    checked={isInvestimento}
                    onChange={(e) => handleToggleInvestimento(e.target.checked)}
                    className="h-4 w-4"
                  />
                  Investimento
                </label>
              </div>
            )}
          </div>
        </details>

        {errorMsg && (
          <p role="alert" className="text-rose-600 dark:text-rose-400">
            {errorMsg}
          </p>
        )}

        <div className="sticky -bottom-4 -mx-5 -mb-4 flex items-center gap-4 bg-[var(--card)] px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom,0px))]">
          {editTarget && (
            <button
              type="button"
              onClick={handleDelete}
              className="btn-2 text-rose-600 dark:text-rose-400"
            >
              Elimina
            </button>
          )}
          <button
            type="submit"
            className="btn flex-1"
          >
            {editTarget ? 'Salva modifiche' : mode === 'uscita' ? 'Salva spesa' : 'Salva entrata'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
};
