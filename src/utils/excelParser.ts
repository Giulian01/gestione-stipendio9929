import * as XLSX from 'xlsx';

const SSF = XLSX.SSF;
const readWorkbook = XLSX.read;
const xlsxUtils = XLSX.utils;
import type {
  AppSettings,
  CategoryDef,
  DebtItem,
  Expense,
  FinanceState,
  KeywordRule,
  MonthData,
  RecurringItem,
  StatoDebito,
  TipologiaSpesa,
} from '../types/finance';
import { normalizeKey, normalizeTypo, slugifyId } from './normalizer';

export const MONTH_SHEET_MAP: Record<string, number> = {
  GENNAIO: 1,
  FEBBRAIO: 2,
  MARZO: 3,
  APRILE: 4,
  MAGGIO: 5,
  GIUGNO: 6,
  LUGLIO: 7,
  AGOSTO: 8,
  SETTEMBRE: 9,
  OTTOBRE: 10,
  NOVEMBRE: 11,
  DICEMBRE: 12,
};

export const CATEGORY_STYLE_MAP: Record<string, { colore: string; icona: string }> = {
  Benzina: { colore: '#f97316', icona: 'Fuel' },
  'Spesa & Alimentari': { colore: '#10b981', icona: 'ShoppingCart' },
  'Trasporti & Viaggi': { colore: '#3b82f6', icona: 'Train' },
  'Uscite & Tempo Libero': { colore: '#ec4899', icona: 'Utensils' },
  'Abbonamenti & Utenze': { colore: '#8b5cf6', icona: 'Repeat' },
  'Shopping & Articoli Personali': { colore: '#f59e0b', icona: 'ShoppingBag' },
  'Guida & Patente': { colore: '#06b6d4', icona: 'Car' },
  Investimenti: { colore: '#14b8a6', icona: 'TrendingUp' },
  Regali: { colore: '#f43f5e', icona: 'Gift' },
  'Famiglia & Animali': { colore: '#a855f7', icona: 'Heart' },
  'Salute & Sport': { colore: '#22c55e', icona: 'Activity' },
  Altro: { colore: '#64748b', icona: 'MoreHorizontal' },
};

