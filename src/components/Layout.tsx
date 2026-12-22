import React, { useEffect, useRef, useState } from 'react';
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

const NAV_ITEMS: Array<{ id: AppTab; label: string; shortLabel: string }> = [
  { id: 'dashboard', label: 'Home', shortLabel: 'Home' },
  { id: 'month', label: 'Mese', shortLabel: 'Mese' },
  { id: 'analysis', label: 'Analisi', shortLabel: 'Analisi' },
  { id: 'recurring', label: 'Fisse e debiti', shortLabel: 'Fisse' },
  { id: 'settings', label: 'Opzioni', shortLabel: 'Opzioni' },
];

const DRIVE_LABEL: Record<string, string> = {
  synced: 'Sincronizzato',
  syncing: 'Sincronizzo…',
  connecting: 'Mi collego…',
  conflict: 'Dati diversi su Drive',
  error: 'Drive: errore',
  paused: 'Ricollega Drive',
};

const PLUS = (
  <svg viewBox="0 0 24 24" className="h-7 w-7 text-[var(--accent)]" aria-hidden="true">
    <path d="M12 4v16M4 12h16" stroke="currentColor" strokeWidth="2" fill="none" />
  </svg>
);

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
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-[var(--line)] bg-[var(--bg)] px-7 py-8 md:flex">
        <p className="text-lg font-medium tracking-tight">Stipendio</p>
        <nav aria-label="Navigazione principale" className="mt-10 flex flex-1 flex-col items-start gap-1">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={activeTab === item.id ? 'page' : undefined}
              className="opt"
            >
              {item.label}
            </button>
          ))}
        </nav>
        <p className="hint">{state.settings.mostraLiquiditaNetta ? 'Saldo senza i debiti' : 'Saldo'}</p>
        <p className="mb-5 text-lg tabular-nums">{formatCurrency(displayLiquidity)}</p>
        <button type="button" onClick={onOpenQuickAdd} className="btn w-full">
          Nuova spesa
        </button>
      </aside>

      <div className="md:pl-60">
        <header className="sticky top-0 z-20 bg-[var(--bg)] px-5 pt-[env(safe-area-inset-top,0px)] sm:px-8">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 text-sm text-slate-500 dark:text-slate-400">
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
            <div className="mx-auto max-w-6xl border-t border-[var(--line)] py-3 text-sm">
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

        <main className="mx-auto max-w-6xl px-5 pt-3 pb-36 sm:px-8 md:pb-16">
          <div
            key={activeTab}
            className="view-enter"
            style={{ '--from': `${from.current * 1.5}rem` } as React.CSSProperties}
          >
            {children}
          </div>
        </main>
      </div>

      {pendingUndo && (
        <div
          role="status"
          className="fixed inset-x-5 bottom-28 z-40 flex items-center justify-between gap-3 bg-[var(--ink)] px-4 py-1.5 text-[var(--bg)] md:right-8 md:bottom-8 md:left-auto md:w-96"
        >
          <span className="min-w-0 truncate">{pendingUndo.label}</span>
          <button
            type="button"
            onClick={undoDelete}
            className="link min-h-11 shrink-0"
          >
            Annulla
          </button>
        </div>
      )}

      {/* Telefono: la domanda di ogni giorno sempre a portata di pollice */}
      <div
        className="fixed inset-x-0 bottom-0 z-30 bg-[var(--bg)] px-5 md:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <button
          type="button"
          onClick={onOpenQuickAdd}
          className="flex min-h-14 w-full items-center justify-between border-t border-[var(--ink)] text-left text-[1.0625rem]"
        >
          Quanto hai speso?
          {PLUS}
        </button>
        <nav aria-label="Navigazione" className="-mx-1 flex justify-between">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={activeTab === item.id ? 'page' : undefined}
              className={`min-h-12 px-1 text-[0.9375rem] ${
                activeTab === item.id
                  ? 'font-medium text-[var(--accent)]'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {item.shortLabel}
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
};
