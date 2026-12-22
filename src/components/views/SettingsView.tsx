import React, { useMemo, useRef, useState } from 'react';
import {
  Bell,
  Check,
  Cloud,
  CloudDownload,
  CloudOff,
  CloudUpload,
  Copy,
  Database,
  Download,
  FileSpreadsheet,
  Monitor,
  Moon,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Tags,
  Trash2,
  Upload,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { useColorScheme, type ColorSchemePreference } from '../../hooks/useColorScheme';
import type { FinanceState } from '../../types/finance';
import { parseExcelWorkbook } from '../../utils/excelParser';
import { exportMovementsToCsv, matchCategory, toLocalIsoDate } from '../../utils/financeEngine';
import { formatMonthLabel } from '../../utils/formatters';
import { countMovements, mergeExcelImport, parseJsonBackup } from '../../utils/importState';
import { readSafetyCopies } from '../../utils/safetyCopies';
import { ReminderSettings } from '../ReminderSettings';
import { ReportPanel } from '../ReportPanel';
import { AccentPicker } from '../ui/AccentPicker';
import { AmountInput } from '../ui/AmountInput';
import { CategoryBadge } from '../ui/CategoryBadge';
import { ModalDialog } from '../ui/ModalDialog';

function listMonths(keys: string[]): string {
  return keys.length > 0 ? [...keys].sort().map(formatMonthLabel).join(', ') : 'nessuno';
}

type SettingsSection = 'dati' | 'categorie' | 'avvisi' | 'aspetto' | 'avanzate';

const SECTIONS: Array<{
  id: SettingsSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dati', label: 'Dati', icon: Database },
  { id: 'categorie', label: 'Categorie', icon: Tags },
  { id: 'avvisi', label: 'Avvisi', icon: Bell },
  { id: 'aspetto', label: 'Aspetto', icon: Palette },
  { id: 'avanzate', label: 'Avanzate', icon: SlidersHorizontal },
];

export const SettingsView: React.FC = () => {
  const {
    state,
    updateSettings,
    addCategory,
    deleteCategory,
    addKeywordRule,
    deleteKeywordRule,
    replaceState,
    resetToInitialSeed,
    driveSync,
  } = useFinance();

  const [section, setSection] = useState<SettingsSection>('dati');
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
  const [newKwCat, setNewKwCat] = useState(state.categories[0]?.nome ?? 'Altro');
  const [kwFilter, setKwFilter] = useState('');
  const [testDesc, setTestDesc] = useState('');

  // New Category form
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [newCatColor, setNewCatColor] = useState('#6366f1');

  // Import/Export state
  const excelInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const [statusBanner, setStatusBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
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
          }
    );
  const [resetModalOpen, setResetModalOpen] = useState(false);

  const testMatch = useMemo(
    () => (testDesc.trim() ? matchCategory(testDesc, state.keywordRules) : null),
    [testDesc, state.keywordRules]
  );

  const filteredRules = useMemo(() => {
    const q = kwFilter.trim().toLowerCase();
    if (!q) return state.keywordRules;
    return state.keywordRules.filter(
      (r) => r.keyword.toLowerCase().includes(q) || r.categoria.toLowerCase().includes(q)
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
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <h1 className="text-xl font-bold tracking-tight">Impostazioni</h1>
        <div
          role="group"
          aria-label="Sezioni delle impostazioni"
          className="mt-3 grid grid-cols-5 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80"
        >
          {SECTIONS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              aria-pressed={section === id}
              className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-0.5 py-2 text-[11px] font-semibold transition sm:flex-row sm:gap-2 sm:text-sm ${
                section === id
                  ? 'bg-white text-brand-700 shadow-sm dark:bg-slate-950 dark:text-brand-300'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        {statusBanner && (
          <p
            role="status"
            className={`mt-3 rounded-xl px-3.5 py-2.5 text-xs font-medium ${
              statusBanner.type === 'ok'
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
            }`}
          >
            {statusBanner.text}
          </p>
        )}
      </section>

      {section === 'dati' && (
        <>
          <section className="space-y-4 rounded-2xl border border-indigo-500/30 bg-white p-4 shadow-xs sm:p-5 dark:bg-slate-900">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  {driveSync.connected ? (
                    <Cloud className="h-5 w-5 text-emerald-500" aria-hidden="true" />
                  ) : (
                    <CloudOff className="h-5 w-5 text-slate-400" aria-hidden="true" />
                  )}
                  <h2 className="text-base font-semibold">Google Drive</h2>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Tiene gli stessi dati su telefono e computer, in un file privato del tuo Drive.
                </p>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                  driveSync.status === 'synced'
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : driveSync.status === 'syncing' || driveSync.status === 'connecting'
                    ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                    : driveSync.status === 'conflict' ||
                      driveSync.status === 'error' ||
                      driveSync.status === 'paused'
                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {(driveSync.status === 'syncing' || driveSync.status === 'connecting') && (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                )}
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
                  className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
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
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  <Cloud className="h-4 w-4" aria-hidden="true" />
                  {driveSync.status === 'paused' ? 'Ricollega Google Drive' : 'Connetti Google Drive'}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={driveSync.status === 'syncing'}
                    onClick={() => void driveSync.pushNow()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-500 disabled:opacity-50"
                  >
                    <CloudUpload className="h-4 w-4" aria-hidden="true" />
                    Salva su Drive ora
                  </button>
                  <button
                    type="button"
                    disabled={driveSync.status === 'syncing'}
                    onClick={() => void driveSync.pullNow()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    <CloudDownload className="h-4 w-4" aria-hidden="true" />
                    Scarica da Drive
                  </button>
                  <button
                    type="button"
                    onClick={driveSync.disconnect}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                  >
                    Disconnetti
                  </button>
                </>
              )}

              <label className="ml-auto inline-flex cursor-pointer items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={driveSync.autoSync}
                  onChange={(e) => driveSync.setAutoSync(e.target.checked)}
                  className="rounded"
                />
                Sincronizza a ogni modifica
              </label>
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Ultima sincronizzazione: <strong>{formatSyncTime(driveSync.lastSyncedAt)}</strong>
            </p>

            {driveSync.errorMessage && (
              <p role="alert" className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-300">
                {driveSync.errorMessage}
              </p>
            )}

            {driveSync.conflict && (
              <div className="space-y-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
                <p className="font-semibold text-amber-800 dark:text-amber-200">
                  Trovati dati diversi su Google Drive ({formatSyncTime(driveSync.conflict.remoteUpdatedAt)}) e su questo dispositivo ({formatSyncTime(driveSync.conflict.localUpdatedAt)}). Le modifiche compatibili vengono unite: per quelle in contrasto, quale versione vuoi mantenere?
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void driveSync.resolveConflict('use_remote')}
                    className="rounded-lg bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-500"
                  >
                    Usa copia da Google Drive
                  </button>
                  <button
                    type="button"
                    onClick={() => void driveSync.resolveConflict('use_local')}
                    className="rounded-lg border border-amber-600/40 bg-white px-3 py-1.5 font-semibold text-amber-800 hover:bg-amber-50 dark:bg-slate-900 dark:text-amber-200"
                  >
                    Mantieni dati locali e carica su Drive
                  </button>
                </div>
              </div>
            )}
          </section>

          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-semibold">Importa ed esporta</h2>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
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

              <button
                type="button"
                onClick={() => excelInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-brand-500"
              >
                <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                Importa Excel (.xlsx)
              </button>

              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Esporta per Excel (CSV)
              </button>

              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Salva una copia
              </button>

              <button
                type="button"
                onClick={() => jsonInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                Ripristina una copia
              </button>
            </div>

            <ReportPanel />

            <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
              <h3 className="text-xs font-semibold">Copie automatiche</h3>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Salvate su questo dispositivo prima di ogni importazione o ripristino (ultime 5).
              </p>
              {safetyCopies.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Ancora nessuna copia.</p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {safetyCopies.map((copy) => (
                    <li
                      key={copy.createdAt}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 px-3 py-2 text-xs dark:border-slate-800"
                    >
                      <span>
                        <strong>{formatSyncTime(copy.createdAt)}</strong> · {copy.reason}
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                          {countMovements(copy.state)} movimenti
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setJsonPreview(copy.state)}
                        className="shrink-0 font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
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
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Categories */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-semibold">Categorie ({state.categories.length})</h2>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newCatName.trim()) return;
                addCategory({
                  nome: newCatName.trim(),
                  descrizione: newCatDesc.trim(),
                  colore: newCatColor,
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
                className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <input
                type="color"
                aria-label="Colore categoria"
                value={newCatColor}
                onChange={(e) => setNewCatColor(e.target.value)}
                className="h-8 w-10 cursor-pointer rounded-lg border border-slate-200 bg-transparent p-0.5 dark:border-slate-700"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-xl bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-500"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Aggiungi
              </button>
            </form>

            <div className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
              {state.categories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 px-3 py-2 dark:border-slate-800"
                >
                  <div className="min-w-0">
                    <CategoryBadge categoryName={cat.nome} categories={state.categories} />
                    {cat.descrizione && (
                      <p className="mt-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {cat.descrizione}
                      </p>
                    )}
                  </div>
                  {cat.nome !== 'Altro' && cat.nome !== 'Investimenti' && (
                    <button
                      type="button"
                      onClick={() => deleteCategory(cat.id)}
                      aria-label={`Elimina categoria ${cat.nome}`}
                      className="rounded-lg p-1 text-slate-400 hover:bg-rose-500/15 hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Keyword Rules */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold">
                  Categorie automatiche ({state.keywordRules.length})
                </h2>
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
                className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
              <select
                aria-label="Categoria per nuova regola"
                value={newKwCat}
                onChange={(e) => setNewKwCat(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                {state.categories.map((c) => (
                  <option key={c.id} value={c.nome}>
                    {c.nome}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Aggiungi regola
              </button>
            </form>

            {/* Live Test Box */}
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-2.5 text-xs dark:bg-slate-800/50">
              <Sparkles className="h-4 w-4 text-emerald-500" aria-hidden="true" />
              <input
                type="text"
                placeholder="Testa descrizione (es. Biglietto treno padova)..."
                value={testDesc}
                onChange={(e) => setTestDesc(e.target.value)}
                className="min-w-0 flex-1 bg-transparent outline-none"
              />
              {testMatch && (
                <CategoryBadge categoryName={testMatch} categories={state.categories} />
              )}
            </div>

            <input
              type="search"
              placeholder="Filtra parole chiave esistenti..."
              value={kwFilter}
              onChange={(e) => setKwFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />

            <div className="flex max-h-56 flex-wrap gap-1.5 overflow-y-auto pr-1">
              {filteredRules.map((rule) => (
                <span
                  key={rule.id}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  <span className="font-semibold">{rule.keyword}</span>
                  <span className="text-slate-400">→</span>
                  <span className="text-slate-600 dark:text-slate-300">{rule.categoria}</span>
                  <button
                    type="button"
                    onClick={() => deleteKeywordRule(rule.id)}
                    aria-label={`Rimuovi regola ${rule.keyword}`}
                    className="ml-0.5 text-slate-400 hover:text-rose-500"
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
        <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              Tema
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  {
                    id: 'system',
                    label: 'Automatico',
                    icon: Monitor,
                  },
                  { id: 'light', label: 'Chiaro', icon: Sun },
                  { id: 'dark', label: 'Scuro', icon: Moon },
                ] as Array<{
                  id: ColorSchemePreference;
                  label: string;
                  icon: React.ComponentType<{ className?: string }>;
                }>
              ).map((opt) => {
                const Icon = opt.icon;
                const active = preference === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPreference(opt.id)}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-semibold transition ${
                      active
                        ? 'border-brand-500 bg-brand-500/15 text-brand-700 dark:text-brand-300'
                        : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <AccentPicker />
        </section>
      )}

      {section === 'avanzate' && (
        <>
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-semibold">Calcoli</h2>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="set-year" className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                  Anno di lavoro
                </label>
                <input
                  id="set-year"
                  type="number"
                  value={state.settings.annoLavoro}
                  onChange={(e) =>
                    updateSettings({ annoLavoro: Math.round(Number(e.target.value)) || 2026 })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div>
                <label htmlFor="set-rate" className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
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
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold tabular-nums dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div>
                <label htmlFor="set-thresh" className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                  Soglia spese rilevanti (€)
                </label>
                <AmountInput
                  id="set-thresh"
                  value={state.settings.sogliaSpeseRilevanti}
                  onChange={(sogliaSpeseRilevanti) => updateSettings({ sogliaSpeseRilevanti })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold tabular-nums dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div>
                <label htmlFor="set-init" className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                  Saldo iniziale primo mese (€)
                </label>
                <AmountInput
                  id="set-init"
                  value={state.settings.saldoInizialePrimoMese}
                  onChange={(saldoInizialePrimoMese) => updateSettings({ saldoInizialePrimoMese })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold tabular-nums dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
            </div>

            <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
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

          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
            <div>
              <h2 className="text-base font-semibold">Configurazione di Google Drive</h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Serve solo la prima volta. Se Drive funziona già, non toccare questi campi.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="md:col-span-8">
                <label
                  htmlFor="gdrive-client-id"
                  className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400"
                >
                  Google OAuth Client ID (Applicazione Web)
                </label>
                <input
                  id="gdrive-client-id"
                  type="text"
                  placeholder="es. 1234567890-abcdefg.apps.googleusercontent.com"
                  value={driveSync.clientId}
                  onChange={(e) => driveSync.setClientId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-950"
                />
              </div>

              <div className="flex flex-col justify-end md:col-span-4">
                <p className="mb-1 text-[11px] text-slate-500 dark:text-slate-400">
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
                  className="inline-flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:hover:bg-slate-800"
                >
                  <span className="truncate">{currentOrigin || 'https://...'}</span>
                  {copiedOrigin ? (
                    <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <details className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/40">
              <summary className="cursor-pointer font-semibold text-slate-700 dark:text-slate-200">
                Guida rapida: come ottenere il Google Client ID gratuito (3 minuti)
              </summary>
              <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-slate-600 dark:text-slate-300">
                <li>
                  Apri <strong>console.cloud.google.com</strong> e crea un nuovo progetto (es. <em>Gestione Stipendio</em>).
                </li>
                <li>
                  Vai su <strong>API e servizi → Libreria</strong>, cerca <strong>Google Drive API</strong> e clicca <strong>Abilita</strong>.
                </li>
                <li>
                  Vai su <strong>Google Auth Platform → Pubblico / Schermata consenso OAuth</strong>, scegli <em>Esterno</em> (in modalità Test) e aggiungi la tua email Gmail tra gli <strong>Utenti di test</strong>.
                </li>
                <li>
                  Vai su <strong>Client → Crea client</strong> → Tipo: <strong>Applicazione web</strong> → in <em>Origini JavaScript autorizzate</em> incolla <code>{currentOrigin || 'https://gestione-stipendio9929.vercel.app'}</code> → copia il <strong>Client ID</strong> e incollalo qui sopra (oppure in Vercel come variabile <code>VITE_GOOGLE_CLIENT_ID</code>).
                </li>
              </ol>
            </details>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-semibold">Dati di partenza</h2>
            <div className="mt-2">
              <button
                type="button"
                onClick={() => setResetModalOpen(true)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:underline dark:text-rose-400"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Ripristina dati originali Excel 2026
              </button>
            </div>
          </section>
        </>
      )}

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
              <li className="rounded-xl bg-slate-100 p-2.5 dark:bg-slate-800">
                Mesi trovati: <strong>{excelPreview.summary.monthsCount}</strong>
              </li>
              <li className="rounded-xl bg-slate-100 p-2.5 dark:bg-slate-800">
                Movimenti: <strong>{excelPreview.summary.expensesCount}</strong>
              </li>
              <li className="rounded-xl bg-slate-100 p-2.5 dark:bg-slate-800">
                Categorie: <strong>{excelPreview.summary.categoriesCount}</strong>
              </li>
              <li className="rounded-xl bg-slate-100 p-2.5 dark:bg-slate-800">
                Parole chiave: <strong>{excelPreview.summary.rulesCount}</strong>
              </li>
              <li className="rounded-xl bg-slate-100 p-2.5 dark:bg-slate-800">
                Spese fisse: <strong>{excelPreview.summary.recurringCount}</strong>
              </li>
              <li className="rounded-xl bg-slate-100 p-2.5 dark:bg-slate-800">
                Debiti: <strong>{excelPreview.summary.debtsCount}</strong>
              </li>
            </ul>
            <div className="space-y-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
              <p>
                <strong>Mesi sostituiti:</strong> {listMonths(Object.keys(excelPreview.state.months))}.
                I {countMovements(state, Object.keys(excelPreview.state.months))} movimenti attuali di
                questi mesi, comprese le modifiche fatte nell&apos;app, verranno rimpiazzati da quelli
                del file.
              </p>
              <p>
                <strong>Mesi conservati:</strong>{' '}
                {listMonths(Object.keys(state.months).filter((k) => !excelPreview.state.months[k]))}.
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Scarica prima una copia dei dati attuali
            </button>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setExcelPreview(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm dark:border-slate-700"
              >
                Annulla
              </button>
              <button
                type="button"
                onClick={() => {
                  const done = replaceState(
                    mergeExcelImport(state, excelPreview.state),
                    'Prima di importare un Excel'
                  );
                  setExcelPreview(null);
                  reportReplace(done, 'Excel importato: aggiornati solo i mesi presenti nel file.');
                }}
                className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-500"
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
                <li key={label} className="rounded-xl bg-slate-100 p-2.5 dark:bg-slate-800">
                  <strong>{label}:</strong> {countMovements(data)} movimenti ·{' '}
                  {listMonths(Object.keys(data.months))}
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Scarica prima una copia dei dati attuali
            </button>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                autoFocus
                onClick={() => setJsonPreview(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm dark:border-slate-700"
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
                className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-500"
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
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm dark:border-slate-700"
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
            className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-500"
          >
            Ripristina dati
          </button>
        </div>
      </ModalDialog>
    </div>
  );
};
