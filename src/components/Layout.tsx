import React, { useEffect, useRef, useState } from 'react';
import {
  CalendarDays,
  ChartColumn,
  House,
  Plus,
  Repeat,
  Settings2,
  type LucideIcon,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { useColorScheme } from '../hooks/useColorScheme';
import { formatCurrency } from '../utils/formatters';

export type AppTab = 'dashboard' | 'month' | 'analysis' | 'recurring' | 'settings';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface LayoutProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onOpenQuickAdd: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ id: AppTab; label: string; shortLabel: string; Icon: LucideIcon }> = [
  { id: 'dashboard', label: 'Home', shortLabel: 'Home', Icon: House },
  { id: 'month', label: 'Mese', shortLabel: 'Mese', Icon: CalendarDays },
  { id: 'analysis', label: 'Analisi', shortLabel: 'Analisi', Icon: ChartColumn },
  { id: 'recurring', label: 'Fisse e debiti', shortLabel: 'Fisse', Icon: Repeat },
  { id: 'settings', label: 'Opzioni', shortLabel: 'Opzioni', Icon: Settings2 },
];

const DRIVE_LABEL: Record<string, string> = {
  synced: 'Sincronizzato',
  syncing: 'Sincronizzo…',
  connecting: 'Mi collego…',
  conflict: 'Dati diversi su Drive',
  error: 'Drive: errore',
  paused: 'Ricollega Drive',
};

