import React, { useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import { formatAmountInput, parseAmount } from '../utils/amount';
import { toLocalIsoDate } from '../utils/financeEngine';
import { formatCurrency, formatDateFull } from '../utils/formatters';
import { tapFeedback } from '../utils/haptics';
import { SAVINGS_TAX_PERCENT, savingsAt, savingsRateOn, savingsYield } from '../utils/savings';
import { ModalDialog } from './ui/ModalDialog';
import { RollingAmount } from './ui/RollingAmount';

const FIELD_CLASS = 'field mt-1 block w-full';
/** Tasso proposto al primo versamento. */
const DEFAULT_RATE = 2.75;

type Dialog = 'versa' | 'preleva' | 'tasso';

const TITLES: Record<Dialog, string> = {
  versa: 'Metti nei risparmi',
  preleva: 'Riprendi dai risparmi',
  tasso: 'Tasso di interesse',
};

/** Con tre decimali sotto i dieci centesimi: su piccole somme un giorno vale pochi centesimi. */
const smallCurrency = new Intl.NumberFormat('it-IT', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 3,
});
const formatEarning = (value: number) =>
  value > 0 && value < 0.1 ? smallCurrency.format(value) : formatCurrency(value);

/** I risparmi su un conto a parte e quanto rendono al giorno, al mese e all'anno. */
export const SavingsSection: React.FC = () => {
  const { state, deleteSavingsMovement } = useFinance();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const today = toLocalIsoDate(new Date());
  const savings = state.savings;
  const movements = savings?.movimenti ?? [];
  const { saldo, interessiNetti } = savingsAt(savings, today);
  const percent = savings ? savingsRateOn(savings, today) : DEFAULT_RATE;
  const { lordo, netto } = savingsYield(saldo, percent);
  const close = () => setDialog(null);

  return (
    <section aria-labelledby="savings-title" className="sec">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="savings-title" className="ttl">
          Risparmi
        </h2>
        {movements.length > 0 && (
          <button type="button" onClick={() => setDialog('tasso')} className="link min-h-11">
            Tasso {formatAmountInput(percent)}%
          </button>
        )}
      </div>

      {movements.length > 0 ? (
        <>
          <RollingAmount
            value={saldo}
            maxRem={2.5}
            className={saldo < 0 ? 'text-rose-600 dark:text-rose-400' : ''}
          />
          <p className="hint tabular-nums">
            {interessiNetti > 0
              ? `Compresi ${formatCurrency(interessiNetti)} di interessi netti già guadagnati`
              : 'Gli interessi si vedono dal giorno dopo il versamento'}
          </p>

          <h3 className="mt-4 font-semibold">Quanto ti rendono</h3>
          <dl className="mt-2 grid grid-cols-3 gap-2 tabular-nums">
            {(
              [
                ['Al giorno', 'giorno'],
                ['Al mese', 'mese'],
                ['All’anno', 'anno'],
              ] as const
            ).map(([label, key]) => (
              <div key={key} className="rounded-2xl bg-[var(--well)] p-3">
                <dt className="text-sm text-[var(--dim)]">{label}</dt>
                <dd className="mt-0.5 text-lg font-bold text-emerald-700 dark:text-emerald-400">
                  {formatEarning(netto[key])}
                </dd>
                <dd className="text-xs text-[var(--dim)]">{formatEarning(lordo[key])} lordi</dd>
              </div>
            ))}
          </dl>
          <p className="hint mt-2">
            In verde il netto, tolte le tasse del {SAVINGS_TAX_PERCENT}%. È una stima se cifra e tasso
            restano questi.
          </p>
        </>
      ) : (
        <p className="hint mt-1">
          Segna i soldi che tieni su un conto con interessi: vedrai quanto guadagni al giorno, al mese
          e all&apos;anno.
        </p>
      )}

      <div className="mt-3 flex flex-wrap">
        <button type="button" onClick={() => setDialog('versa')} className="btn-2">
          Metti nei risparmi
        </button>
        {saldo > 0 && (
          <button type="button" onClick={() => setDialog('preleva')} className="btn-2">
            Riprendi
          </button>
        )}
      </div>

      {movements.length > 0 && (
        <details className="mt-1">
          <summary className="link min-h-11 cursor-pointer py-2.5">
            Movimenti ({movements.length})
          </summary>
          <ul className="rows">
            {[...movements]
              .sort((a, b) => b.data.localeCompare(a.data))
              .map((m) => (
                <li key={m.id} className="flex items-center gap-3 tabular-nums">
                  <span>{formatDateFull(m.data)}</span>
                  <span className="ml-auto font-medium">{formatCurrency(m.importo)}</span>
                  <button
                    type="button"
                    aria-label={`Elimina movimento del ${formatDateFull(m.data)}`}
                    onClick={() => deleteSavingsMovement(m.id)}
                    className="link hint min-h-11"
                  >
                    Elimina
                  </button>
                </li>
              ))}
          </ul>
        </details>
      )}

      <ModalDialog open={dialog !== null} onClose={close} title={dialog ? TITLES[dialog] : ''}>
        {dialog === 'tasso' && <RateForm percent={percent} today={today} onClose={close} />}
        {(dialog === 'versa' || dialog === 'preleva') && (
          <MoveForm
            sign={dialog === 'versa' ? 1 : -1}
            available={saldo}
            askRate={!savings?.tassi.length}
            today={today}
            onClose={close}
          />
        )}
      </ModalDialog>
    </section>
  );
};