const DEFAULT_PALETTE = [
  '#6366f1',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#06b6d4',
  '#8b5cf6',
  '#f97316',
  '#22c55e',
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function parseExcelDate(cellVal: unknown): string | null {
  if (cellVal === null || cellVal === undefined || cellVal === '') return null;
  if (typeof cellVal === 'number' && Number.isFinite(cellVal) && cellVal > 0) {
    const parsed = SSF.parse_date_code(cellVal);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${pad2(parsed.m)}-${pad2(parsed.d)}`;
    }
  }
  if (cellVal instanceof Date && !Number.isNaN(cellVal.getTime())) {
    return `${cellVal.getFullYear()}-${pad2(cellVal.getMonth() + 1)}-${pad2(cellVal.getDate())}`;
  }
  if (typeof cellVal === 'string') {
    const trimmed = cellVal.trim();
    if (!trimmed) return null;
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
    const itMatch = trimmed.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
    if (itMatch) {
      const d = Number(itMatch[1]);
      const m = Number(itMatch[2]);
      let y = Number(itMatch[3]);
      if (y < 100) y += 2000;
      return `${y}-${pad2(m)}-${pad2(d)}`;
    }
  }
  return null;
}

function getCellValue(ws: XLSX.WorkSheet, addr: string): unknown {
  return ws[addr]?.v ?? null;
}

function toNumber(val: unknown, fallback = 0): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const normalized = val.replace(/[€\s]/g, '').replace(',', '.');
    const parsed = Number(normalized);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function normalizeTipologia(raw: unknown): TipologiaSpesa {
  const s = String(raw ?? '').trim().toUpperCase();
  if (s === 'SI') return 'SI';
  if (s === 'X') return 'X';
  return 'ORDINARIA';
}

function normalizeDebtStatus(raw: unknown): StatoDebito {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s === 'saldato') return 'Saldato';
  if (s === 'aperto') return 'Aperto';
  return 'Da verificare';
}

function matchKeywordCategory(descrizione: string, rules: KeywordRule[]): string {
  if (!descrizione) return 'Altro';
  const low = descrizione.toLowerCase();
  for (const r of rules) {
    if (r.keyword && low.includes(r.keyword.toLowerCase())) {
      return r.categoria;
    }
  }
  return 'Altro';
}

export function parseExcelWorkbook(data: ArrayBuffer | Uint8Array): {
  state: FinanceState;
  summary: {
    monthsCount: number;
    expensesCount: number;
    categoriesCount: number;
    rulesCount: number;
    recurringCount: number;
    debtsCount: number;
  };
} {
  const wb = readWorkbook(data, { type: 'array', cellDates: false });

  // 1. IMPOSTAZIONI
  const settings: AppSettings = {
    annoLavoro: 2026,
    tassoAnnuoPercent: 2.25,
    sogliaSpeseRilevanti: 25,
    saldoInizialePrimoMese: 0,
    mostraLiquiditaNetta: true,
    autoGeneraRicorrenti: true,
  };

  const impWs = wb.Sheets['IMPOSTAZIONI'];
  if (impWs) {
    const rawRate = toNumber(getCellValue(impWs, 'B5'), 0.0225);
    settings.tassoAnnuoPercent = rawRate <= 1 ? Number((rawRate * 100).toFixed(4)) : rawRate;
    settings.sogliaSpeseRilevanti = toNumber(getCellValue(impWs, 'B6'), 25);
    settings.annoLavoro = Math.round(toNumber(getCellValue(impWs, 'B8'), 2026));
  }

  // 2. CATEGORIE & KEYWORD RULES
  const categories: CategoryDef[] = [];
  const keywordRules: KeywordRule[] = [];
  const catWs = wb.Sheets['CATEGORIE'];

  if (catWs) {
    const range = xlsxUtils.decode_range(catWs['!ref'] ?? 'A1:E100');
    for (let r = 5; r <= range.e.r + 1; r++) {
      const catName = String(getCellValue(catWs, `A${r}`) ?? '').trim();
      const catDesc = String(getCellValue(catWs, `B${r}`) ?? '').trim();
      if (catName) {
        const style = CATEGORY_STYLE_MAP[catName] ?? {
          colore: DEFAULT_PALETTE[categories.length % DEFAULT_PALETTE.length],
          icona: 'Tag',
        };
        categories.push({
          id: slugifyId('cat', catName, categories.length),
          nome: catName,
          descrizione: catDesc,
          colore: style.colore,
          icona: style.icona,
        });
      }

      const kwRaw = String(getCellValue(catWs, `D${r}`) ?? '').trim();
      const kwCat = String(getCellValue(catWs, `E${r}`) ?? '').trim();
      if (kwRaw && kwCat) {
        keywordRules.push({
          id: slugifyId('kw', kwRaw, keywordRules.length),
          keyword: kwRaw.toLowerCase(),
          categoria: kwCat,
        });
      }
    }
  }

  // Ensure Revolout -> Revolut rule is preserved alongside Revolut
  const hasRevolut = keywordRules.some((k) => k.keyword === 'revolut');
  if (!hasRevolut) {
    keywordRules.push({
      id: slugifyId('kw', 'revolut', keywordRules.length),
      keyword: 'revolut',
      categoria: 'Abbonamenti & Utenze',
    });
  }

  // 3. RICORRENTI (read first so we can link recurringId where matching)
  const recurring: RecurringItem[] = [];
  const recWs = wb.Sheets['RICORRENTI'];
  if (recWs) {
    const range = xlsxUtils.decode_range(recWs['!ref'] ?? 'A1:F40');
    for (let r = 6; r <= range.e.r + 1; r++) {
      const descCell = getCellValue(recWs, `A${r}`);
      if (!descCell) continue;
      const rawDesc = String(descCell).trim();
      if (!rawDesc || rawDesc.toLowerCase().startsWith('totale') || rawDesc.toLowerCase().startsWith('nota')) {
        break;
      }
      let descrizione = normalizeTypo(rawDesc);
      if (descrizione.toLowerCase() === 'treni con carmela') {
        descrizione = 'Treni con Carmela';
      }
      const importo = toNumber(getCellValue(recWs, `B${r}`), 0);
      const firstDate = parseExcelDate(getCellValue(recWs, `C${r}`));
      const lastDate = parseExcelDate(getCellValue(recWs, `D${r}`));
      const refDate = lastDate ?? firstDate;
      const giornoTipico = refDate ? Number(refDate.split('-')[2]) : 1;
      const categoria = matchKeywordCategory(descrizione, keywordRules);
      recurring.push({
        id: slugifyId('rec', descrizione, recurring.length),
        descrizione,
        importo,
        giornoTipico: Number.isFinite(giornoTipico) && giornoTipico >= 1 ? giornoTipico : 1,
        categoria,
        attiva: true,
      });
    }
  }

  const recurringByKey = new Map<string, RecurringItem>();
  for (const rec of recurring) {
    recurringByKey.set(normalizeKey(rec.descrizione), rec);
  }

  // 4. MONTHLY SHEETS
  const months: Record<string, MonthData> = {};
  let expensesCount = 0;
  let firstMonthSeen = false;

  for (const sheetName of wb.SheetNames) {
    const upper = sheetName.trim().toUpperCase();
    const monthNum = MONTH_SHEET_MAP[upper];
    if (!monthNum) continue;

    const ws = wb.Sheets[sheetName];
    const year = settings.annoLavoro;
    const monthKey = `${year}-${pad2(monthNum)}`;
    const bustaPaga = toNumber(getCellValue(ws, 'B6'), 0);
    const paghetta = toNumber(getCellValue(ws, 'B7'), 0);

    if (!firstMonthSeen) {
      settings.saldoInizialePrimoMese = toNumber(getCellValue(ws, 'B8'), 0);
      firstMonthSeen = true;
    }

    const uscite: Expense[] = [];
    const range = xlsxUtils.decode_range(ws['!ref'] ?? 'A1:F65');
    const maxRow = Math.max(range.e.r + 1, 63);

    for (let r = 14; r <= maxRow; r++) {
      const dateVal = getCellValue(ws, `A${r}`);
      const descVal = getCellValue(ws, `B${r}`);
      const amountVal = getCellValue(ws, `C${r}`);
      const typeVal = getCellValue(ws, `D${r}`);
      const autoCatVal = getCellValue(ws, `E${r}`);
      const manualCatVal = getCellValue(ws, `F${r}`);

      const rawDesc = descVal !== null && descVal !== undefined ? String(descVal).trim() : '';
      const hasAmount = amountVal !== null && amountVal !== undefined && amountVal !== '';
      const importo = hasAmount ? toNumber(amountVal, 0) : 0;

      if (!rawDesc && (!hasAmount || importo === 0)) continue;

      const descrizione = rawDesc ? normalizeTypo(rawDesc) : '';
      const tipologia = normalizeTipologia(typeVal);
      const catManualeRaw =
        manualCatVal !== null && manualCatVal !== undefined ? String(manualCatVal).trim() : '';
      const catManuale = catManualeRaw || null;
      const effectiveAutoCat =
        autoCatVal !== null && autoCatVal !== undefined && String(autoCatVal).trim()
          ? String(autoCatVal).trim()
          : matchKeywordCategory(descrizione, keywordRules);
      const finalCat = catManuale ?? effectiveAutoCat;
      const isInvestimento = finalCat === 'Investimenti';

      const matchedRec =
        tipologia === 'SI' && descrizione ? recurringByKey.get(normalizeKey(descrizione)) : undefined;

      uscite.push({
        id: `exp-${monthKey}-${r}`,
        data: parseExcelDate(dateVal),
        descrizione,
        importo,
        tipologia,
        catManuale,
        isInvestimento,
        ...(matchedRec ? { recurringId: matchedRec.id } : {}),
      });
      expensesCount++;
    }

    months[monthKey] = {
      monthKey,
      year,
      month: monthNum,
      bustaPaga,
      paghetta,
      altreEntrate: [],
      uscite,
      ricorrentiGenerati: uscite.some((u) => u.tipologia === 'SI'),
    };
  }

  // 5. DEBITI
  const debts: DebtItem[] = [];
  const debWs = wb.Sheets['DEBITI'];
  if (debWs) {
    const range = xlsxUtils.decode_range(debWs['!ref'] ?? 'A1:E40');
    for (let r = 6; r <= range.e.r + 1; r++) {
      const voceCell = getCellValue(debWs, `A${r}`);
      if (!voceCell) continue;
      const voce = String(voceCell).trim();
      if (!voce || voce.toLowerCase().startsWith('totale')) break;
      const importo = toNumber(getCellValue(debWs, `B${r}`), 0);
      const stato = normalizeDebtStatus(getCellValue(debWs, `C${r}`));
      const note = String(getCellValue(debWs, `D${r}`) ?? '').trim();
      const data = parseExcelDate(getCellValue(debWs, `E${r}`));
      debts.push({
        id: slugifyId('deb', voce, debts.length),
        voce,
        importo,
        stato,
        note,
        data,
      });
    }
  }

  const state: FinanceState = {
    version: 1,
    settings,
    categories,
    keywordRules,
    months,
    recurring,
    debts,
  };

  return {
    state,
    summary: {
      monthsCount: Object.keys(months).length,
      expensesCount,
      categoriesCount: categories.length,
      rulesCount: keywordRules.length,
      recurringCount: recurring.length,
      debtsCount: debts.length,
    },
  };
}
