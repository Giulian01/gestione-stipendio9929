import React, { useState } from 'react';
import { Edit2, PiggyBank, Plus, Trash2 } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import type { GoalItem } from '../types/finance';
import { formatAmountInput, parseAmount } from '../utils/amount';
import { getCurrentMonthKey, toLocalIsoDate } from '../utils/financeEngine';
import { formatCurrency, formatDateFull, formatMonthLabel } from '../utils/formatters';
import { goalProgress, savedAmount, totalSetAside } from '../utils/goals';
import { addMonths } from '../utils/recurrence';
import { ModalDialog } from './ui/ModalDialog';

const FIELD_CLASS =
  'mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950';
const PRIMARY_CLASS =
  'inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-500 disabled:opacity-50';
const SECONDARY_CLASS =
  'rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800';
const ICON_CLASS =
  'rounded-lg p-2 text-slate-500 hover:bg-slate-200 dark:text-slate-400 dark:hover:bg-slate-700';
const DEADLINE_MONTHS = 60;

type Dialog = { kind: 'edit'; goal?: GoalItem } | { kind: 'move'; goal: GoalItem; sign: 1 | -1 };

/** Obiettivi di risparmio: il denaro resta sul conto, ma esce da quanto si può spendere al giorno. */
export const GoalsSection: React.FC = () => {
  const { state } = useFinance();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const goals = state.goals ?? [];
  const close = () => setDialog(null);

  return (
    <section
      aria-labelledby="goals-title"
      className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="goals-title" className="flex items-center gap-2 text-xl font-bold tracking-tight">
            <PiggyBank className="h-5 w-5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            Obiettivi di risparmio
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {goals.length > 0
              ? `Hai messo da parte ${formatCurrency(totalSetAside(goals))}. Sono ancora nel saldo, ma non in quanto puoi spendere al giorno.`
              : "Scegli una cifra da raggiungere e metti da parte un po' alla volta."}
          </p>
        </div>
        <button type="button" onClick={() => setDialog({ kind: 'edit' })} className={PRIMARY_CLASS}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Nuovo obiettivo
        </button>
      </div>

      {goals.length > 0 && (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {goals.map((goal) => (
            <GoalRow key={goal.id} goal={goal} onOpen={setDialog} />
          ))}
        </ul>
      )}

      <ModalDialog
        open={dialog?.kind === 'edit'}
        onClose={close}
        title={dialog?.goal ? 'Modifica obiettivo' : 'Nuovo obiettivo'}
      >
        {dialog?.kind === 'edit' && <GoalForm goal={dialog.goal} onClose={close} />}
      </ModalDialog>
      <ModalDialog
        open={dialog?.kind === 'move'}
        onClose={close}
        title={dialog?.kind === 'move' && dialog.sign < 0 ? 'Riprendi denaro' : 'Metti da parte'}
        subtitle={dialog?.goal?.nome}
      >
        {dialog?.kind === 'move' && (
          <DepositForm goal={dialog.goal} sign={dialog.sign} onClose={close} />
        )}
      </ModalDialog>
    </section>
  );
};