const validRate = (percent: number) => percent >= 0 && percent <= 100;

const RateField: React.FC<{ value: string; onChange: (value: string) => void; autoFocus?: boolean }> = ({
  value,
  onChange,
  autoFocus,
}) => (
  <label className="hint block">
    Interesse annuo lordo (%)
    <input
      type="text"
      inputMode="decimal"
      required
      autoFocus={autoFocus}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={FIELD_CLASS}
    />
  </label>
);

const DateField: React.FC<{
  label: string;
  value: string;
  max: string;
  onChange: (value: string) => void;
}> = ({ label, value, max, onChange }) => (
  <label className="hint block">
    {label}
    <input
      type="date"
      required
      max={max}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={FIELD_CLASS}
    />
  </label>
);

const MoveForm: React.FC<{
  sign: 1 | -1;
  available: number;
  askRate: boolean;
  today: string;
  onClose: () => void;
}> = ({ sign, available, askRate, today, onClose }) => {
  const { state, moveSavings, changeSavingsRate } = useFinance();
  const [amount, setAmount] = useState('');
  const [rate, setRate] = useState(formatAmountInput(DEFAULT_RATE));
  const [data, setData] = useState(today);
  const [conto, setConto] = useState(true);
  const importo = parseAmount(amount);
  const percent = parseAmount(rate);
  const tooMuch = sign < 0 && importo > available + 0.005;
  const valid =
    importo > 0 && !tooMuch && data !== '' && data <= today && (!askRate || validRate(percent));
  const restart = state.settings.ripartenza;
  const alreadyCounted = conto && restart && data !== '' && data < restart.data;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        if (askRate) changeSavingsRate(percent, data);
        moveSavings({ data, importo: sign * importo }, conto);
        tapFeedback();
        onClose();
      }}
      className="space-y-4"
    >
      <label className="hint block">
        Importo (€)
        <input
          type="text"
          inputMode="decimal"
          required
          autoFocus
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          aria-invalid={tooMuch}
          className={FIELD_CLASS}
        />
      </label>
      {askRate && <RateField value={rate} onChange={setRate} />}
      <DateField label="In che giorno" value={data} max={today} onChange={setData} />
      <label className="flex cursor-pointer items-start gap-2.5 font-medium">
        <input
          type="checkbox"
          checked={conto}
          onChange={(e) => setConto(e.target.checked)}
          className="mt-0.5 rounded"
        />
        {sign > 0 ? 'Toglili dal saldo del conto' : 'Rimettili nel saldo del conto'}
      </label>
      <p role="status" className="hint">
        {tooMuch
          ? `Nei risparmi hai ${formatCurrency(available)}.`
          : alreadyCounted
            ? `Il saldo del conto non cambia: riparte dal ${formatDateFull(restart.data)}, dopo questo giorno.`
            : conto
              ? 'Non conta come spesa né come entrata.'
              : sign > 0
                ? 'Il saldo del conto resta com’è: va bene se quei soldi non erano lì o li hai già tolti.'
                : 'Il saldo del conto resta com’è.'}
      </p>
      <div className="flex justify-end">
        <button type="submit" disabled={!valid} className="btn">
          Conferma
        </button>
      </div>
    </form>
  );
};

const RateForm: React.FC<{ percent: number; today: string; onClose: () => void }> = ({
  percent: current,
  today,
  onClose,
}) => {
  const { changeSavingsRate } = useFinance();
  const [rate, setRate] = useState(formatAmountInput(current));
  const [dal, setDal] = useState(today);
  const percent = parseAmount(rate);
  const valid = validRate(percent) && dal !== '' && dal <= today;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        changeSavingsRate(percent, dal);
        tapFeedback();
        onClose();
      }}
      className="space-y-4"
    >
      <RateField value={rate} onChange={setRate} autoFocus />
      <DateField label="Vale dal" value={dal} max={today} onChange={setDal} />
      <p className="hint">Gli interessi guadagnati prima di quel giorno non cambiano.</p>
      <div className="flex justify-end">
        <button type="submit" disabled={!valid} className="btn">
          Salva
        </button>
      </div>
    </form>
  );
};
