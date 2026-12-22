export type TipologiaSpesa = 'ORDINARIA' | 'SI' | 'X';

export type StatoDebito = 'Da verificare' | 'Aperto' | 'Saldato';

export interface AppSettings {
  annoLavoro: number;
  tassoAnnuoPercent: number;
  sogliaSpeseRilevanti: number;
  saldoInizialePrimoMese: number;
  mostraLiquiditaNetta: boolean;
  autoGeneraRicorrenti: boolean;
  /** Giorno del mese in cui arriva lo stipendio; assente finché l'utente non lo sceglie. */
  giornoStipendio?: number;
}

export interface CategoryDef {
  id: string;
  nome: string;
  descrizione: string;
  colore: string;
  icona: string;
}

export interface KeywordRule {
  id: string;
  keyword: string;
  categoria: string;
}

export interface Expense {
  id: string;
  data: string | null;
  descrizione: string;
  importo: number;
  tipologia: TipologiaSpesa;
  catManuale: string | null;
  isInvestimento: boolean;
  recurringId?: string;
}

export interface ExtraIncome {
  id: string;
  data: string | null;
  descrizione: string;
  importo: number;
}

export interface MonthData {
  monthKey: string; // YYYY-MM
  year: number;
  month: number; // 1..12
  bustaPaga: number;
  paghetta: number;
  altreEntrate: ExtraIncome[];
  uscite: Expense[];
  ricorrentiGenerati?: boolean;
}

export interface RecurringItem {
  id: string;
  descrizione: string;
  importo: number;
  giornoTipico: number;
  categoria: string;
  attiva: boolean;
}

export interface DebtItem {
  id: string;
  voce: string;
  importo: number;
  stato: StatoDebito;
  note: string;
  data: string | null;
}

export interface FinanceState {
  version: number;
  settings: AppSettings;
  categories: CategoryDef[];
  keywordRules: KeywordRule[];
  months: Record<string, MonthData>;
  recurring: RecurringItem[];
  debts: DebtItem[];
}

export interface ComputedMonth {
  monthKey: string;
  year: number;
  month: number;
  bustaPaga: number;
  paghetta: number;
  entrateAltre: number;
  entrateTotali: number;
  saldoIniziale: number;
  disponibilita: number;
  usciteNette: number;
  usciteOrdinarie: number;
  usciteImprevisti: number;
  usciteRicorrenti: number;
  investimentiMese: number;
  investimentiCumulati: number;
  rendimentoTeoricoMensile: number;
  rendimentoTeoricoSuMontante: number;
  saldoFinale: number;
  patrimonioTotale: number;
  liquiditaRealeNetta: number;
  byCategory: Record<string, number>;
}

export interface KeywordSuggestion {
  keyword: string;
  categoria: string;
  descrizioneOriginale: string;
}
