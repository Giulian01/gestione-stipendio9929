import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { INITIAL_FINANCE_STATE } from '../data/initialSeed';
import { useGoogleDriveSync, type GoogleDriveSyncHandle } from '../hooks/useGoogleDriveSync';
import type {
  AppSettings,
  CategoryDef,
  DebtItem,
  Expense,
  ExtraIncome,
  FinanceState,
  KeywordRule,
  KeywordSuggestion,
  MonthData,
  RecurringItem,
  TipologiaSpesa,
} from '../types/finance';
import { parseExcelWorkbook } from '../utils/excelParser';
import {
  computeTimeline,
  createEmptyMonth,
  generateMissingRecurringForMonth,
  getEffectiveCategory,
  makeMonthKey,
  matchCategory,
  suggestKeywordFromDescription,
} from '../utils/financeEngine';
import { normalizeTypo, slugifyId } from '../utils/normalizer';

const STORAGE_KEY = 'gestione_stipendio_pwa_v1';

function loadInitialState(): FinanceState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as FinanceState;
      if (parsed && typeof parsed === 'object' && parsed.months && parsed.categories) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors and fall back to seed
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_FINANCE_STATE));
  } catch {
    // ignore storage quota errors
  }
  return INITIAL_FINANCE_STATE;
}

