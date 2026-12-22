import React, { useEffect, useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import { toLocalIsoDate } from '../utils/financeEngine';
import {
  disableNotifications,
  enableNotifications,
  getNotificationStatus,
  requestBackgroundCheck,
  sendReminderPlan,
  sendTestNotification,
} from '../utils/notifications';
import { Hint } from './ui/Hint';
import { buildReminderPlan, REMINDER_DAY_OPTIONS, reminderDays } from '../utils/reminders';

const SECONDARY_CLASS =
  'btn-2';

const isAndroid = /Android/i.test(navigator.userAgent);

function deliveryNote(background: boolean): string {
  if (!background) {
    return "Su questo dispositivo gli avvisi arrivano quando apri l'app. Per riceverli anche ad app chiusa, installala dal menu di Chrome o Edge.";
  }
  return isAndroid
    ? "Anche ad app chiusa il telefono controlla di solito una volta al giorno, se c'è rete. L'orario lo decide Android e qualche controllo può saltare: per una scadenza importante non contare solo su questo avviso."
    : 'Sul computer gli avvisi arrivano solo mentre il browser è in esecuzione. Se è chiuso, li ricevi quando lo riapri.';
}

export const ReminderSettings: React.FC = () => {
  const { state, updateSettings } = useFinance();
  const [status, setStatus] = useState(getNotificationStatus);
  const [background, setBackground] = useState<boolean | null>(null);
  const lead = reminderDays(state.settings);

  useEffect(() => {
    if (status !== 'attive') return;
    let current = true;
    void requestBackgroundCheck().then((granted) => {
      if (current) setBackground(granted);
    });
    return () => {
      current = false;
    };
  }, [status]);

  const enable = async () => {
    const next = await enableNotifications();
    setStatus(next);
    if (next === 'attive') {
      await sendReminderPlan(buildReminderPlan(state, toLocalIsoDate(new Date())));
    }
  };

  const disable = async () => {
    await disableNotifications();
    setStatus(getNotificationStatus());
  };

  return (
    <section className="sec space-y-5">
      <div>
        <h2 className="ttl">Promemoria</h2>
        <Hint id="promemoria" className="mt-1">
          Ti ricorda le spese fisse in scadenza e ti avvisa se lo stipendio tarda. Li trovi nella Home.
        </Hint>
      </div>

      <div>
        <p id="reminder-days" className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
          Quanto prima avvisarti delle scadenze
        </p>
        <div role="group" aria-labelledby="reminder-days" className="flex flex-wrap gap-x-6">
          {REMINDER_DAY_OPTIONS.map((days) => (
            <button
              key={days}
              type="button"
              aria-pressed={lead === days}
              onClick={() => updateSettings({ promemoriaGiorni: days })}
              className="opt"
            >
              {days === 1 ? '1 giorno' : `${days} giorni`}
            </button>
          ))}
        </div>
        {!state.settings.stipendioAtteso && (
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Per l&apos;avviso sullo stipendio, scegli nella Home quando lo aspetti.
          </p>
        )}
      </div>

      <div className="pt-2">
        <h3 className="text-lg font-medium">
              Notifiche su questo dispositivo
        </h3>
        <p role="status" className="mt-1 text-xs text-slate-600 dark:text-slate-300">
          {status === 'non-supportate' && 'Questo browser non può mostrare notifiche.'}
          {status === 'bloccate' &&
            'Le notifiche sono bloccate: consentile per questa app nelle impostazioni del browser o del telefono, poi riapri questa pagina.'}
          {status === 'spente' && 'Spente. I promemoria restano visibili nella Home.'}
          {status === 'attive' && background !== null && deliveryNote(background)}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {status === 'spente' && (
            <button
              type="button"
              onClick={() => void enable()}
              className="btn"
            >
              Attiva le notifiche
            </button>
          )}
          {status === 'attive' && (
            <>
              <button type="button" onClick={() => void sendTestNotification()} className={SECONDARY_CLASS}>
                Prova una notifica
              </button>
              <button type="button" onClick={() => void disable()} className={SECONDARY_CLASS}>
                Disattiva
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  );
};
