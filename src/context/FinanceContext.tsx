import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { INITIAL_FINANCE_STATE } from '../data/initialSeed';
import { useGoogleDriveSync, type GoogleDriveSyncHandle } from '../hooks/useGoogleDriveSync';
import { useReminderNotifications } from '../hooks/useReminderNotifications';
import type {
  AppSettings,
  CategoryDef,
  DebtItem,
  Expense,
  ExtraIncome,
  FinanceState,
  GoalDeposit,
  GoalItem,
  KeywordRule,
  KeywordSuggestion,
  MonthData,
  RecurringItem,
} from '../types/finance';
import {
  computeTimeline,
  createEmptyMonth,
  generateMissingRecurringForMonth,
  getEffectiveCategory,
  matchCategory,
  openMonth,
  suggestKeywordFromDescription,
  toLocalIsoDate,
} from '../utils/financeEngine';
import { formatCurrency } from '../utils/formatters';
import { payDebt as applyPayment, removePayment, type PaymentInput } from '../utils/debts';
import { normalizeTypo, slugifyId } from '../utils/normalizer';
import { editRecurring, isFixedCategory, renameCategory } from '../utils/renaming';
import { addDeposits, removeDeposits } from '../utils/salarySplit';
import { addSavingsMovement, isFromAccount, removeSavingsMovement, setSavingsRate } from '../utils/savings';
import { saveSafetyCopy } from '../utils/safetyCopies';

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

type StateUpdate = (prev: FinanceState) => FinanceState;

interface PendingUndo {
  label: string;
  restore: StateUpdate;
}

function withoutId<T extends { id: string }>(items: T[], id: string): T[] {
  return items.filter((item) => item.id !== id);
}

function insertAt<T extends { id: string }>(items: T[], item: T, index: number): T[] {
  if (items.some((other) => other.id === item.id)) return items;
  return [...items.slice(0, index), item, ...items.slice(index)];
}

function updateMonth(monthKey: string, change: (month: MonthData) => MonthData): StateUpdate {
  return (prev) => {
    const [y, m] = monthKey.split('-').map(Number);
    const month = prev.months[monthKey] ?? createEmptyMonth(y, m);
    return { ...prev, months: { ...prev.months, [monthKey]: change(month) } };
  };
}

interface FinanceContextValue {
  state: FinanceState;
  timeline: ReturnType<typeof computeTimeline>;
  pendingKeywordSuggestion: KeywordSuggestion | null;
  dismissKeywordSuggestion: () => void;
  acceptKeywordSuggestion: (keyword: string, categoria: string) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  pendingUndo: PendingUndo | null;
  undoDelete: () => void;
  dismissUndo: () => void;
  ensureMonthOpen: (monthKey: string) => void;
  updateMonthIncome: (monthKey: string, patch: { bustaPaga?: number; paghetta?: number }) => void;
  addExtraIncome: (monthKey: string, income: Omit<ExtraIncome, 'id'>) => void;
  updateExtraIncome: (monthKey: string, incomeId: string, patch: Omit<ExtraIncome, 'id'>) => void;
  deleteExtraIncome: (monthKey: string, incomeId: string) => void;
  addExpense: (monthKey: string, expense: Omit<Expense, 'id'>) => void;
  /** Come addExpense, ma apre il mese e si può annullare. */
  addFrequentExpense: (monthKey: string, expense: Omit<Expense, 'id'>) => void;
  updateExpense: (monthKey: string, expenseId: string, patch: Partial<Expense>) => void;
  deleteExpense: (monthKey: string, expenseId: string) => void;
  generateRecurringInMonth: (monthKey: string) => number;
  addCategory: (cat: Omit<CategoryDef, 'id'>) => void;
  updateCategory: (id: string, patch: Partial<CategoryDef>) => void;
  /** Budget mensili per id di categoria; 0 toglie il limite. */
  setCategoryBudgets: (budgets: Record<string, number>) => void;
  deleteCategory: (id: string) => void;
  addKeywordRule: (keyword: string, categoria: string) => void;
  deleteKeywordRule: (id: string) => void;
  addRecurring: (item: Omit<RecurringItem, 'id'>) => void;
  updateRecurring: (id: string, patch: Partial<RecurringItem>) => void;
  deleteRecurring: (id: string) => void;
  addDebt: (item: Omit<DebtItem, 'id'>) => void;
  updateDebt: (id: string, patch: Partial<DebtItem>) => void;
  deleteDebt: (id: string) => void;
  /** Registra un pagamento, anche parziale, di un debito. */
  payDebt: (debtId: string, payment: PaymentInput) => void;
  deleteDebtPayment: (debtId: string, paymentId: string) => void;
  addGoal: (goal: Omit<GoalItem, 'id' | 'versamenti'>) => void;
  updateGoal: (id: string, patch: Partial<Omit<GoalItem, 'id' | 'versamenti'>>) => void;
  deleteGoal: (id: string) => void;
  /** Mette da parte del denaro, o lo riprende se l'importo è negativo. */
  addGoalDeposit: (goalId: string, deposit: Omit<GoalDeposit, 'id'>) => void;
  deleteGoalDeposit: (goalId: string, depositId: string) => void;
  /** Mette da parte le cifre scelte per ogni obiettivo e ricorda la percentuale; si può annullare. */
  splitSalary: (amounts: Record<string, number>, risparmioPercent: number, data: string) => void;
  /** Versa nei risparmi, o preleva se l'importo è negativo; `conto` aggiorna anche il saldo. */
  moveSavings: (movement: Omit<GoalDeposit, 'id'>, conto: boolean) => void;
  deleteSavingsMovement: (id: string) => void;
  /** Tasso annuo lordo dei risparmi, da quel giorno in poi. */
  changeSavingsRate: (percent: number, dal: string) => void;
  /** Sostituisce i dati dopo averne salvata una copia; false se la copia non riesce. */
  replaceState: (newState: FinanceState, reason: string) => boolean;
  resetToInitialSeed: () => boolean;
  driveSync: GoogleDriveSyncHandle;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

export const FinanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<FinanceState>(loadInitialState);
  const [pendingKeywordSuggestion, setPendingKeywordSuggestion] =
    useState<KeywordSuggestion | null>(null);
  const [pendingUndo, setPendingUndo] = useState<PendingUndo | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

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

