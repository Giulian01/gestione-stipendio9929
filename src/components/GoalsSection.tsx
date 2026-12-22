import React, { useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import type { GoalItem } from '../types/finance';
import { formatAmountInput, parseAmount } from '../utils/amount';
import { getCurrentMonthKey, toLocalIsoDate } from '../utils/financeEngine';
import { formatCurrency, formatDateFull, formatMonthLabel } from '../utils/formatters';
import { goalProgress, savedAmount, totalSetAside } from '../utils/goals';
import { addMonths } from '../utils/recurrence';
import { Hint } from './ui/Hint';
import { Meter } from './ui/Meter';
import { ModalDialog } from './ui/ModalDialog';

const FIELD_CLASS =
  'field mt-1 block w-full';
const PRIMARY_CLASS =
  'btn';
const SECONDARY_CLASS =
  'btn-2';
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
      className="sec"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="goals-title" className="ttl">
          Obiettivi
        </h2>
        <button type="button" onClick={() => setDialog({ kind: 'edit' })} className="link min-h-11">
          Aggiungi
        </button>
      </div>
      {goals.length > 0 ? (
        <>
          <p className="tabular-nums">{formatCurrency(totalSetAside(goals))} messi da parte</p>
          <Hint id="obiettivi">
            Sono ancora nel saldo, ma non in quanto puoi spendere al giorno.
          </Hint>
          <ul className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
            {goals.map((goal) => (
              <GoalRow key={goal.id} goal={goal} onOpen={setDialog} />
            ))}
          </ul>
        </>
      ) : (
        <Hint id="obiettivi-vuoto">
          Scegli una cifra da raggiungere e metti da parte un po&apos; alla volta.
        </Hint>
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
  const { deleteGoalDeposit } = useFinance();
  const monthKey = getCurrentMonthKey();
  const { saved, missing, perMonth, late, monthsAtPace } = goalProgress(goal, monthKey);
  const percent = Math.max(0, Math.min(100, (saved / goal.obiettivo) * 100));

  return (
    <li className="rounded-2xl bg-[var(--well)] p-4 [&_.btn-2]:bg-[var(--card)]">
      <div className="mb-2 flex items-baseline justify-between gap-4">
        <span className="min-w-0 truncate text-[1.0625rem] font-semibold">{goal.nome}</span>
        <span className="shrink-0 tabular-nums">
          {formatCurrency(saved)}{' '}
          <span className="hint">di {formatCurrency(goal.obiettivo)}</span>
        </span>
      </div>
      <Meter label={`Obiettivo ${goal.nome}`} percent={percent} color="#38bdf8" />

      <div className="hint mt-2 tabular-nums">
        {missing === 0 ? (
          <p className="text-emerald-700 dark:text-emerald-400">
            Obiettivo raggiunto. Quando usi il denaro, elimina l&apos;obiettivo.
          </p>
        ) : (
          <>
            {goal.scadenza && (
              <p className={late ? 'font-medium text-rose-600 dark:text-rose-400' : undefined}>
                {late
                  ? `Scadenza passata (${formatMonthLabel(goal.scadenza)}): mancano ${formatCurrency(missing)}`
                  : `Entro ${formatMonthLabel(goal.scadenza).toLowerCase()}: servono ${formatCurrency(perMonth ?? 0)} al mese`}
              </p>
            )}
            <p>
              {monthsAtPace !== null
                ? `A questo ritmo lo raggiungi a ${formatMonthLabel(addMonths(monthKey, monthsAtPace)).toLowerCase()}`
                : `Mancano ${formatCurrency(missing)}`}
            </p>
          </>
        )}
      </div>

      <div className="flex flex-wrap">
        {missing > 0 && (
          <button
            type="button"
            onClick={() => onOpen({ kind: 'move', goal, sign: 1 })}
            className={SECONDARY_CLASS}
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
        <button
          type="button"
          aria-label={`Modifica obiettivo ${goal.nome}`}
          onClick={() => onOpen({ kind: 'edit', goal })}
          className={SECONDARY_CLASS}
        >
          Modifica
        </button>
      </div>

      {goal.versamenti.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-slate-500 dark:text-slate-400">
            Movimenti ({goal.versamenti.length})
          </summary>
          <ul className="rows mt-1">
            {[...goal.versamenti]
              .sort((a, b) => b.data.localeCompare(a.data))
              .map((v) => (
                <li key={v.id} className="flex items-center justify-between gap-2 tabular-nums">
                  <span>{formatDateFull(v.data)}</span>
                  <span className="ml-auto font-medium">{formatCurrency(v.importo)}</span>
                  <button
                    type="button"
                    aria-label={`Elimina movimento del ${formatDateFull(v.data)}`}
                    onClick={() => deleteGoalDeposit(goal.id, v.id)}
                    className="link hint min-h-11"
                  >
                    Elimina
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
  const { addGoal, updateGoal, deleteGoal } = useFinance();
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
      <label className="hint block">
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
      <label className="hint block">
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
      <label className="hint block">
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
      <div className="flex items-center justify-between">
        {goal ? (
          <button
            type="button"
            onClick={() => {
              deleteGoal(goal.id);
              onClose();
            }}
            className="btn-2 text-rose-600 dark:text-rose-400"
          >
            Elimina
          </button>
        ) : (
          <span />
        )}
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
      <label className="hint block">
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
