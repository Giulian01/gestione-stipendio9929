import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  CalendarDays,
  Cloud,
  CloudOff,
  Download,
  House,
  Moon,
  Plus,
  RefreshCw,
  Repeat,
  Settings,
  Sparkles,
  Sun,
  Wallet,
  X,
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

const NAV_ITEMS: Array<{
  id: AppTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Home', shortLabel: 'Home', icon: House },
  { id: 'month', label: 'Movimenti del mese', shortLabel: 'Mese', icon: CalendarDays },
  { id: 'analysis', label: 'Analisi', shortLabel: 'Analisi', icon: BarChart3 },
  { id: 'recurring', label: 'Spese fisse e debiti', shortLabel: 'Fisse', icon: Repeat },
  { id: 'settings', label: 'Impostazioni', shortLabel: 'Opzioni', icon: Settings },
];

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
  const { resolvedScheme, toggleTheme } = useColorScheme();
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

  const activeItem = NAV_ITEMS.find((n) => n.id === activeTab);

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200 bg-white/95 px-4 py-5 backdrop-blur md:flex dark:border-slate-800 dark:bg-slate-900/95">
        <div className="flex items-center gap-3 px-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
            <Wallet className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight">Gestione Stipendio</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Anno {new Date().getFullYear()} · PWA
            </p>
          </div>
        </div>

        <nav aria-label="Navigazione principale" className="mt-7 flex-1 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
          <div className="rounded-xl bg-slate-100 p-3 dark:bg-slate-800/70">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {state.settings.mostraLiquiditaNetta ? 'Saldo senza i debiti' : 'Saldo'}
            </p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              {formatCurrency(displayLiquidity)}
            </p>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenQuickAdd();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-500"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Nuovo movimento
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="md:pl-64">
        <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/85 px-4 py-3 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/85 sm:px-6">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 md:hidden">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white">
                <Wallet className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <p className="text-base font-bold leading-tight">
                  {activeTab === 'dashboard' ? 'Gestione Stipendio' : activeItem?.label}
                </p>
                {activeTab !== 'dashboard' && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {state.settings.mostraLiquiditaNetta ? 'Senza debiti' : 'Saldo'}:{' '}
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(displayLiquidity)}
                    </span>
                  </p>
                )}
              </div>
            </div>

            <div className="hidden md:block">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {activeItem?.label}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (driveSync.connected && driveSync.status !== 'conflict') {
                    void driveSync.pushNow();
                  } else if (driveSync.status === 'paused') {
                    void driveSync.connect();
                  } else {
                    onSelectTab('settings');
                  }
                }}
                title={
                  driveSync.status === 'synced'
                    ? 'Sincronizzato con Google Drive (clicca per aggiornare)'
                    : driveSync.status === 'syncing' || driveSync.status === 'connecting'
                    ? 'Sincronizzazione Google Drive in corso...'
                    : driveSync.status === 'conflict'
                    ? 'Conflitto di sincronizzazione: apri Impostazioni'
                    : driveSync.status === 'paused'
                    ? 'Ricollega Google Drive'
                    : 'Configura sincronizzazione Google Drive'
                }
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition ${
                  driveSync.status === 'synced'
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300'
                    : driveSync.status === 'syncing' || driveSync.status === 'connecting'
                    ? 'border-indigo-500/40 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
                    : driveSync.status === 'conflict' ||
                      driveSync.status === 'error' ||
                      driveSync.status === 'paused'
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {driveSync.status === 'syncing' || driveSync.status === 'connecting' ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : driveSync.connected ? (
                  <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <CloudOff className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">
                  {driveSync.status === 'synced'
                    ? 'Drive Sync'
                    : driveSync.status === 'syncing' || driveSync.status === 'connecting'
                    ? 'Sync...'
                    : driveSync.status === 'conflict'
                    ? 'Conflitto'
                    : driveSync.status === 'paused'
                    ? 'Ricollega'
                    : 'Cloud Off'}
                </span>
              </button>

              {installPrompt && (
                <button
                  type="button"
                  onClick={handleInstallPwa}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Installa App</span>
                </button>
              )}

              <button
                type="button"
                onClick={toggleTheme}
                aria-label={
                  resolvedScheme === 'dark' ? 'Passa al tema chiaro' : 'Passa al tema scuro'
                }
                title={resolvedScheme === 'dark' ? 'Tema chiaro' : 'Tema scuro'}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {resolvedScheme === 'dark' ? (
                  <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
                ) : (
                  <Moon className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {driveSync.status === 'paused' && (
            <div
              role="status"
              className="mx-auto mt-3 flex max-w-7xl items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-100"
            >
              <span>
                {driveSync.hasUnsyncedChanges
                  ? 'Ci sono modifiche salvate solo su questo dispositivo.'
                  : 'Google Drive è in pausa: le nuove modifiche resteranno su questo dispositivo.'}
              </span>
              <button
                type="button"
                onClick={() => void driveSync.connect()}
                className="shrink-0 rounded-lg bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-500"
              >
                Ricollega Drive
              </button>
            </div>
          )}

          {/* Keyword Rule Learning Banner */}
          {pendingKeywordSuggestion && (
            <div className="mx-auto mt-3 max-w-7xl rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-2.5 text-xs text-slate-800 dark:text-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Sparkles className="h-4 w-4 shrink-0 text-indigo-500" aria-hidden="true" />
                  <span>
                    Vuoi salvare la regola automatica per{' '}
                    <strong>{pendingKeywordSuggestion.categoria}</strong>?
                  </span>
                  <input
                    type="text"
                    aria-label="Parola chiave da salvare"
                    value={kwInput}
                    onChange={(e) => setKwInput(e.target.value)}
                    className="rounded-lg border border-indigo-400/40 bg-white px-2.5 py-1 text-xs font-medium text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      acceptKeywordSuggestion(kwInput, pendingKeywordSuggestion.categoria)
                    }
                    className="rounded-lg bg-indigo-600 px-3 py-1 font-semibold text-white hover:bg-indigo-500"
                  >
                    Salva regola
                  </button>
                  <button
                    type="button"
                    onClick={dismissKeywordSuggestion}
                    aria-label="Ignora suggerimento regola"
                    className="rounded-lg p-1 text-slate-500 hover:bg-slate-200 dark:text-slate-400 dark:hover:bg-slate-800"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </header>

        <main className="mx-auto max-w-7xl px-4 pb-28 pt-5 sm:px-6 md:pb-24">
          <div key={activeTab} className="view-enter">
            {children}
          </div>
        </main>
      </div>

      {/* Floating Quick Add + Button (always visible) */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpenQuickAdd();
        }}
        aria-label="Aggiungi movimento rapido"
        title="Inserimento rapido"
        className="fixed bottom-20 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg shadow-emerald-900/30 transition-colors hover:bg-emerald-500 md:bottom-6 md:right-6"
      >
        <Plus className="h-6 w-6" aria-hidden="true" />
      </button>

      {pendingUndo && (
        <div
          role="status"
          className="fixed bottom-20 left-4 right-20 z-40 flex items-center justify-between gap-3 rounded-xl bg-slate-900 px-4 py-3 text-sm text-white shadow-lg md:bottom-6 md:left-auto md:right-24 md:w-96 dark:bg-slate-100 dark:text-slate-900"
        >
          <span className="min-w-0 truncate">{pendingUndo.label}</span>
          <button
            type="button"
            onClick={undoDelete}
            className="shrink-0 font-semibold text-emerald-400 hover:underline dark:text-emerald-700"
          >
            Annulla
          </button>
        </div>
      )}

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navigazione mobile"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-2 pt-1.5 backdrop-blur-md md:hidden dark:border-slate-800 dark:bg-slate-900/95"
        style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom, 0px))' }}
      >
        <ul className="grid grid-cols-5 gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex w-full flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition ${
                    active
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <span
                    className={`flex h-7 w-14 items-center justify-center rounded-full transition-colors ${
                      active ? 'bg-emerald-500/15' : ''
                    }`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="truncate">{item.shortLabel}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
};
