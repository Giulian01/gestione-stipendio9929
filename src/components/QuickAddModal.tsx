import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Sparkles, TrendingUp } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import type { Expense, TipologiaSpesa } from '../types/finance';
import { getCurrentMonthKey, makeMonthKey, matchCategory, toLocalIsoDate } from '../utils/financeEngine';
import { MONTH_NAMES_IT } from '../utils/formatters';
import { CategoryBadge } from './ui/CategoryBadge';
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
  const { state, addExpense, updateExpense, addExtraIncome, ensureMonthOpen } = useFinance();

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
      setImportoStr(Math.abs(exp.importo).toString());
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

  const monthOptions = useMemo(() => {
    const keys = new Set(Object.keys(state.months));
    const years = new Set([
      state.settings.annoLavoro,
      Number(getCurrentMonthKey().split('-')[0]),
      Number(defaultMonthKey.split('-')[0]),
    ]);
    for (const year of years) {
      for (let m = 1; m <= 12; m++) {
        keys.add(makeMonthKey(year, m));
      }
    }
    return Array.from(keys).sort();
  }, [state.months, state.settings.annoLavoro, defaultMonthKey]);

  const handleCatManualeChange = (val: string) => {
    setCatManuale(val);
    if (val === 'Investimenti') {
      setIsInvestimento(true);
    } else if (val && val !== 'Investimenti') {
      setIsInvestimento(false);
    }
  };

  const handleToggleInvestimento = (checked: boolean) => {
    setIsInvestimento(checked);
    if (checked) {
      setCatManuale('Investimenti');
    } else if (catManuale === 'Investimenti') {
      setCatManuale('');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedAmount = Number(importoStr.replace(',', '.').trim());
    if (!Number.isFinite(cleanedAmount) || cleanedAmount === 0) {
      setErrorMsg('Inserisci un importo valido diverso da zero.');
      return;
    }

    const signedAmount =
      mode === 'uscita' ? (isRefund ? -Math.abs(cleanedAmount) : cleanedAmount) : Math.abs(cleanedAmount);

    const [y, m] = monthKey.split('-').map(Number);
    ensureMonthOpen(y, m);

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
      title={editTarget ? 'Modifica movimento' : 'Inserimento rapido'}
      subtitle={
        editTarget
          ? 'Aggiorna i dettagli della spesa selezionata'
          : 'Registra una spesa o un’entrata in pochi secondi'
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {!editTarget && (
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80">
            <button
              type="button"
              onClick={() => setMode('uscita')}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                mode === 'uscita'
                  ? 'bg-white text-rose-600 shadow-sm dark:bg-slate-900 dark:text-rose-400'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              Uscita / Rimborso
            </button>
            <button
              type="button"
              onClick={() => setMode('entrata')}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                mode === 'entrata'
                  ? 'bg-white text-emerald-600 shadow-sm dark:bg-slate-900 dark:text-emerald-400'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
              Entrata extra
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="qa-amount" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Importo (€) *
            </label>
            <div className="flex items-center gap-2">
              <input
                id="qa-amount"
                type="text"
                inputMode="decimal"
                autoFocus
                placeholder="es. 24,50"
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
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-lg font-semibold tabular-nums text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            {mode === 'uscita' && (
              <button
                type="button"
                onClick={() => setIsRefund((v) => !v)}
                className={`mt-1.5 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                  isRefund
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                }`}
              >
                <span>{isRefund ? '− Rimborso / Storno attivo' : '+ Segna come rimborso (−)'}</span>
              </button>
            )}
          </div>

          <div>
            <label htmlFor="qa-month" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Mese di competenza
            </label>
            <select
              id="qa-month"
              value={monthKey}
              disabled={Boolean(editTarget)}
              onChange={(e) => setMonthKey(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 disabled:opacity-60"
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
        </div>

        <div>
          <label htmlFor="qa-desc" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Descrizione / Causale
          </label>
          <input
            id="qa-desc"
            type="text"
            list="qa-desc-suggestions"
            placeholder={mode === 'entrata' ? 'es. Rimborso spese, Bonus...' : 'es. Lidl, Benzina, Netflix...'}
            value={descrizione}
            onChange={(e) => setDescrizione(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          <datalist id="qa-desc-suggestions">
            {historicalDescriptions.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="qa-date" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Data movimento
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
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-500 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          {mode === 'uscita' && (
            <div>
              <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Tipologia spesa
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
                          : 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {t === 'ORDINARIA' ? 'Ordinaria' : t === 'X' ? 'X Imprev.' : 'SI Ricorr.'}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {mode === 'uscita' && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <Sparkles className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                <span>Categoria rilevata:</span>
                <CategoryBadge categoryName={effectivePreviewCategory} categories={state.categories} />
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-teal-700 dark:text-teal-300">
                <input
                  type="checkbox"
                  checked={isInvestimento}
                  onChange={(e) => handleToggleInvestimento(e.target.checked)}
                  className="h-4 w-4 rounded"
                />
                <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                Investimento
              </label>
            </div>

            <div className="mt-2.5">
              <label htmlFor="qa-cat" className="mb-1 block text-xs text-slate-500 dark:text-slate-400">
                Override manuale categoria (opzionale)
              </label>
              <select
                id="qa-cat"
                value={catManuale}
                onChange={(e) => handleCatManualeChange(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="">Automatica ({autoCategory})</option>
                {state.categories.map((cat) => (
                  <option key={cat.id} value={cat.nome}>
                    {cat.nome}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {errorMsg && (
          <p role="alert" className="rounded-lg bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-300">
            {errorMsg}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Annulla
          </button>
          <button
            type="submit"
            className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500"
          >
            {editTarget ? 'Salva modifiche' : 'Salva movimento'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
};
