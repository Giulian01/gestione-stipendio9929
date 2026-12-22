import React, { useEffect, useMemo, useState } from 'react';
import { Trash2, TrendingUp } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import type { Expense, TipologiaSpesa } from '../types/finance';
import { getCurrentMonthKey, getSelectableMonths, matchCategory, toLocalIsoDate } from '../utils/financeEngine';
import { formatAmountInput, parseAmount } from '../utils/amount';
import type { FrequentExpense } from '../utils/frequentExpenses';
import { formatDayLabel, MONTH_NAMES_IT } from '../utils/formatters';
import { BudgetHint } from './BudgetHint';
import { FrequentExpenses } from './FrequentExpenses';
import { CategoryIcon } from './ui/CategoryBadge';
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
    .join(' · ');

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
      title={editTarget ? 'Modifica spesa' : 'Nuovo movimento'}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {!editTarget && (
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80">
            {(['uscita', 'entrata'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                aria-pressed={mode === m}
                className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${
                  mode === m
                    ? 'bg-white shadow-sm dark:bg-slate-950'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {m === 'uscita' ? 'Spesa' : 'Entrata'}
              </button>
            ))}
          </div>
        )}

        <div>
          <label htmlFor="qa-amount" className="block text-center text-xs font-medium text-slate-600 dark:text-slate-300">
            {mode === 'uscita' && isRefund ? 'Importo rimborsato' : 'Importo'}
          </label>
          <div className="mt-1 flex items-baseline justify-center gap-1.5 border-b-2 border-slate-200 pb-1 focus-within:border-brand-500 dark:border-slate-700 dark:focus-within:border-brand-500">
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
              className="w-full min-w-0 bg-transparent text-center text-4xl font-bold tabular-nums outline-none placeholder:text-slate-300 dark:placeholder:text-slate-600"
            />
            <span className="text-2xl font-semibold text-slate-500 dark:text-slate-400">€</span>
          </div>
        </div>

        <div>
          <label htmlFor="qa-desc" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Descrizione
          </label>
          <input
            id="qa-desc"
            type="text"
            list="qa-desc-suggestions"
            placeholder={mode === 'entrata' ? 'es. Rimborso spese, Bonus...' : 'es. Lidl, Benzina, Netflix...'}
            value={descrizione}
            onChange={(e) => setDescrizione(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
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
            <legend className="mb-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
              Categoria
              {!catManuale && descrizione.trim() !== '' && (
                <span className="font-normal text-slate-500 dark:text-slate-400"> · scelta in automatico</span>
              )}
            </legend>
            <div className="grid grid-cols-4 gap-1.5">
              {state.categories.map((cat) => {
                const selected = cat.nome === effectivePreviewCategory;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleCategoryTap(cat.nome)}
                    aria-pressed={selected}
                    className={`flex min-w-0 flex-col items-center gap-1 rounded-xl border-2 px-1 py-2 text-[11px] leading-tight transition ${
                      selected
                        ? 'font-semibold'
                        : 'border-transparent bg-slate-50 text-slate-600 hover:bg-slate-100 dark:bg-slate-800/60 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                    style={
                      selected
                        ? { borderColor: cat.colore, backgroundColor: `${cat.colore}18` }
                        : undefined
                    }
                  >
                    <span style={{ color: cat.colore }}>
                      <CategoryIcon iconName={cat.icona} className="h-5 w-5" />
                    </span>
                    <span className="line-clamp-2 w-full text-center hyphens-auto">{cat.nome}</span>
                  </button>
                );
              })}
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
          className="rounded-xl border border-slate-200 px-3.5 dark:border-slate-700"
        >
          <summary className="cursor-pointer py-3 text-sm font-semibold">
            Altri dettagli
            <span className="ml-1.5 text-xs font-normal text-slate-500 dark:text-slate-400">
              {detailsSummary}
            </span>
          </summary>
          <div className="space-y-3.5 pb-3.5">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label htmlFor="qa-date" className="text-xs font-medium text-slate-600 dark:text-slate-300">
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
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-500 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="qa-month" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Mese in cui conta
              </label>
              <select
                id="qa-month"
                value={monthKey}
                disabled={Boolean(editTarget)}
                onChange={(e) => setMonthKey(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 disabled:opacity-60"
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
                <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Tipo di spesa
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['ORDINARIA', 'X', 'SI'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTipologia(t)}
                      className={`rounded-xl border px-2 py-2 text-xs font-semibold transition ${
                        tipologia === t
                          ? t === 'X'
                            ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : t === 'SI'
                            ? 'border-violet-500 bg-violet-500/15 text-violet-700 dark:text-violet-300'
                            : 'border-brand-500 bg-brand-500/15 text-brand-700 dark:text-brand-300'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                      }`}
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
                  <TrendingUp className="h-4 w-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                  Investimento
                </label>
              </div>
            )}
          </div>
        </details>

        {errorMsg && (
          <p role="alert" className="rounded-lg bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-300">
            {errorMsg}
          </p>
        )}

        <div className="sticky bottom-0 -mx-5 -mb-4 flex gap-2 border-t border-slate-200 bg-white px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom,0px))] dark:border-slate-800 dark:bg-slate-900">
          {editTarget && (
            <button
              type="button"
              onClick={handleDelete}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 px-4 py-2.5 text-sm font-semibold text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Elimina
            </button>
          )}
          <button
            type="submit"
            className="flex-1 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
          >
            {editTarget ? 'Salva modifiche' : mode === 'uscita' ? 'Salva spesa' : 'Salva entrata'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
};