const GoalRow: React.FC<{ goal: GoalItem; onOpen: (dialog: Dialog) => void }> = ({
  goal,
  onOpen,
}) => {
  const { deleteGoal, deleteGoalDeposit } = useFinance();
  const monthKey = getCurrentMonthKey();
  const { saved, missing, perMonth, late, monthsAtPace } = goalProgress(goal, monthKey);
  const percent = Math.max(0, Math.min(100, (saved / goal.obiettivo) * 100));

  return (
    <li className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <strong className="block truncate text-sm">{goal.nome}</strong>
          <span className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
            {formatCurrency(saved)} di {formatCurrency(goal.obiettivo)}
          </span>
        </div>
        <div className="flex shrink-0">
          <button
            type="button"
            aria-label={`Modifica obiettivo ${goal.nome}`}
            onClick={() => onOpen({ kind: 'edit', goal })}
            className={ICON_CLASS}
          >
            <Edit2 className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={`Elimina obiettivo ${goal.nome}`}
            onClick={() => deleteGoal(goal.id)}
            className={ICON_CLASS}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div
        role="progressbar"
        aria-label={`Obiettivo ${goal.nome}`}
        aria-valuenow={Math.round(percent)}
        aria-valuemin={0}
        aria-valuemax={100}
        className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"
      >
        <div className="h-full rounded-full bg-sky-600" style={{ width: `${percent}%` }} />
      </div>

      <div className="mt-2 space-y-0.5 text-xs text-slate-600 tabular-nums dark:text-slate-300">
        {missing === 0 ? (
          <p className="font-semibold text-emerald-700 dark:text-emerald-300">
            Obiettivo raggiunto. Quando usi il denaro, elimina l&apos;obiettivo.
          </p>
        ) : (
          <>
            {goal.scadenza && (
              <p className={late ? 'font-semibold text-rose-600 dark:text-rose-400' : undefined}>
                {late
                  ? `Scadenza passata (${formatMonthLabel(goal.scadenza)}): mancano ${formatCurrency(missing)}`
                  : `Entro ${formatMonthLabel(goal.scadenza)}: servono ${formatCurrency(perMonth ?? 0)} al mese`}
              </p>
            )}
            <p>
              {monthsAtPace !== null
                ? `A questo ritmo lo raggiungi a ${formatMonthLabel(addMonths(monthKey, monthsAtPace))}`
                : `Mancano ${formatCurrency(missing)}`}
            </p>
          </>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {missing > 0 && (
          <button
            type="button"
            onClick={() => onOpen({ kind: 'move', goal, sign: 1 })}
            className={PRIMARY_CLASS}
          >
            Metti da parte
          </button>
        )}
        {saved > 0 && (
          <button
            type="button"
            onClick={() => onOpen({ kind: 'move', goal, sign: -1 })}
            className={SECONDARY_CLASS}
          >
            Riprendi
          </button>
        )}
      </div>

      {goal.versamenti.length > 0 && (
        <details className="mt-2 text-xs">
          <summary className="cursor-pointer text-slate-500 dark:text-slate-400">
            Movimenti ({goal.versamenti.length})
          </summary>
          <ul className="mt-1 divide-y divide-slate-200 dark:divide-slate-700">
            {[...goal.versamenti]
              .sort((a, b) => b.data.localeCompare(a.data))
              .map((v) => (
                <li key={v.id} className="flex items-center justify-between gap-2 tabular-nums">
                  <span>{formatDateFull(v.data)}</span>
                  <span className="ml-auto font-semibold">{formatCurrency(v.importo)}</span>
                  <button
                    type="button"
                    aria-label={`Elimina movimento del ${formatDateFull(v.data)}`}
                    onClick={() => deleteGoalDeposit(goal.id, v.id)}
                    className={ICON_CLASS}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
          </ul>
        </details>
      )}
    </li>
  );
};

export const GoalForm: React.FC<{ goal?: GoalItem; onClose: () => void }> = ({ goal, onClose }) => {
  const { addGoal, updateGoal } = useFinance();
  const [nome, setNome] = useState(goal?.nome ?? '');
  const [amount, setAmount] = useState(goal ? formatAmountInput(goal.obiettivo) : '');
  const [scadenza, setScadenza] = useState(goal?.scadenza ?? '');
  const obiettivo = parseAmount(amount);
  const valid = nome.trim() !== '' && obiettivo > 0;
  const current = getCurrentMonthKey();
  const months = Array.from({ length: DEADLINE_MONTHS }, (_, i) => addMonths(current, i));
  if (scadenza && !months.includes(scadenza)) months.unshift(scadenza);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        const values = { nome: nome.trim(), obiettivo, scadenza: scadenza || undefined };
        if (goal) updateGoal(goal.id, values);
        else addGoal(values);
        onClose();
      }}
      className="space-y-4"
    >
      <label className="block text-xs font-medium">
        Per cosa risparmi?
        <input
          type="text"
          required
          autoFocus
          placeholder="es. Vacanza"
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          className={FIELD_CLASS}
        />
      </label>
      <label className="block text-xs font-medium">
        Quanto vuoi raggiungere (€)
        <input
          type="text"
          required
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className={FIELD_CLASS}
        />
      </label>
      <label className="block text-xs font-medium">
        Entro quando
        <select value={scadenza} onChange={(e) => setScadenza(e.target.value)} className={FIELD_CLASS}>
          <option value="">Senza scadenza</option>
          {months.map((key) => (
            <option key={key} value={key}>
              {formatMonthLabel(key)}
            </option>
          ))}
        </select>
      </label>
      <div className="flex justify-end">
        <button type="submit" disabled={!valid} className={PRIMARY_CLASS}>
          Salva obiettivo
        </button>
      </div>
    </form>
  );
};

const DepositForm: React.FC<{ goal: GoalItem; sign: 1 | -1; onClose: () => void }> = ({
  goal,
  sign,
  onClose,
}) => {
  const { addGoalDeposit } = useFinance();
  const { dueNow } = goalProgress(goal, getCurrentMonthKey());
  const [amount, setAmount] = useState(sign > 0 && dueNow ? formatAmountInput(dueNow) : '');
  const [data, setData] = useState(() => toLocalIsoDate(new Date()));
  const importo = parseAmount(amount);
  const saved = savedAmount(goal);
  const tooMuch = sign < 0 && importo > saved + 0.005;
  const valid = importo > 0 && !tooMuch;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        addGoalDeposit(goal.id, { data, importo: sign * importo });
        onClose();
      }}
      className="space-y-4"
    >
      <label className="block text-xs font-medium">
        Importo (€)
        <input
          type="text"
          inputMode="decimal"
          autoFocus
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          aria-invalid={tooMuch}
          className={FIELD_CLASS}
        />
      </label>
      <label className="block text-xs font-medium">
        Data
        <input
          type="date"
          required
          value={data}
          onChange={(e) => setData(e.target.value)}
          className={FIELD_CLASS}
        />
      </label>
      <p role="status" className="text-xs text-slate-500 dark:text-slate-400">
        {tooMuch
          ? `Hai messo da parte solo ${formatCurrency(saved)}.`
          : 'Non viene registrata una spesa: il saldo resta uguale.'}
      </p>
      <div className="flex justify-end">
        <button type="submit" disabled={!valid} className={PRIMARY_CLASS}>
          Conferma
        </button>
      </div>
    </form>
  );
};