interface FinanceContextValue {
  state: FinanceState;
  timeline: ReturnType<typeof computeTimeline>;
  pendingKeywordSuggestion: KeywordSuggestion | null;
  dismissKeywordSuggestion: () => void;
  acceptKeywordSuggestion: (keyword: string, categoria: string) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  ensureMonthOpen: (year: number, month: number) => void;
  updateMonthIncome: (monthKey: string, patch: { bustaPaga?: number; paghetta?: number }) => void;
  addExtraIncome: (monthKey: string, income: Omit<ExtraIncome, 'id'>) => void;
  deleteExtraIncome: (monthKey: string, incomeId: string) => void;
  addExpense: (monthKey: string, expense: Omit<Expense, 'id'>) => void;
  updateExpense: (monthKey: string, expenseId: string, patch: Partial<Expense>) => void;
  deleteExpense: (monthKey: string, expenseId: string) => void;
  generateRecurringInMonth: (monthKey: string) => number;
  addCategory: (cat: Omit<CategoryDef, 'id'>) => void;
  updateCategory: (id: string, patch: Partial<CategoryDef>) => void;
  deleteCategory: (id: string) => void;
  addKeywordRule: (keyword: string, categoria: string) => void;
  deleteKeywordRule: (id: string) => void;
  addRecurring: (item: Omit<RecurringItem, 'id'>) => void;
  updateRecurring: (id: string, patch: Partial<RecurringItem>) => void;
  deleteRecurring: (id: string) => void;
  addDebt: (item: Omit<DebtItem, 'id'>) => void;
  updateDebt: (id: string, patch: Partial<DebtItem>) => void;
  deleteDebt: (id: string) => void;
  settleDebt: (
    debtId: string,
    options?: {
      createExpense: boolean;
      monthKey: string;
      data: string | null;
      tipologia: TipologiaSpesa;
    }
  ) => void;
  importExcelFile: (
    file: File
  ) => Promise<{
    monthsCount: number;
    expensesCount: number;
    categoriesCount: number;
    rulesCount: number;
    recurringCount: number;
    debtsCount: number;
  }>;
  applyImportedState: (newState: FinanceState) => void;
  importJsonBackup: (jsonText: string) => void;
  resetToInitialSeed: () => void;
  driveSync: GoogleDriveSyncHandle;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

export const FinanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<FinanceState>(loadInitialState);
  const [pendingKeywordSuggestion, setPendingKeywordSuggestion] =
    useState<KeywordSuggestion | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota error
    }
  }, [state]);

  // Allinea le altre schede aperte, che altrimenti salverebbero sopra una copia vecchia
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY || !event.newValue) return;
      try {
        const parsed = JSON.parse(event.newValue) as FinanceState;
        if (parsed?.months && parsed.categories) setState(parsed);
      } catch {
        // ignore malformed values
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const timeline = useMemo(() => computeTimeline(state), [state]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const ensureMonthOpen = useCallback((year: number, month: number) => {
    const key = makeMonthKey(year, month);
    setState((prev) => {
      const existing = prev.months[key];
      if (existing) {
        if (prev.settings.autoGeneraRicorrenti && !existing.ricorrentiGenerati) {
          const { updatedMonth } = generateMissingRecurringForMonth(existing, prev.recurring);
          return { ...prev, months: { ...prev.months, [key]: updatedMonth } };
        }
        return prev;
      }
      const blank = createEmptyMonth(year, month);
      const nextMonth = prev.settings.autoGeneraRicorrenti
        ? generateMissingRecurringForMonth(blank, prev.recurring).updatedMonth
        : blank;
      return {
        ...prev,
        months: { ...prev.months, [key]: nextMonth },
      };
    });
  }, []);

  const updateMonthIncome = useCallback(
    (monthKey: string, patch: { bustaPaga?: number; paghetta?: number }) => {
      setState((prev) => {
        const [y, m] = monthKey.split('-').map(Number);
        const current = prev.months[monthKey] ?? createEmptyMonth(y, m);
        return {
          ...prev,
          months: {
            ...prev.months,
            [monthKey]: {
              ...current,
              ...patch,
            },
          },
        };
      });
    },
    []
  );

  const addExtraIncome = useCallback((monthKey: string, income: Omit<ExtraIncome, 'id'>) => {
    setState((prev) => {
      const [y, m] = monthKey.split('-').map(Number);
      const current = prev.months[monthKey] ?? createEmptyMonth(y, m);
      const nextIncome: ExtraIncome = {
        ...income,
        id: `inc-${monthKey}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      return {
        ...prev,
        months: {
          ...prev.months,
          [monthKey]: {
            ...current,
            altreEntrate: [...current.altreEntrate, nextIncome],
          },
        },
      };
    });
  }, []);

  const deleteExtraIncome = useCallback((monthKey: string, incomeId: string) => {
    setState((prev) => {
      const current = prev.months[monthKey];
      if (!current) return prev;
      return {
        ...prev,
        months: {
          ...prev.months,
          [monthKey]: {
            ...current,
            altreEntrate: current.altreEntrate.filter((i) => i.id !== incomeId),
          },
        },
      };
    });
  }, []);

  const maybePromptKeyword = useCallback(
    (descrizione: string, catManuale: string | null, rules: KeywordRule[]) => {
      if (!catManuale || !descrizione.trim()) return;
      const autoCat = matchCategory(descrizione, rules);
      if (autoCat !== catManuale) {
        const suggested = suggestKeywordFromDescription(descrizione);
        if (suggested) {
          setPendingKeywordSuggestion({
            keyword: suggested,
            categoria: catManuale,
            descrizioneOriginale: descrizione,
          });
        }
      }
    },
    []
  );

  const addExpense = useCallback(
    (monthKey: string, expense: Omit<Expense, 'id'>) => {
      const cleanedDesc = expense.descrizione ? normalizeTypo(expense.descrizione) : '';
      setState((prev) => {
        const [y, m] = monthKey.split('-').map(Number);
        const current = prev.months[monthKey] ?? createEmptyMonth(y, m);
        const nextExpense: Expense = {
          ...expense,
          descrizione: cleanedDesc,
          id: `exp-${monthKey}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        };
        maybePromptKeyword(cleanedDesc, nextExpense.catManuale, prev.keywordRules);
        return {
          ...prev,
          months: {
            ...prev.months,
            [monthKey]: {
              ...current,
              uscite: [...current.uscite, nextExpense],
            },
          },
        };
      });
    },
    [maybePromptKeyword]
  );

  const updateExpense = useCallback(
    (monthKey: string, expenseId: string, patch: Partial<Expense>) => {
      setState((prev) => {
        const current = prev.months[monthKey];
        if (!current) return prev;
        let updatedTarget: Expense | null = null;
        const nextUscite = current.uscite.map((u) => {
          if (u.id !== expenseId) return u;
          const nextDesc =
            patch.descrizione !== undefined
              ? patch.descrizione
                ? normalizeTypo(patch.descrizione)
                : ''
              : u.descrizione;
          const merged: Expense = {
            ...u,
            ...patch,
            descrizione: nextDesc,
          };
          if (patch.catManuale !== undefined) {
            merged.isInvestimento =
              getEffectiveCategory(merged, prev.keywordRules) === 'Investimenti';
          }
          updatedTarget = merged;
          return merged;
        });

        if (updatedTarget && patch.catManuale) {
          maybePromptKeyword(
            (updatedTarget as Expense).descrizione,
            patch.catManuale,
            prev.keywordRules
          );
        }

        return {
          ...prev,
          months: {
            ...prev.months,
            [monthKey]: { ...current, uscite: nextUscite },
          },
        };
      });
    },
    [maybePromptKeyword]
  );

  const deleteExpense = useCallback((monthKey: string, expenseId: string) => {
    setState((prev) => {
      const current = prev.months[monthKey];
      if (!current) return prev;
      return {
        ...prev,
        months: {
          ...prev.months,
          [monthKey]: {
            ...current,
            uscite: current.uscite.filter((u) => u.id !== expenseId),
          },
        },
      };
    });
  }, []);

  const generateRecurringInMonth = useCallback((monthKey: string) => {
    let added = 0;
    setState((prev) => {
      const [y, m] = monthKey.split('-').map(Number);
      const current = prev.months[monthKey] ?? createEmptyMonth(y, m);
      const { updatedMonth, addedCount } = generateMissingRecurringForMonth(
        current,
        prev.recurring
      );
      added = addedCount;
      return {
        ...prev,
        months: {
          ...prev.months,
          [monthKey]: updatedMonth,
        },
      };
    });
    return added;
  }, []);

  const dismissKeywordSuggestion = useCallback(() => {
    setPendingKeywordSuggestion(null);
  }, []);

  const acceptKeywordSuggestion = useCallback((keyword: string, categoria: string) => {
    const cleanKw = keyword.trim().toLowerCase();
    if (!cleanKw) {
      setPendingKeywordSuggestion(null);
      return;
    }
    setState((prev) => {
      const filtered = prev.keywordRules.filter((r) => r.keyword.toLowerCase() !== cleanKw);
      const newRule: KeywordRule = {
        id: slugifyId('kw', cleanKw, Date.now()),
        keyword: cleanKw,
        categoria,
      };
      return {
        ...prev,
        keywordRules: [newRule, ...filtered],
      };
    });
    setPendingKeywordSuggestion(null);
  }, []);

  const addCategory = useCallback((cat: Omit<CategoryDef, 'id'>) => {
    setState((prev) => ({
      ...prev,
      categories: [
        ...prev.categories,
        { ...cat, id: slugifyId('cat', cat.nome, prev.categories.length) },
      ],
    }));
  }, []);

  const updateCategory = useCallback((id: string, patch: Partial<CategoryDef>) => {
    setState((prev) => {
      const oldCat = prev.categories.find((c) => c.id === id);
      const nextCategories = prev.categories.map((c) => (c.id === id ? { ...c, ...patch } : c));
      if (!oldCat || !patch.nome || patch.nome === oldCat.nome) {
        return { ...prev, categories: nextCategories };
      }
      const oldName = oldCat.nome;
      const newName = patch.nome;
      const nextRules = prev.keywordRules.map((r) =>
        r.categoria === oldName ? { ...r, categoria: newName } : r
      );
      const nextRecurring = prev.recurring.map((r) =>
        r.categoria === oldName ? { ...r, categoria: newName } : r
      );
      const nextMonths: Record<string, MonthData> = {};
      for (const [k, m] of Object.entries(prev.months)) {
        nextMonths[k] = {
          ...m,
          uscite: m.uscite.map((u) =>
            u.catManuale === oldName ? { ...u, catManuale: newName } : u
          ),
        };
      }
      return {
        ...prev,
        categories: nextCategories,
        keywordRules: nextRules,
        recurring: nextRecurring,
        months: nextMonths,
      };
    });
  }, []);

  const deleteCategory = useCallback((id: string) => {
    setState((prev) => {
      const target = prev.categories.find((c) => c.id === id);
      if (!target || target.nome === 'Altro' || target.nome === 'Investimenti') return prev;
      return {
        ...prev,
        categories: prev.categories.filter((c) => c.id !== id),
        keywordRules: prev.keywordRules.filter((r) => r.categoria !== target.nome),
      };
    });
  }, []);

  const addKeywordRule = useCallback((keyword: string, categoria: string) => {
    const clean = keyword.trim().toLowerCase();
    if (!clean) return;
    setState((prev) => {
      const withoutDup = prev.keywordRules.filter((r) => r.keyword.toLowerCase() !== clean);
      return {
        ...prev,
        keywordRules: [
          { id: slugifyId('kw', clean, Date.now()), keyword: clean, categoria },
          ...withoutDup,
        ],
      };
    });
  }, []);

  const deleteKeywordRule = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      keywordRules: prev.keywordRules.filter((r) => r.id !== id),
    }));
  }, []);

  const addRecurring = useCallback((item: Omit<RecurringItem, 'id'>) => {
    const cleaned = normalizeTypo(item.descrizione);
    setState((prev) => ({
      ...prev,
      recurring: [
        ...prev.recurring,
        {
          ...item,
          descrizione: cleaned,
          id: slugifyId('rec', cleaned, Date.now()),
        },
      ],
    }));
  }, []);

  const updateRecurring = useCallback((id: string, patch: Partial<RecurringItem>) => {
    setState((prev) => ({
      ...prev,
      recurring: prev.recurring.map((r) =>
        r.id === id
          ? {
              ...r,
              ...patch,
              descrizione:
                patch.descrizione !== undefined
                  ? normalizeTypo(patch.descrizione)
                  : r.descrizione,
            }
          : r
      ),
    }));
  }, []);

  const deleteRecurring = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      recurring: prev.recurring.filter((r) => r.id !== id),
    }));
  }, []);

  const addDebt = useCallback((item: Omit<DebtItem, 'id'>) => {
    setState((prev) => ({
      ...prev,
      debts: [
        ...prev.debts,
        {
          ...item,
          id: slugifyId('deb', item.voce, Date.now()),
        },
      ],
    }));
  }, []);

  const updateDebt = useCallback((id: string, patch: Partial<DebtItem>) => {
    setState((prev) => ({
      ...prev,
      debts: prev.debts.map((d) => (d.id === id ? { ...d, ...patch } : d)),
    }));
  }, []);

  const deleteDebt = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      debts: prev.debts.filter((d) => d.id !== id),
    }));
  }, []);

  const settleDebt = useCallback(
    (
      debtId: string,
      options?: {
        createExpense: boolean;
        monthKey: string;
        data: string | null;
        tipologia: TipologiaSpesa;
      }
    ) => {
      setState((prev) => {
        const debt = prev.debts.find((d) => d.id === debtId);
        if (!debt) return prev;
        const todayIso = new Date().toISOString().slice(0, 10);
        const nextDebts = prev.debts.map((d) =>
          d.id === debtId
            ? {
                ...d,
                stato: 'Saldato' as const,
                data: d.data ?? options?.data ?? todayIso,
              }
            : d
        );

        if (!options?.createExpense) {
          return { ...prev, debts: nextDebts };
        }

        const [y, m] = options.monthKey.split('-').map(Number);
        const currentMonth = prev.months[options.monthKey] ?? createEmptyMonth(y, m);
        const desc = `Saldo debito: ${debt.voce}`;
        const autoCat = matchCategory(debt.voce, prev.keywordRules);
        const expense: Expense = {
          id: `exp-debt-${debt.id}-${Date.now()}`,
          data: options.data ?? todayIso,
          descrizione: desc,
          importo: debt.importo,
          tipologia: options.tipologia,
          catManuale: autoCat !== 'Altro' ? autoCat : 'Altro',
          isInvestimento: autoCat === 'Investimenti',
        };

        return {
          ...prev,
          debts: nextDebts,
          months: {
            ...prev.months,
            [options.monthKey]: {
              ...currentMonth,
              uscite: [...currentMonth.uscite, expense],
            },
          },
        };
      });
    },
    []
  );

  const importExcelFile = useCallback(async (file: File) => {
    const buffer = await file.arrayBuffer();
    const result = parseExcelWorkbook(buffer);
    setState(result.state);
    return result.summary;
  }, []);

  const applyImportedState = useCallback((newState: FinanceState) => {
    setState(newState);
  }, []);

  const importJsonBackup = useCallback((jsonText: string) => {
    const parsed = JSON.parse(jsonText) as FinanceState;
    if (!parsed || typeof parsed !== 'object' || !parsed.months || !parsed.settings) {
      throw new Error('File JSON non valido per Gestione Stipendio.');
    }
    setState(parsed);
  }, []);

  const resetToInitialSeed = useCallback(() => {
    setState(INITIAL_FINANCE_STATE);
  }, []);

  const driveSync = useGoogleDriveSync(state, INITIAL_FINANCE_STATE, applyImportedState);

  const value = useMemo<FinanceContextValue>(
    () => ({
      state,
      timeline,
      pendingKeywordSuggestion,
      dismissKeywordSuggestion,
      acceptKeywordSuggestion,
      updateSettings,
      ensureMonthOpen,
      updateMonthIncome,
      addExtraIncome,
      deleteExtraIncome,
      addExpense,
      updateExpense,
      deleteExpense,
      generateRecurringInMonth,
      addCategory,
      updateCategory,
      deleteCategory,
      addKeywordRule,
      deleteKeywordRule,
      addRecurring,
      updateRecurring,
      deleteRecurring,
      addDebt,
      updateDebt,
      deleteDebt,
      settleDebt,
      importExcelFile,
      applyImportedState,
      importJsonBackup,
      resetToInitialSeed,
      driveSync,
    }),
    [
      state,
      timeline,
      pendingKeywordSuggestion,
      dismissKeywordSuggestion,
      acceptKeywordSuggestion,
      updateSettings,
      ensureMonthOpen,
      updateMonthIncome,
      addExtraIncome,
      deleteExtraIncome,
      addExpense,
      updateExpense,
      deleteExpense,
      generateRecurringInMonth,
      addCategory,
      updateCategory,
      deleteCategory,
      addKeywordRule,
      deleteKeywordRule,
      addRecurring,
      updateRecurring,
      deleteRecurring,
      addDebt,
      updateDebt,
      deleteDebt,
      settleDebt,
      importExcelFile,
      applyImportedState,
      importJsonBackup,
      resetToInitialSeed,
      driveSync,
    ]
  );

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
};

export function useFinance(): FinanceContextValue {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error('useFinance must be used inside FinanceProvider');
  return ctx;
}