  const ensureMonthOpen = useCallback((monthKey: string) => {
    setState((prev) => openMonth(prev, monthKey));
  }, []);

  /** Applica subito una modifica, lasciando all'utente qualche secondo per annullarla. */
  const applyWithUndo = useCallback(
    (label: string, change: StateUpdate, restore: StateUpdate) => {
      setState(change);
      setPendingUndo({ label, restore });
    },
    []
  );

  const undoDelete = useCallback(() => {
    if (pendingUndo) setState(pendingUndo.restore);
    setPendingUndo(null);
  }, [pendingUndo]);

  const dismissUndo = useCallback(() => setPendingUndo(null), []);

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

  const updateExtraIncome = useCallback(
    (monthKey: string, incomeId: string, patch: Omit<ExtraIncome, 'id'>) => {
      setState(
        updateMonth(monthKey, (m) => ({
          ...m,
          altreEntrate: m.altreEntrate.map((inc) => (inc.id === incomeId ? { ...inc, ...patch } : inc)),
        }))
      );
    },
    []
  );

  const deleteExtraIncome = useCallback(
    (monthKey: string, incomeId: string) => {
      const list = stateRef.current.months[monthKey]?.altreEntrate ?? [];
      const index = list.findIndex((i) => i.id === incomeId);
      if (index < 0) return;
      const update = (change: (items: ExtraIncome[]) => ExtraIncome[]): StateUpdate =>
        updateMonth(monthKey, (m) => ({ ...m, altreEntrate: change(m.altreEntrate) }));
      applyWithUndo(
        `Entrata "${list[index].descrizione}" eliminata`,
        update((items) => withoutId(items, incomeId)),
        update((items) => insertAt(items, list[index], index))
      );
    },
    [applyWithUndo]
  );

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

