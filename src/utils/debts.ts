import type { DebtItem, DebtPayment, Expense, FinanceState, TipologiaSpesa } from '../types/finance';
import { createEmptyMonth, matchCategory } from './financeEngine';

const round = (value: number) => Math.round(value * 100) / 100;

export function paidAmount(debt: DebtItem): number {
  return round((debt.pagamenti ?? []).reduce((sum, p) => sum + p.importo, 0));
}

/** Quanto resta da pagare; un debito saldato non pesa più, anche se segnato a mano. */
export function residualDebt(debt: DebtItem): number {
  return debt.stato === 'Saldato' ? 0 : Math.max(0, round(debt.importo - paidAmount(debt)));
}

/** Rate ancora da pagare, o null se il debito non è a rate. */
export function installmentsLeft(debt: DebtItem): number | null {
  if (!debt.rata || debt.rata <= 0) return null;
  return Math.ceil(round(residualDebt(debt) / debt.rata));
}

export interface PaymentInput {
  importo: number;
  data: string;
  createExpense: boolean;
  monthKey: string;
  tipologia: TipologiaSpesa;
}

/** Registra un pagamento, anche parziale; quando copre il residuo il debito diventa saldato. */
export function payDebt(
  state: FinanceState,
  debtId: string,
  payment: PaymentInput,
  paymentId: string
): FinanceState {
  const debt = state.debts.find((d) => d.id === debtId);
  if (!debt) return state;
  const residual = residualDebt(debt);
  const importo = Math.min(round(payment.importo), residual);
  if (!(importo > 0)) return state;
  const settled = importo >= residual;

  const { monthKey } = payment;
  const record: DebtPayment = { id: paymentId, data: payment.data, importo };
  let months = state.months;
  if (payment.createExpense) {
    const [year, month] = monthKey.split('-').map(Number);
    const current = months[monthKey] ?? createEmptyMonth(year, month);
    const category = matchCategory(debt.voce, state.keywordRules);
    const partial = !settled || (debt.pagamenti ?? []).length > 0;
    const expense: Expense = {
      id: `exp-${paymentId}`,
      data: payment.data,
      descrizione: `${partial ? 'Rata' : 'Saldo'} debito: ${debt.voce}`,
      importo,
      tipologia: payment.tipologia,
      catManuale: category,
      isInvestimento: category === 'Investimenti',
    };
    record.expense = { id: expense.id, monthKey };
    months = { ...months, [monthKey]: { ...current, uscite: [...current.uscite, expense] } };
  }

  return {
    ...state,
    months,
    debts: state.debts.map((d) =>
      d.id === debtId
        ? {
            ...d,
            pagamenti: [...(d.pagamenti ?? []), record],
            stato: settled ? 'Saldato' : d.stato,
            data: settled ? (d.data ?? payment.data) : d.data,
          }
        : d
    ),
  };
}

/** Toglie un pagamento e la spesa che aveva creato; il debito torna aperto se era saldato. */
export function removePayment(state: FinanceState, debtId: string, paymentId: string): FinanceState {
  const payment = state.debts
    .find((d) => d.id === debtId)
    ?.pagamenti?.find((p) => p.id === paymentId);
  if (!payment) return state;
  const month = payment.expense && state.months[payment.expense.monthKey];
  return {
    ...state,
    months: month
      ? {
          ...state.months,
          [month.monthKey]: {
            ...month,
            uscite: month.uscite.filter((u) => u.id !== payment.expense?.id),
          },
        }
      : state.months,
    debts: state.debts.map((d) =>
      d.id === debtId
        ? {
            ...d,
            pagamenti: d.pagamenti?.filter((p) => p.id !== paymentId),
            stato: d.stato === 'Saldato' ? 'Aperto' : d.stato,
          }
        : d
    ),
  };
}