export const Layout: React.FC<LayoutProps> = ({
  activeTab,
  onSelectTab,
  onOpenQuickAdd,
  children,
}) => {
  const {
    state,
    timeline,
    pendingKeywordSuggestion,
    acceptKeywordSuggestion,
    dismissKeywordSuggestion,
    driveSync,
    pendingUndo,
    undoDelete,
    dismissUndo,
  } = useFinance();
  // Tiene il tema allineato a quello del dispositivo
  useColorScheme();
  const previousTab = useRef(activeTab);
  const from = useRef(0);
  if (previousTab.current !== activeTab) {
    const position = (tab: AppTab) => NAV_ITEMS.findIndex((n) => n.id === tab);
    from.current = position(activeTab) > position(previousTab.current) ? 1 : -1;
    previousTab.current = activeTab;
  }
  const [kwInput, setKwInput] = useState('');
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if (pendingKeywordSuggestion) {
      setKwInput(pendingKeywordSuggestion.keyword);
    }
  }, [pendingKeywordSuggestion]);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  useEffect(() => {
    if (!pendingUndo) return;
    const timer = window.setTimeout(dismissUndo, 8000);
    return () => window.clearTimeout(timer);
  }, [pendingUndo, dismissUndo]);

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  const latestMonth = timeline.orderedMonths[timeline.orderedMonths.length - 1];
  const currentSaldo = latestMonth ? latestMonth.saldoFinale : state.settings.saldoInizialePrimoMese;
  const displayLiquidity = state.settings.mostraLiquiditaNetta
    ? currentSaldo - timeline.unpaidDebtsTotal
    : currentSaldo;

  const handleDrive = () => {
    if (driveSync.connected && driveSync.status !== 'conflict') void driveSync.pushNow();
    else if (driveSync.status === 'paused') void driveSync.connect();
    else onSelectTab('settings');
  };

  const today = new Intl.DateTimeFormat('it-IT', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date());

  return (
    <div className="min-h-dvh">
      {/* Computer: colonna laterale */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-[var(--card)] px-4 py-6 md:flex">
        <p className="px-3 text-xl font-bold tracking-tight">Stipendio</p>
        <nav aria-label="Navigazione principale" className="mt-7 flex flex-1 flex-col gap-1">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={activeTab === item.id ? 'page' : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-left font-medium ${
                activeTab === item.id
                  ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                  : 'text-[var(--dim)] hover:bg-[var(--well)] hover:text-[var(--ink)]'
              }`}
            >
              <item.Icon className="h-5 w-5" aria-hidden="true" />
              {item.label}
            </button>
          ))}
        </nav>
        <p className="hint px-3">{state.settings.mostraLiquiditaNetta ? 'Saldo senza i debiti' : 'Saldo'}</p>
        <p className="mb-4 px-3 text-xl font-bold tabular-nums">{formatCurrency(displayLiquidity)}</p>
        <button type="button" onClick={onOpenQuickAdd} className="btn w-full">
          <Plus className="h-5 w-5" aria-hidden="true" />
          Nuova spesa
        </button>
      </aside>

      <div className="md:pl-60">
        <header className="sticky top-0 z-20 bg-[var(--bg)] px-4 pt-[env(safe-area-inset-top,0px)] sm:px-6">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-1 text-sm text-slate-500 dark:text-slate-400">
            <p className="first-letter:uppercase">{today}</p>
            <div className="flex items-center gap-4">
              {installPrompt && (
                <button type="button" onClick={handleInstallPwa} className="link min-h-11">
                  Installa
                </button>
              )}
              <button
                type="button"
                onClick={handleDrive}
                className={`min-h-11 ${
                  ['conflict', 'error', 'paused'].includes(driveSync.status)
                    ? 'link text-amber-700 dark:text-amber-300'
                    : ''
                }`}
              >
                {DRIVE_LABEL[driveSync.status] ?? 'Collega Drive'}
              </button>
            </div>
          </div>

          {driveSync.status === 'paused' && driveSync.hasUnsyncedChanges && (
            <p role="status" className="mx-auto max-w-6xl pb-3 text-sm text-amber-700 dark:text-amber-300">
              Ci sono modifiche salvate solo su questo dispositivo.
            </p>
          )}

          {/* Keyword Rule Learning Banner */}
          {pendingKeywordSuggestion && (
            <div className="mx-auto mb-3 max-w-6xl rounded-2xl bg-[var(--card)] p-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span>
                    Da ora in poi metto da solo in{' '}
                    <strong className="font-medium">{pendingKeywordSuggestion.categoria}</strong> le spese che contengono
                  </span>
                  <input
                    type="text"
                    aria-label="Parola chiave da salvare"
                    value={kwInput}
                    onChange={(e) => setKwInput(e.target.value)}
                    className="field"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      acceptKeywordSuggestion(kwInput, pendingKeywordSuggestion.categoria)
                    }
                    className="btn"
                  >
                    Salva regola
                  </button>
                  <button
                    type="button"
                    onClick={dismissKeywordSuggestion}
                    aria-label="Ignora suggerimento regola"
                    className="btn-2"
                  >
                    No
                  </button>
                </div>
              </div>
            </div>
          )}
        </header>

        <main className="px-3 pt-1 pb-24 sm:px-6 md:pb-10">
          <div
            key={activeTab}
            className="view-enter mx-auto max-w-6xl"
            style={{ '--from': `${from.current * 1.5}rem` } as React.CSSProperties}
          >
            {children}
          </div>
        </main>
      </div>

      {pendingUndo && (
        <div
          role="status"
          className="fixed inset-x-3 bottom-22 z-40 flex items-center justify-between gap-3 rounded-2xl bg-[var(--ink)] px-4 py-1.5 text-[var(--bg)] md:right-8 md:bottom-8 md:left-auto md:w-96"
        >
          <span className="min-w-0 truncate">{pendingUndo.label}</span>
          <button
            type="button"
            onClick={undoDelete}
            className="min-h-11 shrink-0 font-semibold underline underline-offset-4"
          >
            Annulla
          </button>
        </div>
      )}

      {/* Telefono: una riga sola, con la nuova spesa al centro */}
      <nav
        aria-label="Navigazione"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 items-center bg-[var(--card)] px-1 shadow-[0_-1px_0_var(--line)] md:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        {NAV_ITEMS.map((item, i) => (
          <React.Fragment key={item.id}>
            {i === 2 && (
              <button
                type="button"
                onClick={onOpenQuickAdd}
                aria-label="Nuova spesa"
                className="grid h-13 w-13 place-items-center justify-self-center rounded-full bg-[var(--accent)] text-[var(--on-accent)] active:scale-95"
              >
                <Plus className="h-7 w-7" strokeWidth={2.5} aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={activeTab === item.id ? 'page' : undefined}
              className={`flex min-h-16 flex-col items-center justify-center gap-1 text-[0.8125rem] ${
                activeTab === item.id ? 'font-bold text-[var(--accent)]' : 'text-[var(--dim)]'
              }`}
            >
              <item.Icon
                className="h-5.5 w-5.5"
                strokeWidth={activeTab === item.id ? 2.4 : 1.9}
                aria-hidden="true"
              />
              {item.shortLabel}
            </button>
          </React.Fragment>
        ))}
      </nav>
    </div>
  );
};
