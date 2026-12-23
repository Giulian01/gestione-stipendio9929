import React, { useMemo, useRef, useState } from 'react';
import { useFinance } from '../../context/FinanceContext';
import { useColorScheme, type ColorSchemePreference } from '../../hooks/useColorScheme';
import type { FinanceState } from '../../types/finance';
import { parseExcelWorkbook } from '../../utils/excelParser';
import { exportMovementsToCsv, matchCategory, toLocalIsoDate } from '../../utils/financeEngine';
import { formatMonthLabel } from '../../utils/formatters';
import { countMovements, mergeExcelImport, parseJsonBackup } from '../../utils/importState';
import { nextCategoryColor } from '../../utils/categoryStyle';
import { showExplanationsAgain } from '../../utils/firstUse';
import { readSafetyCopies } from '../../utils/safetyCopies';
import { CategoryLookDialog } from '../CategoryLookDialog';
import { ForcedDarkSteps, isSamsungInternet } from '../ForcedDarkHelp';
import { ReminderSettings } from '../ReminderSettings';
import { ReportPanel } from '../ReportPanel';
import { AccentPicker } from '../ui/AccentPicker';
import { AmountInput } from '../ui/AmountInput';
import { isFixedCategory } from '../../utils/renaming';
import { CategoryIcon } from '../ui/CategoryIcon';
import { Hint } from '../ui/Hint';
import { ModalDialog } from '../ui/ModalDialog';

function listMonths(keys: string[]): string {
  return keys.length > 0 ? [...keys].sort().map(formatMonthLabel).join(', ') : 'nessuno';
}

type SettingsSection = 'dati' | 'categorie' | 'avvisi' | 'aspetto' | 'avanzate';

const SECTIONS: Array<{
  id: SettingsSection;
  label: string;
}> = [
  { id: 'dati', label: 'Dati' },
  { id: 'categorie', label: 'Categorie' },
  { id: 'avvisi', label: 'Avvisi' },
  { id: 'aspetto', label: 'Aspetto' },
  { id: 'avanzate', label: 'Avanzate' },
];

