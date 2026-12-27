export type TipologiaSpesa = 'ORDINARIA' | 'SI' | 'X';

export type StatoDebito = 'Da verificare' | 'Aperto' | 'Saldato';

export interface AppSettings {
  annoLavoro: number;
  tassoAnnuoPercent: number;
  sogliaSpeseRilevanti: number;
  saldoInizialePrimoMese: number;
  mostraLiquiditaNetta: boolean;
  autoGeneraRicorrenti: boolean;
  /** Giorno del mese in cui di solito arriva lo stipendio, per proporre la data successiva. */
  giornoStipendio?: number;
  /** Stipendio non ancora arrivato; assente finché l'utente non lo imposta. */
  stipendioAtteso?: ExpectedSalary;
  /** Parte dello stipendio da mettere da parte, proposta a ogni arrivo; assente finché non è confermata. */
  risparmioPercent?: number;
  /** Saldo reale da cui ripartono i conti; assente se il saldo deriva da tutto lo storico. */
  ripartenza?: BalanceRestart;
  /** Quanti giorni prima ricordare le scadenze; assente = 3. */
  promemoriaGiorni?: number;
  /** Cosa conta per la scheda dell'auto; assente = categorie e parole predefinite. */
  auto?: CarSettings;
}

export interface CarSettings {
  /** Id delle categorie di cui contano tutte le spese. */
  categorie: string[];
  /** Parole che, nella descrizione, indicano una spesa dell'auto. */
  parole: string[];
  kmAlMese?: number;
}

export interface BalanceRestart {
  /** Giorno a cui si riferisce il saldo, YYYY-MM-DD. */
  data: string;
  saldo: number;
  /** Movimenti di quel giorno, o senza data in quel mese, già registrati e quindi già nel saldo. */
  movimentiCompresi: string[];
  /** Busta paga e paghetta di quel mese già nel saldo. */
  bustaCompresa: number;
  paghettaCompresa: number;
  /** Mese della busta paga non ancora arrivata: si aggiunge al saldo quando viene registrata. */
  bustaInArrivo?: string;
}

export interface ExpectedSalary {
  /** Data prevista, YYYY-MM-DD. */
  data: string;
  /** Mese a cui appartiene la busta paga attesa. */
  monthKey: string;
}

export interface CategoryDef {
  id: string;
  nome: string;
  descrizione: string;
  colore: string;
  icona: string;
  /** Limite di spesa mensile; assente o 0 = nessun limite. */
  budgetMensile?: number;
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
  /** Denaro spostato tra conto e risparmi (negativo se versato): cambia il saldo, ma non è un'entrata. */
  risparmio?: true;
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

export type FrequenzaRicorrente = 'mensile' | 'trimestrale' | 'annuale';

export interface RecurringItem {
  id: string;
  descrizione: string;
  importo: number;
  giornoTipico: number;
  categoria: string;
  attiva: boolean;
  /** Assente = mensile. */
  frequenza?: FrequenzaRicorrente;
  /** Primo mese in cui va pagata (YYYY-MM): da qui si contano trimestri e anni. */
  meseInizio?: string;
  /** Ultimo mese in cui può essere pagata (YYYY-MM). */
  meseFine?: string;
  /** Scelta dell'utente; assente = lo decide la categoria. */
  abbonamento?: boolean;
  /** Id di un brand, immagine caricata (data:image) o "nessuno"; assente = lo decide il nome. */
  logo?: string;
}

export interface DebtPayment {
  id: string;
  data: string;
  importo: number;
  /** Spesa creata insieme al pagamento. */
  expense?: { id: string; monthKey: string };
}

export interface DebtItem {
  id: string;
  voce: string;
  importo: number;
  stato: StatoDebito;
  note: string;
  data: string | null;
  /** Importo di ogni rata, se il debito è a rate. */
  rata?: number;
  pagamenti?: DebtPayment[];
}

/** Denaro messo da parte per un obiettivo; negativo se è stato ripreso. */
export interface GoalDeposit {
  id: string;
  data: string;
  importo: number;
}

export interface GoalItem {
  id: string;
  nome: string;
  obiettivo: number;
  /** Mese entro cui raggiungerlo (YYYY-MM). */
  scadenza?: string;
  versamenti: GoalDeposit[];
}

export interface SavingsRate {
  id: string;
  /** Primo giorno in cui vale, YYYY-MM-DD. */
  dal: string;
  /** Tasso annuo lordo. */
  percent: number;
}

/** Conto di risparmio con interessi, separato dal conto di tutti i giorni. */
export interface SavingsState {
  tassi: SavingsRate[];
  /** Versamenti; negativi se il denaro è stato ripreso. */
  movimenti: GoalDeposit[];
}

export interface FinanceState {
  version: number;
  settings: AppSettings;
  categories: CategoryDef[];
  keywordRules: KeywordRule[];
  months: Record<string, MonthData>;
  recurring: RecurringItem[];
  debts: DebtItem[];
  /** Assente finché non si crea il primo obiettivo. */
  goals?: GoalItem[];
  /** Assente finché non si versano i primi risparmi. */
  savings?: SavingsState;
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
  /** Differenza portata dalla ripartenza da un saldo scelto: non è un'entrata né un'uscita. */
  rettifica: number;
  /** Parte della busta paga che entra nel saldo: tutta, salvo dopo una ripartenza. */
  bustaNelSaldo: number;
  disponibilita: number;
  usciteNette: number;
  usciteOrdinarie: number;
  usciteImprevisti: number;
  usciteRicorrenti: number;
  investimentiMese: number;
  investimentiCumulati: number;
  /** Passati dal conto ai risparmi in questo mese; negativo se ripresi. */
  versoRisparmi: number;
  /** Conto di risparmio a fine mese, o a oggi, con gli interessi netti. */
  risparmi: number;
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
