import type { FinanceState } from '../types/finance';
import { computeTimeline, getEffectiveCategory } from './financeEngine';
import { formatCurrency, formatDateFull, formatMonthLabel, formatPercent } from './formatters';

export interface ReportTable {
  title: string;
  head: string[];
  body: string[][];
  foot?: string[];
  /** Colonne con importi, allineate a destra. */
  numeric: number[];
}

export interface Report {
  title: string;
  filename: string;
  summary: [label: string, value: string][];
  tables: ReportTable[];
}

/** Contenuto del report di un mese ("2030-05") o di un anno ("2030"); null se non ci sono dati. */
export function buildReport(
  state: FinanceState,
  timeline: ReturnType<typeof computeTimeline>,
  period: string
): Report | null {
  const annual = period.length === 4;
  const months = timeline.orderedMonths.filter((m) =>
    annual ? String(m.year) === period : m.monthKey === period
  );
  if (months.length === 0) return null;

  const first = months[0];
  const last = months[months.length - 1];
  const sum = (pick: (m: (typeof months)[number]) => number) =>
    months.reduce((total, m) => total + pick(m), 0);
  const uscite = sum((m) => m.usciteNette);
  // Differenza introdotta quando si riparte da un saldo scelto: senza, i totali non tornerebbero
  const rettifica = sum((m) => m.rettifica);

  const versoRisparmi = sum((m) => m.versoRisparmi);

  const totals = new Map<string, number>();
  for (const m of months) {
    for (const [name, value] of Object.entries(m.byCategory)) {
      totals.set(name, (totals.get(name) ?? 0) + value);
    }
  }
  const tables: ReportTable[] = [
    {
      title: 'Spese per categoria',
      head: ['Categoria', 'Importo', 'Quota'],
      body: [...totals]
        .sort((a, b) => b[1] - a[1])
        .map(([name, value]) => [
          name,
          formatCurrency(value),
          uscite > 0 ? formatPercent((value / uscite) * 100) : '',
        ]),
      foot: ['Totale', formatCurrency(uscite), ''],
      numeric: [1, 2],
    },
  ];

  if (annual) {
    tables.push({
      title: 'Andamento mensile',
      head: ['Mese', 'Entrate', 'Uscite', 'Investimenti', 'Saldo finale'],
      body: months.map((m) => [
        formatMonthLabel(m.monthKey),
        formatCurrency(m.entrateTotali),
        formatCurrency(m.usciteNette),
        formatCurrency(m.investimentiMese),
        formatCurrency(m.saldoFinale),
      ]),
      foot: [
        'Totale',
        formatCurrency(sum((m) => m.entrateTotali)),
        formatCurrency(uscite),
        formatCurrency(sum((m) => m.investimentiMese)),
        formatCurrency(last.saldoFinale),
      ],
      numeric: [1, 2, 3, 4],
    });
  } else {
    const data = state.months[period];
    const entrate = [
      ...(data.bustaPaga ? [['', 'Busta paga', formatCurrency(data.bustaPaga)]] : []),
      ...(data.paghetta ? [['', 'Paghetta', formatCurrency(data.paghetta)]] : []),
      ...data.altreEntrate.filter((i) => !i.risparmio).map((i) => [
        i.data ? formatDateFull(i.data) : '',
        i.descrizione,
        formatCurrency(i.importo),
      ]),
    ];
    if (entrate.length > 0) {
      tables.push({
        title: 'Entrate',
        head: ['Data', 'Voce', 'Importo'],
        body: entrate,
        foot: ['', 'Totale', formatCurrency(first.entrateTotali)],
        numeric: [2],
      });
    }
    if (data.uscite.length > 0) {
      tables.push({
        title: 'Movimenti',
        head: ['Data', 'Descrizione', 'Categoria', 'Importo'],
        body: [...data.uscite]
          .sort((a, b) => (a.data ?? '9999').localeCompare(b.data ?? '9999'))
          .map((u) => [
            u.data ? formatDateFull(u.data) : '',
            u.descrizione || 'Senza descrizione',
            getEffectiveCategory(u, state.keywordRules),
            formatCurrency(u.importo),
          ]),
        foot: ['', 'Totale', '', formatCurrency(uscite)],
        numeric: [3],
      });
    }
  }

  return {
    title: annual ? `Report annuale ${period}` : `Report di ${formatMonthLabel(period)}`,
    filename: `report-stipendio-${period}.pdf`,
    summary: [
      ['Saldo iniziale', formatCurrency(first.saldoIniziale)],
      ['Entrate', formatCurrency(sum((m) => m.entrateTotali))],
      ['Uscite', formatCurrency(uscite)],
      ...(Math.abs(rettifica) >= 0.005
        ? [['Saldo reimpostato', formatCurrency(rettifica)] as [string, string]]
        : []),
      ...(Math.abs(versoRisparmi) >= 0.005
        ? [['Passati ai risparmi', formatCurrency(versoRisparmi)] as [string, string]]
        : []),
      ['Saldo finale', formatCurrency(last.saldoFinale)],
      ['Investimenti cumulati', formatCurrency(last.investimentiCumulati)],
      ...(last.risparmi ? [['Risparmi', formatCurrency(last.risparmi)] as [string, string]] : []),
      ['Patrimonio totale', formatCurrency(last.patrimonioTotale)],
    ],
    tables,
  };
}