export const SettingsView: React.FC = () => {
  const {
    state,
    updateSettings,
    addCategory,
    updateCategory,
    deleteCategory,
    addKeywordRule,
    deleteKeywordRule,
    replaceState,
    resetToInitialSeed,
    driveSync,
  } = useFinance();

  const [section, setSection] = useState<SettingsSection>('dati');
  const [explained, setExplained] = useState(false);
  const [copiedOrigin, setCopiedOrigin] = useState(false);
  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';

  const formatSyncTime = (iso: string | null) => {
    if (!iso) return 'Mai sincronizzato';
    try {
      return new Intl.DateTimeFormat('it-IT', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  const { preference, setPreference } = useColorScheme();

  // Keyword rule form & live tester
  const [newKw, setNewKw] = useState('');
  const [kwCatChoice, setNewKwCat] = useState('');
  // La categoria scelta può essere stata rinominata o eliminata nel frattempo
  const newKwCat = (state.categories.find((c) => c.nome === kwCatChoice) ?? state.categories[0])?.nome ?? 'Altro';
  const [kwFilter, setKwFilter] = useState('');
  const [testDesc, setTestDesc] = useState('');

  // New Category form
  const [newCatName, setNewCatName] = useState('');
  /** Categoria di cui si sta cambiando colore e icona. */
  const [lookId, setLookId] = useState<string | null>(null);
  const [newCatDesc, setNewCatDesc] = useState('');

  // Import/Export state
  const excelInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const [statusBanner, setStatusBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );
  const [excelPreview, setExcelPreview] = useState<{
    state: FinanceState;
    summary: {
      monthsCount: number;
      expensesCount: number;
      categoriesCount: number;
      rulesCount: number;
      recurringCount: number;
      debtsCount: number;
    };
  } | null>(null);
  const [jsonPreview, setJsonPreview] = useState<FinanceState | null>(null);
  // Riletto a ogni cambio dei dati, perché ogni sostituzione aggiunge una copia
  const safetyCopies = useMemo(() => readSafetyCopies(), [state]);
  const reportReplace = (done: boolean, okText: string) =>
    setStatusBanner(
      done
        ? { type: 'ok', text: `${okText} I dati precedenti sono nelle copie automatiche.` }
        : {
            type: 'err',
            text: 'Spazio insufficiente per la copia di sicurezza: i dati non sono stati modificati.',
          },
    );
  const [resetModalOpen, setResetModalOpen] = useState(false);

  const testMatch = useMemo(
    () => (testDesc.trim() ? matchCategory(testDesc, state.keywordRules) : null),
    [testDesc, state.keywordRules],
  );

  const filteredRules = useMemo(() => {
    const q = kwFilter.trim().toLowerCase();
    if (!q) return state.keywordRules;
    return state.keywordRules.filter(
      (r) => r.keyword.toLowerCase().includes(q) || r.categoria.toLowerCase().includes(q),
    );
  }, [state.keywordRules, kwFilter]);

  const handleExcelSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const parsed = parseExcelWorkbook(buf);
      setExcelPreview(parsed);
    } catch (err) {
      setStatusBanner({
        type: 'err',
        text: `Errore durante la lettura del file Excel: ${
          err instanceof Error ? err.message : 'formato non valido'
        }`,
      });
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gestione-stipendio-backup-${toLocalIsoDate(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setJsonPreview(parseJsonBackup(await file.text()));
    } catch (err) {
      setStatusBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Errore nel file JSON.',
      });
    }
  };

  const handleExportCsv = () => {
    const csv = exportMovementsToCsv(state);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `movimenti-stipendio-${toLocalIsoDate(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <section className="sec">
        <h1 className="ttl">Opzioni</h1>
        <div
          role="group"
          aria-label="Sezioni delle impostazioni"
          className="mt-2 flex flex-wrap gap-2"
        >
          {SECTIONS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              aria-pressed={section === id}
              className="opt"
            >
              {label}
            </button>
          ))}
        </div>

        {statusBanner && (
          <p
            role="status"
            className={`mt-3 ${statusBanner.type === 'ok' ? '' : 'text-rose-600 dark:text-rose-400'}`}
          >
            {statusBanner.text}
          </p>
        )}
      </section>

      {section === 'dati' && (
        <>
          <section className="sec space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="ttl">Google Drive</h2>
                </div>
                <Hint id="drive" className="mt-1">
                  Tiene gli stessi dati su telefono e computer, in un file privato del tuo Drive.
                </Hint>
              </div>

              <span
                className={
                  ['conflict', 'error', 'paused'].includes(driveSync.status)
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-slate-500 dark:text-slate-400'
                }
              >
                {driveSync.status === 'synced'
                  ? 'Sincronizzato'
                  : driveSync.status === 'syncing'
                    ? 'Sincronizzazione...'
                    : driveSync.status === 'connecting'
                      ? 'Connessione...'
                      : driveSync.status === 'conflict'
                        ? 'Conflitto rilevato'
                        : driveSync.status === 'error'
                          ? 'Errore'
                          : driveSync.status === 'paused'
                            ? 'Da ricollegare'
                            : 'Non connesso'}
              </span>
            </div>

            {!driveSync.clientId.trim() && (
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Google Drive non è ancora configurato.{' '}
                <button
                  type="button"
                  onClick={() => setSection('avanzate')}
                  className="font-medium hover:underline"
                >
                  Apri la configurazione
                </button>
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {!driveSync.connected ? (
                <button
                  type="button"
                  disabled={!driveSync.clientId.trim() || driveSync.status === 'connecting'}
                  onClick={() => void driveSync.connect()}
                  className="btn"
                >
                  {driveSync.status === 'paused'
                    ? 'Ricollega Google Drive'
                    : 'Connetti Google Drive'}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={driveSync.status === 'syncing'}
                    onClick={() => void driveSync.pushNow()}
                    className="btn"
                  >
                    Salva su Drive ora
                  </button>
                  <button
                    type="button"
                    disabled={driveSync.status === 'syncing'}
                    onClick={() => void driveSync.pullNow()}
                    className="btn-2"
                  >
                    Scarica da Drive
                  </button>
                  <button
                    type="button"
                    onClick={driveSync.disconnect}
                    className="btn-2 text-rose-600 dark:text-rose-400"
                  >
                    Disconnetti
                  </button>
                </>
              )}

              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={driveSync.autoSync}
                  onChange={(e) => driveSync.setAutoSync(e.target.checked)}
                  className="rounded"
                />
                Sincronizza a ogni modifica
              </label>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ultima sincronizzazione: <strong>{formatSyncTime(driveSync.lastSyncedAt)}</strong>
            </p>

            {driveSync.errorMessage && (
              <p role="alert" className="text-rose-600 dark:text-rose-400">
                {driveSync.errorMessage}
              </p>
            )}

            {driveSync.conflict && (
              <div className="space-y-2 text-sm">
                <p className="text-amber-700 dark:text-amber-300">
                  Trovati dati diversi su Google Drive (
                  {formatSyncTime(driveSync.conflict.remoteUpdatedAt)}) e su questo dispositivo (
                  {formatSyncTime(driveSync.conflict.localUpdatedAt)}). Le modifiche compatibili
                  vengono unite: per quelle in contrasto, quale versione vuoi mantenere?
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void driveSync.resolveConflict('use_remote')}
                    className="btn"
                  >
                    Usa copia da Google Drive
                  </button>
                  <button
                    type="button"
                    onClick={() => void driveSync.resolveConflict('use_local')}
                    className="btn-2"
                  >
                    Mantieni dati locali e carica su Drive
                  </button>
                </div>
              </div>
            )}
          </section>

          <section className="sec space-y-4">
            <h2 className="ttl">Importa ed esporta</h2>
            <div className="flex flex-col items-start gap-1">
              <input
                ref={excelInputRef}
                type="file"
                accept=".xlsx,.xls"
                onChange={handleExcelSelect}
                className="hidden"
              />
              <input
                ref={jsonInputRef}
                type="file"
                accept=".json"
                onChange={handleImportJson}
                className="hidden"
              />

              <button type="button" onClick={() => excelInputRef.current?.click()} className="btn">
                Importa Excel (.xlsx)
              </button>

              <button type="button" onClick={handleExportCsv} className="btn-2">
                Esporta per Excel (CSV)
              </button>

              <button type="button" onClick={handleExportJson} className="btn-2">
                Salva una copia
              </button>

              <button type="button" onClick={() => jsonInputRef.current?.click()} className="btn-2">
                Ripristina una copia
              </button>
            </div>

            <ReportPanel />

            <div className="pt-4">
              <h3 className="text-lg font-medium">Copie automatiche</h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Salvate su questo dispositivo prima di ogni importazione o ripristino (ultime 5).
              </p>
              {safetyCopies.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  Ancora nessuna copia.
                </p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {safetyCopies.map((copy) => (
                    <li
                      key={copy.createdAt}
                      className="flex items-center justify-between gap-3 text-sm"
                    >
                      <span>
                        <strong>{formatSyncTime(copy.createdAt)}</strong>, {copy.reason}
                        <span className="block text-xs text-slate-500 dark:text-slate-400">
                          {countMovements(copy.state)} movimenti
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setJsonPreview(copy.state)}
                        className="shrink-0 font-medium hover:underline"
                      >
                        Ripristina
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </>
      )}

      {section === 'categorie' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 lg:gap-x-4">
          {/* Categories */}
          <div className="sec space-y-3 lg:col-span-5">
            <h2 className="ttl">Categorie ({state.categories.length})</h2>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newCatName.trim()) return;
                addCategory({
                  nome: newCatName.trim(),
                  descrizione: newCatDesc.trim(),
                  colore: nextCategoryColor(state.categories),
                  icona: 'Tag',
                });
                setNewCatName('');
                setNewCatDesc('');
              }}
              className="flex flex-wrap items-center gap-2"
            >
              <input
                type="text"
                placeholder="Nuova categoria"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                className="field min-w-0 flex-1"
              />
              <button type="submit" className="btn">
                Aggiungi
              </button>
            </form>

            <Hint id="aspetto-categorie">Tocca una categoria per cambiarle nome, colore e icona.</Hint>
            <div className="rows">
              {state.categories.map((cat) => (
                <div key={cat.id} className="flex items-center gap-3 py-2">
                  <button
                    type="button"
                    onClick={() => setLookId(cat.id)}
                    aria-label={`Cambia nome, colore e icona di ${cat.nome}`}
                    className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <CategoryIcon name={cat.nome} />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{cat.nome}</span>
                      {cat.descrizione && (
                        <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                          {cat.descrizione}
                        </span>
                      )}
                    </span>
                  </button>
                  {!isFixedCategory(cat.nome) && (
                    <button
                      type="button"
                      onClick={() => deleteCategory(cat.id)}
                      aria-label={`Elimina categoria ${cat.nome}`}
                      className="link hint min-h-11"
                    >
                      Elimina
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Keyword Rules */}
          <div className="sec space-y-3 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="ttl">Categorie automatiche ({state.keywordRules.length})</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  La prima parola chiave trovata nel testo assegna automaticamente la categoria.
                </p>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newKw.trim()) return;
                addKeywordRule(newKw, newKwCat);
                setNewKw('');
              }}
              className="flex flex-wrap items-center gap-2"
            >
              <input
                type="text"
                placeholder="Parola chiave (es. esselunga)"
                value={newKw}
                onChange={(e) => setNewKw(e.target.value)}
                className="field min-w-0 flex-1"
              />
              <select
                aria-label="Categoria per nuova regola"
                value={newKwCat}
                onChange={(e) => setNewKwCat(e.target.value)}
                className="field"
              >
                {state.categories.map((c) => (
                  <option key={c.id} value={c.nome}>
                    {c.nome}
                  </option>
                ))}
              </select>
              <button type="submit" className="btn">
                Aggiungi regola
              </button>
            </form>

            {/* Live Test Box */}
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="text"
                placeholder="Testa descrizione (es. Biglietto treno padova)..."
                value={testDesc}
                onChange={(e) => setTestDesc(e.target.value)}
                className="field min-w-0 flex-1"
              />
              {testMatch && <strong className="font-medium">{testMatch}</strong>}
            </div>

            <input
              type="search"
              placeholder="Filtra parole chiave esistenti..."
              value={kwFilter}
              onChange={(e) => setKwFilter(e.target.value)}
              className="field w-full"
            />

            <div className="flex max-h-72 flex-wrap gap-x-6 overflow-y-auto">
              {filteredRules.map((rule) => (
                <span key={rule.id} className="inline-flex items-center gap-1.5 text-sm">
                  <span className="font-medium">{rule.keyword}</span>
                  <span className="text-slate-600 dark:text-slate-300">{rule.categoria}</span>
                  <button
                    type="button"
                    onClick={() => deleteKeywordRule(rule.id)}
                    aria-label={`Rimuovi regola ${rule.keyword}`}
                    className="min-h-11 px-2 text-slate-500 dark:text-slate-400"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          </div>
        </section>
      )}

      {section === 'avvisi' && <ReminderSettings />}

      {section === 'aspetto' && (
        <section className="sec space-y-5">
          <div>
            <p className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">Tema</p>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  {
                    id: 'system',
                    label: 'Automatico',
                  },
                  { id: 'light', label: 'Chiaro' },
                  { id: 'dark', label: 'Scuro' },
                ] as Array<{
                  id: ColorSchemePreference;
                  label: string;
                }>
              ).map((opt) => {
                const active = preference === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPreference(opt.id)}
                    aria-pressed={active}
                    className="opt"
                  >
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <AccentPicker />

          {isSamsungInternet() && (
            <p className="hint">
              <ForcedDarkSteps />
            </p>
          )}

          <button
            type="button"
            onClick={() => {
              showExplanationsAgain();
              setExplained(true);
            }}
            className="btn-2"
          >
            {explained ? 'Le rivedrai aprendo le schermate' : 'Mostra di nuovo le spiegazioni'}
          </button>
        </section>
      )}

      {section === 'avanzate' && (
        <>
          <div className="sec space-y-4">
            <h2 className="ttl">Calcoli</h2>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="set-year" className="hint block">
                  Anno di lavoro
                </label>
                <input
                  id="set-year"
                  type="number"
                  value={state.settings.annoLavoro}
                  onChange={(e) =>
                    updateSettings({ annoLavoro: Math.round(Number(e.target.value)) || 2026 })
                  }
                  className="field w-full"
                />
              </div>

              <div>
                <label htmlFor="set-rate" className="hint block">
                  Tasso annuo teorico (%)
                </label>
                <input
                  id="set-rate"
                  type="number"
                  step="0.05"
                  value={state.settings.tassoAnnuoPercent}
                  onChange={(e) =>
                    updateSettings({ tassoAnnuoPercent: Number(e.target.value) || 0 })
                  }
                  className="field w-full tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="set-thresh" className="hint block">
                  Soglia spese rilevanti (€)
                </label>
                <AmountInput
                  id="set-thresh"
                  value={state.settings.sogliaSpeseRilevanti}
                  onChange={(sogliaSpeseRilevanti) => updateSettings({ sogliaSpeseRilevanti })}
                  className="field w-full tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="set-init" className="hint block">
                  Saldo iniziale primo mese (€)
                </label>
                <AmountInput
                  id="set-init"
                  value={state.settings.saldoInizialePrimoMese}
                  onChange={(saldoInizialePrimoMese) => updateSettings({ saldoInizialePrimoMese })}
                  className="field w-full tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-1 pt-2">
              <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={state.settings.autoGeneraRicorrenti}
                  onChange={(e) => updateSettings({ autoGeneraRicorrenti: e.target.checked })}
                  className="rounded"
                />
                Aggiungi da sole le spese fisse quando inizi a usare il mese corrente o uno futuro
              </label>
              <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={state.settings.mostraLiquiditaNetta}
                  onChange={(e) => updateSettings({ mostraLiquiditaNetta: e.target.checked })}
                  className="rounded"
                />
                Togli dal saldo i debiti non saldati
              </label>
            </div>
          </div>

          <section className="sec space-y-4">
            <div>
              <h2 className="ttl">Configurazione di Google Drive</h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Serve solo la prima volta. Se Drive funziona già, non toccare questi campi.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="md:col-span-8">
                <label htmlFor="gdrive-client-id" className="hint block">
                  Google OAuth Client ID (Applicazione Web)
                </label>
                <input
                  id="gdrive-client-id"
                  type="text"
                  placeholder="es. 1234567890-abcdefg.apps.googleusercontent.com"
                  value={driveSync.clientId}
                  onChange={(e) => driveSync.setClientId(e.target.value)}
                  className="field w-full font-mono"
                />
              </div>

              <div className="flex flex-col justify-end md:col-span-4">
                <p className="mb-1 text-xs text-slate-500 dark:text-slate-400">
                  Origine da autorizzare in Google Cloud:
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (currentOrigin) {
                      void navigator.clipboard?.writeText(currentOrigin);
                      setCopiedOrigin(true);
                      setTimeout(() => setCopiedOrigin(false), 2500);
                    }
                  }}
                  className="link inline-flex min-h-11 items-center justify-between gap-2 text-sm"
                >
                  <span className="truncate">{currentOrigin || 'https://...'}</span>
                  <span className="shrink-0">{copiedOrigin ? 'Copiato' : 'Copia'}</span>
                </button>
              </div>
            </div>

            <details className="text-sm">
              <summary className="cursor-pointer font-medium text-slate-700 dark:text-slate-200">
                Guida rapida: come ottenere il Google Client ID gratuito (3 minuti)
              </summary>
              <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-slate-600 dark:text-slate-300">
                <li>
                  Apri <strong>console.cloud.google.com</strong> e crea un nuovo progetto (es.{' '}
                  <em>Gestione Stipendio</em>).
                </li>
                <li>
                  Vai su <strong>API e servizi → Libreria</strong>, cerca{' '}
                  <strong>Google Drive API</strong> e clicca <strong>Abilita</strong>.
                </li>
                <li>
                  Vai su <strong>Google Auth Platform → Pubblico / Schermata consenso OAuth</strong>
                  , scegli <em>Esterno</em> (in modalità Test) e aggiungi la tua email Gmail tra gli{' '}
                  <strong>Utenti di test</strong>.
                </li>
                <li>
                  Vai su <strong>Client → Crea client</strong> → Tipo:{' '}
                  <strong>Applicazione web</strong> → in <em>Origini JavaScript autorizzate</em>{' '}
                  incolla{' '}
                  <code>{currentOrigin || 'https://gestione-stipendio9929.vercel.app'}</code> →
                  copia il <strong>Client ID</strong> e incollalo qui sopra (oppure in Vercel come
                  variabile <code>VITE_GOOGLE_CLIENT_ID</code>).
                </li>
              </ol>
            </details>
          </section>

          <section className="sec">
            <h2 className="ttl">Dati di partenza</h2>
            <div className="mt-2">
              <button
                type="button"
                onClick={() => setResetModalOpen(true)}
                className="btn-2 text-rose-600 dark:text-rose-400"
              >
                Ripristina dati originali Excel 2026
              </button>
            </div>
          </section>
        </>
      )}

      <CategoryLookDialog
        category={state.categories.find((c) => c.id === lookId) ?? null}
        categories={state.categories}
        onChange={(patch) => lookId && updateCategory(lookId, patch)}
        onClose={() => setLookId(null)}
      />

      {/* Excel Preview Modal */}
      <ModalDialog
        open={Boolean(excelPreview)}
        onClose={() => setExcelPreview(null)}
        title="Anteprima importazione Excel"
        subtitle="Vengono sostituiti solo i mesi presenti nel file"
      >
        {excelPreview && (
          <div className="space-y-4">
            <ul className="grid grid-cols-2 gap-2 text-xs">
              <li>
                Mesi trovati: <strong>{excelPreview.summary.monthsCount}</strong>
              </li>
              <li>
                Movimenti: <strong>{excelPreview.summary.expensesCount}</strong>
              </li>
              <li>
                Categorie: <strong>{excelPreview.summary.categoriesCount}</strong>
              </li>
              <li>
                Parole chiave: <strong>{excelPreview.summary.rulesCount}</strong>
              </li>
              <li>
                Spese fisse: <strong>{excelPreview.summary.recurringCount}</strong>
              </li>
              <li>
                Debiti: <strong>{excelPreview.summary.debtsCount}</strong>
              </li>
            </ul>
            <div className="space-y-1.5 text-sm">
              <p>
                <strong>Mesi sostituiti:</strong>{' '}
                {listMonths(Object.keys(excelPreview.state.months))}. I{' '}
                {countMovements(state, Object.keys(excelPreview.state.months))} movimenti attuali di
                questi mesi, comprese le modifiche fatte nell&apos;app, verranno rimpiazzati da
                quelli del file.
              </p>
              <p>
                <strong>Mesi conservati:</strong>{' '}
                {listMonths(Object.keys(state.months).filter((k) => !excelPreview.state.months[k]))}
                .
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 text-xs font-medium hover:underline"
            >
              Scarica prima una copia dei dati attuali
            </button>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setExcelPreview(null)} className="btn-2">
                Annulla
              </button>
              <button
                type="button"
                onClick={() => {
                  const done = replaceState(
                    mergeExcelImport(state, excelPreview.state),
                    'Prima di importare un Excel',
                  );
                  setExcelPreview(null);
                  reportReplace(done, 'Excel importato: aggiornati solo i mesi presenti nel file.');
                }}
                className="btn"
              >
                Conferma importazione
              </button>
            </div>
          </div>
        )}
      </ModalDialog>

      {/* JSON Backup Confirmation Modal */}
      <ModalDialog
        open={Boolean(jsonPreview)}
        onClose={() => setJsonPreview(null)}
        title="Ripristinare questo backup?"
        subtitle="Tutti i dati attuali verranno sostituiti. Prima ne viene salvata una copia automatica."
      >
        {jsonPreview && (
          <div className="space-y-4">
            <ul className="space-y-2 text-xs">
              {[
                { label: 'Dati attuali', data: state },
                { label: 'Backup', data: jsonPreview },
              ].map(({ label, data }) => (
                <li key={label}>
                  <strong>{label}:</strong> {countMovements(data)} movimenti ·{' '}
                  {listMonths(Object.keys(data.months))}
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 text-xs font-medium hover:underline"
            >
              Scarica prima una copia dei dati attuali
            </button>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                autoFocus
                onClick={() => setJsonPreview(null)}
                className="btn-2"
              >
                Annulla
              </button>
              <button
                type="button"
                onClick={() => {
                  const done = replaceState(jsonPreview, 'Prima di ripristinare un backup');
                  setJsonPreview(null);
                  reportReplace(done, 'Backup ripristinato.');
                }}
                className="btn btn-danger"
              >
                Sostituisci i dati
              </button>
            </div>
          </div>
        )}
      </ModalDialog>

      {/* Reset Confirmation Modal */}
      <ModalDialog
        open={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        title="Ripristinare i dati originali 2026?"
        subtitle="Tutti i dati attuali verranno sostituiti da quelli iniziali dell'Excel 2026. Prima ne viene salvata una copia automatica."
      >
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            autoFocus
            onClick={() => setResetModalOpen(false)}
            className="btn-2"
          >
            Annulla
          </button>
          <button
            type="button"
            onClick={() => {
              const done = resetToInitialSeed();
              setResetModalOpen(false);
              reportReplace(done, 'Dati iniziali 2026 ripristinati.');
            }}
            className="btn btn-danger"
          >
            Ripristina dati
          </button>
        </div>
      </ModalDialog>
    </div>
  );
};
