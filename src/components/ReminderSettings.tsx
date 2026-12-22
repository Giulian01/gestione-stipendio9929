import React, { useEffect, useState } from 'react';
import { Bell, BellOff, BellRing } from 'lucide-react';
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
import { buildReminderPlan, REMINDER_DAY_OPTIONS, reminderDays } from '../utils/reminders';

const SECONDARY_CLASS =
  'inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800';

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
    <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
      <div>
        <h2 className="text-base font-semibold">Promemoria</h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Ti ricorda le spese fisse in scadenza e ti avvisa se lo stipendio tarda. Li trovi nella Home.
        </p>
      </div>

      <div>
        <p id="reminder-days" className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
          Avvisami delle scadenze
        </p>
        <div role="group" aria-labelledby="reminder-days" className="grid grid-cols-3 gap-2">
          {REMINDER_DAY_OPTIONS.map((days) => (
            <button
              key={days}
              type="button"
              aria-pressed={lead === days}
              onClick={() => updateSettings({ promemoriaGiorni: days })}
              className={`rounded-xl border px-2 py-2 text-xs font-semibold transition ${
                lead === days
                  ? 'border-brand-500 bg-brand-500/10 text-brand-700 dark:text-brand-300'
                  : 'border-slate-200 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800'
              }`}
            >
              {days === 1 ? '1 giorno prima' : `${days} giorni prima`}
            </button>
          ))}
        </div>
        {!state.settings.stipendioAtteso && (
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Per l&apos;avviso sullo stipendio, scegli nella Home quando lo aspetti.
          </p>
        )}
      </div>

      <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold">
          {status === 'attive' ? (
            <BellRing className="h-4 w-4 text-brand-600 dark:text-brand-400" aria-hidden="true" />
          ) : (
            <BellOff className="h-4 w-4 text-slate-400" aria-hidden="true" />
          )}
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
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-500"
            >
              <Bell className="h-3.5 w-3.5" aria-hidden="true" />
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