  const insertExpense = useCallback(
    (monthKey: string, expense: Omit<Expense, 'id'>): { apply: StateUpdate; id: string } => {
      const nextExpense: Expense = {
        ...expense,
        descrizione: expense.descrizione ? normalizeTypo(expense.descrizione) : '',
        id: `exp-${monthKey}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      return {
        id: nextExpense.id,
        apply: updateMonth(monthKey, (m) => ({ ...m, uscite: [...m.uscite, nextExpense] })),
      };
    },
    []
  );

  const addExpense = useCallback(
    (monthKey: string, expense: Omit<Expense, 'id'>) => {
      setState(insertExpense(monthKey, expense).apply);
      maybePromptKeyword(
        normalizeTypo(expense.descrizione),
        expense.catManuale,
        stateRef.current.keywordRules
      );
    },
    [insertExpense, maybePromptKeyword]
  );

  const addFrequentExpense = useCallback(
    (monthKey: string, expense: Omit<Expense, 'id'>) => {
      const { apply, id } = insertExpense(monthKey, expense);
      applyWithUndo(
        `${expense.descrizione} ${formatCurrency(expense.importo)} aggiunta`,
        (prev) => apply(openMonth(prev, monthKey)),
        updateMonth(monthKey, (m) => ({ ...m, uscite: withoutId(m.uscite, id) }))
      );
    },
    [applyWithUndo, insertExpense]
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

  const deleteExpense = useCallback(
    (monthKey: string, expenseId: string) => {
      const list = stateRef.current.months[monthKey]?.uscite ?? [];
      const index = list.findIndex((u) => u.id === expenseId);
      if (index < 0) return;
      const update = (change: (items: Expense[]) => Expense[]): StateUpdate =>
        updateMonth(monthKey, (m) => ({ ...m, uscite: change(m.uscite) }));
      applyWithUndo(
        `"${list[index].descrizione || 'Senza descrizione'}" eliminata`,
        update((items) => withoutId(items, expenseId)),
        update((items) => insertAt(items, list[index], index))
      );
    },
    [applyWithUndo]
  );

  const generateRecurringInMonth = useCallback((monthKey: string) => {
    const generate = (current: FinanceState) => {
      const [y, m] = monthKey.split('-').map(Number);
      return generateMissingRecurringForMonth(
        current.months[monthKey] ?? createEmptyMonth(y, m),
        current.recurring
      );
    };
    setState((prev) => ({
      ...prev,
      months: { ...prev.months, [monthKey]: generate(prev).updatedMonth },
    }));
    return generate(stateRef.current).addedCount;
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
      const { nome, ...look } = patch;
      const renamed = nome === undefined ? prev : renameCategory(prev, id, nome);
      return { ...renamed, categories: renamed.categories.map((c) => (c.id === id ? { ...c, ...look } : c)) };
    });
  }, []);

  const setCategoryBudgets = useCallback((budgets: Record<string, number>) => {
    setState((prev) => ({
      ...prev,
      categories: prev.categories.map((c) =>
        c.id in budgets ? { ...c, budgetMensile: budgets[c.id] || undefined } : c
      ),
    }));
  }, []);

  const deleteCategory = useCallback(
    (id: string) => {
      const { categories, keywordRules } = stateRef.current;
      const index = categories.findIndex((c) => c.id === id);
      const target = categories[index];
      if (!target || isFixedCategory(target.nome)) return;
      applyWithUndo(
        `Categoria "${target.nome}" eliminata`,
        (prev) => ({
          ...prev,
          categories: withoutId(prev.categories, id),
          keywordRules: prev.keywordRules.filter((r) => r.categoria !== target.nome),
        }),
        (prev) => ({
          ...prev,
          categories: insertAt(prev.categories, target, index),
          keywordRules: keywordRules.reduce(
            (rules, rule, i) => (rule.categoria === target.nome ? insertAt(rules, rule, i) : rules),
            prev.keywordRules
          ),
        })
      );
    },
    [applyWithUndo]
  );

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

  const deleteKeywordRule = useCallback(
    (id: string) => {
      const list = stateRef.current.keywordRules;
      const index = list.findIndex((item) => item.id === id);
      if (index < 0) return;
      applyWithUndo(
        `Regola "${list[index].keyword}" eliminata`,
        (prev) => ({ ...prev, keywordRules: withoutId(prev.keywordRules, id) }),
        (prev) => ({ ...prev, keywordRules: insertAt(prev.keywordRules, list[index], index) })
      );
    },
    [applyWithUndo]
  );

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
    setState((prev) => editRecurring(prev, id, patch, toLocalIsoDate(new Date())));
  }, []);

  const deleteRecurring = useCallback(
    (id: string) => {
      const list = stateRef.current.recurring;
      const index = list.findIndex((item) => item.id === id);
      if (index < 0) return;
      applyWithUndo(
        `Ricorrente "${list[index].descrizione}" eliminata`,
        (prev) => ({ ...prev, recurring: withoutId(prev.recurring, id) }),
        (prev) => ({ ...prev, recurring: insertAt(prev.recurring, list[index], index) })
      );
    },
    [applyWithUndo]
  );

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

  const deleteDebt = useCallback(
    (id: string) => {
      const list = stateRef.current.debts;
      const index = list.findIndex((item) => item.id === id);
      if (index < 0) return;
      applyWithUndo(
        `Debito "${list[index].voce}" eliminato`,
        (prev) => ({ ...prev, debts: withoutId(prev.debts, id) }),
        (prev) => ({ ...prev, debts: insertAt(prev.debts, list[index], index) })
      );
    },
    [applyWithUndo]
  );

  const payDebt = useCallback((debtId: string, payment: PaymentInput) => {
    const paymentId = `pag-${debtId}-${Date.now()}`;
    setState((prev) => applyPayment(prev, debtId, payment, paymentId));
  }, []);

  const deleteDebtPayment = useCallback(
    (debtId: string, paymentId: string) => {
      const { debts, months } = stateRef.current;
      const debt = debts.find((d) => d.id === debtId);
      const index = debt?.pagamenti?.findIndex((p) => p.id === paymentId) ?? -1;
      const payment = debt?.pagamenti?.[index];
      if (!debt || !payment) return;
      const uscite = (payment.expense && months[payment.expense.monthKey]?.uscite) ?? [];
      const expenseIndex = uscite.findIndex((u) => u.id === payment.expense?.id);
      applyWithUndo(
        `Pagamento di ${formatCurrency(payment.importo)} eliminato`,
        (prev) => removePayment(prev, debtId, paymentId),
        (prev) => {
          const restored = {
            ...prev,
            debts: prev.debts.map((d) =>
              d.id === debtId
                ? { ...d, stato: debt.stato, pagamenti: insertAt(d.pagamenti ?? [], payment, index) }
                : d
            ),
          };
          if (!payment.expense || expenseIndex < 0) return restored;
          return updateMonth(payment.expense.monthKey, (m) => ({
            ...m,
            uscite: insertAt(m.uscite, uscite[expenseIndex], expenseIndex),
          }))(restored);
        }
      );
    },
    [applyWithUndo]
  );

  const updateGoals = useCallback((change: (goals: GoalItem[]) => GoalItem[]) => {
    setState((prev) => ({ ...prev, goals: change(prev.goals ?? []) }));
  }, []);

  const addGoal = useCallback(
    (goal: Omit<GoalItem, 'id' | 'versamenti'>) => {
      const id = `goal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      updateGoals((goals) => [...goals, { ...goal, id, versamenti: [] }]);
    },
    [updateGoals]
  );

  const updateGoal = useCallback(
    (id: string, patch: Partial<Omit<GoalItem, 'id' | 'versamenti'>>) => {
      updateGoals((goals) => goals.map((g) => (g.id === id ? { ...g, ...patch } : g)));
    },
    [updateGoals]
  );

  const deleteGoal = useCallback(
    (id: string) => {
      const list = stateRef.current.goals ?? [];
      const index = list.findIndex((g) => g.id === id);
      if (index < 0) return;
      applyWithUndo(
        `Obiettivo "${list[index].nome}" eliminato`,
        (prev) => ({ ...prev, goals: withoutId(prev.goals ?? [], id) }),
        (prev) => ({ ...prev, goals: insertAt(prev.goals ?? [], list[index], index) })
      );
    },
    [applyWithUndo]
  );

  const addGoalDeposit = useCallback(
    (goalId: string, deposit: Omit<GoalDeposit, 'id'>) => {
      const id = `vers-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      updateGoals((goals) =>
        goals.map((g) =>
          g.id === goalId ? { ...g, versamenti: [...g.versamenti, { ...deposit, id }] } : g
        )
      );
    },
    [updateGoals]
  );

  const deleteGoalDeposit = useCallback(
    (goalId: string, depositId: string) => {
      const list = stateRef.current.goals?.find((g) => g.id === goalId)?.versamenti ?? [];
      const index = list.findIndex((v) => v.id === depositId);
      if (index < 0) return;
      const update =
        (change: (items: GoalDeposit[]) => GoalDeposit[]): StateUpdate =>
        (prev) => ({
          ...prev,
          goals: prev.goals?.map((g) =>
            g.id === goalId ? { ...g, versamenti: change(g.versamenti) } : g
          ),
        });
      applyWithUndo(
        `Movimento di ${formatCurrency(list[index].importo)} eliminato`,
        update((items) => withoutId(items, depositId)),
        update((items) => insertAt(items, list[index], index))
      );
    },
    [applyWithUndo]
  );

  const splitSalary = useCallback(
    (amounts: Record<string, number>, risparmioPercent: number, data: string) => {
      const total = Object.values(amounts).reduce((sum, v) => sum + v, 0);
      if (!(total > 0)) {
        updateSettings({ risparmioPercent });
        return;
      }
      const id = `vers-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const previousPercent = stateRef.current.settings.risparmioPercent;
      const withPercent = (prev: FinanceState, percent?: number): FinanceState => ({
        ...prev,
        settings: { ...prev.settings, risparmioPercent: percent },
      });
      applyWithUndo(
        `${formatCurrency(total)} messi da parte`,
        (prev) => withPercent(addDeposits(prev, amounts, data, id), risparmioPercent),
        (prev) => withPercent(removeDeposits(prev, id), previousPercent)
      );
    },
    [applyWithUndo, updateSettings]
  );

  const moveSavings = useCallback((movement: Omit<GoalDeposit, 'id'>, conto: boolean) => {
    const id = `risp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setState((prev) =>
      addSavingsMovement(openMonth(prev, movement.data.slice(0, 7)), { ...movement, id }, conto)
    );
  }, []);

  const deleteSavingsMovement = useCallback(
    (id: string) => {
      const current = stateRef.current;
      const movement = current.savings?.movimenti.find((m) => m.id === id);
      if (!movement) return;
      const conto = isFromAccount(current, movement);
      applyWithUndo(
        `Movimento di ${formatCurrency(movement.importo)} eliminato`,
        (prev) => removeSavingsMovement(prev, movement),
        (prev) =>
          addSavingsMovement(
            removeSavingsMovement(openMonth(prev, movement.data.slice(0, 7)), movement),
            movement,
            conto
          )
      );
    },
    [applyWithUndo]
  );

  const changeSavingsRate = useCallback((percent: number, dal: string) => {
    setState((prev) => setSavingsRate(prev, percent, dal));
  }, []);

  // Dopo una sostituzione dei dati l'ultima eliminazione non è più annullabile
  const replaceState = useCallback((newState: FinanceState, reason: string) => {
    if (!saveSafetyCopy(stateRef.current, reason)) return false;
    setPendingUndo(null);
    setState(newState);
    return true;
  }, []);

  const resetToInitialSeed = useCallback(
    () => replaceState(INITIAL_FINANCE_STATE, 'Prima del ripristino dei dati 2026'),
    [replaceState]
  );

  useReminderNotifications(state);
  const driveSync = useGoogleDriveSync(state, INITIAL_FINANCE_STATE, setState);

  const value = useMemo<FinanceContextValue>(
    () => ({
      state,
      timeline,
      pendingKeywordSuggestion,
      dismissKeywordSuggestion,
      acceptKeywordSuggestion,
      updateSettings,
      pendingUndo,
      undoDelete,
      dismissUndo,
      ensureMonthOpen,
      updateMonthIncome,
      addExtraIncome,
      updateExtraIncome,
      deleteExtraIncome,
      addExpense,
      addFrequentExpense,
      updateExpense,
      deleteExpense,
      generateRecurringInMonth,
      addCategory,
      updateCategory,
      setCategoryBudgets,
      deleteCategory,
      addKeywordRule,
      deleteKeywordRule,
      addRecurring,
      updateRecurring,
      deleteRecurring,
      addDebt,
      updateDebt,
      deleteDebt,
      payDebt,
      deleteDebtPayment,
      addGoal,
      updateGoal,
      deleteGoal,
      addGoalDeposit,
      deleteGoalDeposit,
      splitSalary,
      moveSavings,
      deleteSavingsMovement,
      changeSavingsRate,
      replaceState,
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
      pendingUndo,
      undoDelete,
      dismissUndo,
      ensureMonthOpen,
      updateMonthIncome,
      addExtraIncome,
      updateExtraIncome,
      deleteExtraIncome,
      addExpense,
      addFrequentExpense,
      updateExpense,
      deleteExpense,
      generateRecurringInMonth,
      addCategory,
      updateCategory,
      setCategoryBudgets,
      deleteCategory,
      addKeywordRule,
      deleteKeywordRule,
      addRecurring,
      updateRecurring,
      deleteRecurring,
      addDebt,
      updateDebt,
      deleteDebt,
      payDebt,
      deleteDebtPayment,
      addGoal,
      updateGoal,
      deleteGoal,
      addGoalDeposit,
      deleteGoalDeposit,
      splitSalary,
      moveSavings,
      deleteSavingsMovement,
      changeSavingsRate,
      replaceState,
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
