import React, { useState } from 'react';
import { FileText } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { toLocalIsoDate } from '../utils/financeEngine';
import { formatDateFull, formatMonthLabel } from '../utils/formatters';
import { buildReport } from '../utils/report';

/** Pulsante che crea e scarica il report di un mese o di un anno. */
export const ReportDownloadButton: React.FC<{ period: string; label?: string }> = ({
  period,
  label = 'Scarica PDF',
}) => {
  const { state, timeline } = useFinance();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const report = buildReport(state, timeline, period);

  const download = async () => {
    if (!report) return;
    setBusy(true);
    setError(false);
    try {
      const { createReportPdf } = await import('../utils/pdfReport');
      const today = formatDateFull(toLocalIsoDate(new Date()));
      const url = URL.createObjectURL(createReportPdf(report, today));
      const a = document.createElement('a');
      a.href = url;
      a.download = report.filename;
      a.click();
      // Alcuni browser leggono il file dopo il clic
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void download()}
        disabled={busy || !report}
        className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs font-semibold hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800"
      >
        <FileText className="h-4 w-4" aria-hidden="true" />
        {busy ? 'Creazione…' : label}
      </button>
      {error && (
        <p role="alert" className="w-full text-xs font-medium text-rose-600 dark:text-rose-400">
          Non sono riuscito a creare il PDF. Ricarica la pagina e riprova.
        </p>
      )}
    </>
  );
};

/** Scelta del periodo e scaricamento del report in PDF. */
export const ReportPanel: React.FC = () => {
  const { timeline } = useFinance();
  const monthKeys = timeline.orderedMonths.map((m) => m.monthKey).reverse();
  const years = [...new Set(monthKeys.map((key) => key.slice(0, 4)))];
  const today = toLocalIsoDate(new Date());
  const latest = monthKeys.find((key) => key <= today.slice(0, 7)) ?? monthKeys[0] ?? '';
  const [chosen, setChosen] = useState<string | null>(null);
  const period = chosen ?? latest;

  return (
    <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
      <h3 className="text-xs font-semibold">Report PDF</h3>
      <div className="mt-2 flex flex-wrap gap-2">
        <select
          aria-label="Periodo del report"
          value={period}
          onChange={(e) => setChosen(e.target.value)}
          className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-950"
        >
          <optgroup label="Mese">
            {monthKeys.map((key) => (
              <option key={key} value={key}>
                {formatMonthLabel(key)}
              </option>
            ))}
          </optgroup>
          <optgroup label="Anno intero">
            {years.map((year) => (
              <option key={year} value={year}>
                Tutto il {year}
              </option>
            ))}
          </optgroup>
        </select>
        <ReportDownloadButton period={period} />
      </div>
    </div>
  );
};
