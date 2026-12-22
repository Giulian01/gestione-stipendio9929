import { useEffect } from 'react';
import type { FinanceState } from '../types/finance';
import { toLocalIsoDate } from '../utils/financeEngine';
import { getNotificationStatus, requestBackgroundCheck, sendReminderPlan } from '../utils/notifications';
import { buildReminderPlan } from '../utils/reminders';

const HOUR_MS = 60 * 60 * 1000;

/** Tiene aggiornato il piano delle notifiche finché l'app è aperta. */
export function useReminderNotifications(state: FinanceState): void {
  useEffect(() => {
    const refresh = () => {
      if (getNotificationStatus() !== 'attive') return;
      void sendReminderPlan(buildReminderPlan(state, toLocalIsoDate(new Date())));
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    // Breve attesa: digitando un importo i dati cambiano a ogni tasto
    const soon = window.setTimeout(refresh, 1000);
    const hourly = window.setInterval(refresh, HOUR_MS);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(soon);
      window.clearInterval(hourly);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [state]);

  // A ogni apertura: l'app può essere stata installata dopo aver attivato le notifiche
  useEffect(() => {
    if (getNotificationStatus() === 'attive') void requestBackgroundCheck();
  }, []);
}
