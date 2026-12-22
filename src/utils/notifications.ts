import type { PlannedReminder } from './reminders';

// Per dispositivo, come il permesso del browser: non va sincronizzato su Drive
const STORAGE_KEY = 'gestione_stipendio_notifiche_v1';
const CHECK_TAG = 'promemoria';
/** Chrome non controlla comunque più spesso di così. */
const CHECK_INTERVAL_MS = 12 * 60 * 60 * 1000;

interface PeriodicSyncManager {
  register: (tag: string, options: { minInterval: number }) => Promise<void>;
  unregister: (tag: string) => Promise<void>;
}
type Registration = ServiceWorkerRegistration & { periodicSync?: PeriodicSyncManager };

export type NotificationStatus = 'non-supportate' | 'bloccate' | 'spente' | 'attive';

export function getNotificationStatus(): NotificationStatus {
  if (!('Notification' in window) || !('serviceWorker' in navigator)) return 'non-supportate';
  if (Notification.permission === 'denied') return 'bloccate';
  const chosen = localStorage.getItem(STORAGE_KEY) === 'attive';
  return chosen && Notification.permission === 'granted' ? 'attive' : 'spente';
}

async function send(message: { tipo: string; piano?: PlannedReminder[] }): Promise<void> {
  const { active } = await navigator.serviceWorker.ready;
  active?.postMessage(message);
}

/** Va chiamata da un tocco: il browser chiede il permesso solo in quel momento. */
export async function enableNotifications(): Promise<NotificationStatus> {
  if ((await Notification.requestPermission()) === 'granted') {
    localStorage.setItem(STORAGE_KEY, 'attive');
  }
  return getNotificationStatus();
}

export async function disableNotifications(): Promise<void> {
  localStorage.removeItem(STORAGE_KEY);
  await send({ tipo: 'promemoria-piano', piano: [] });
  const registration: Registration = await navigator.serviceWorker.ready;
  await registration.periodicSync?.unregister(CHECK_TAG);
}

/** Aggiorna il piano nel service worker, che mostra subito gli avvisi di oggi non ancora dati. */
export function sendReminderPlan(piano: PlannedReminder[]): Promise<void> {
  return send({ tipo: 'promemoria-piano', piano });
}

export function sendTestNotification(): Promise<void> {
  return send({ tipo: 'promemoria-prova' });
}

/** Chiede il controllo ad app chiusa; false se il browser non lo concede, per esempio ad app non installata. */
export async function requestBackgroundCheck(): Promise<boolean> {
  const registration: Registration = await navigator.serviceWorker.ready;
  if (!registration.periodicSync) return false;
  try {
    await registration.periodicSync.register(CHECK_TAG, { minInterval: CHECK_INTERVAL_MS });
    return true;
  } catch {
    return false;
  }
}
