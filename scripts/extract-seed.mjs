import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as XLSX from 'xlsx';

const SSF = XLSX.SSF ?? XLSX.default?.SSF;
const readWorkbook = XLSX.read ?? XLSX.default?.read;
const xlsxUtils = XLSX.utils ?? XLSX.default?.utils;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const EXCEL_PATH = fs.existsSync(path.join(ROOT, 'data', 'GESTIONE STIPENDIO.xlsx'))
  ? path.join(ROOT, 'data', 'GESTIONE STIPENDIO.xlsx')
  : path.join(ROOT, 'GESTIONE STIPENDIO.xlsx');

const MONTH_SHEET_MAP = {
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

const CATEGORY_STYLE_MAP = {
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

const pad2 = (n) => String(n).padStart(2, '0');

const normalizeTypo = (text) => text.trim().replace(/\s+/g, ' ').replace(/\brevolout\b/gi, 'Revolut');
const normalizeKey = (text) => normalizeTypo(text).toLowerCase();
const slugifyId = (prefix, text, idx) => {
  const base = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return `${prefix}-${base || 'item'}-${idx}`;
};

function parseExcelDate(cellVal) {
  if (cellVal === null || cellVal === undefined || cellVal === '') return null;
  if (typeof cellVal === 'number' && Number.isFinite(cellVal) && cellVal > 0) {
    const parsed = SSF?.parse_date_code(cellVal);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${pad2(parsed.m)}-${pad2(parsed.d)}`;
    }
  }
  return null;
}

const getCellValue = (ws, addr) => (ws[addr] ? ws[addr].v : null);
const toNumber = (val, fallback = 0) => {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const n = Number(val.replace(/[€\s]/g, '').replace(',', '.'));
    if (Number.isFinite(n)) return n;
  }
  return fallback;
};

const buf = fs.readFileSync(EXCEL_PATH);
const wb = readWorkbook(buf, { type: 'buffer', cellDates: false });

const settings = {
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

const categories = [];
const keywordRules = [];
const catWs = wb.Sheets['CATEGORIE'];
if (catWs) {
  const range = xlsxUtils.decode_range(catWs['!ref'] ?? 'A1:E100');
  for (let r = 5; r <= range.e.r + 1; r++) {
    const catName = String(getCellValue(catWs, `A${r}`) ?? '').trim();
    const catDesc = String(getCellValue(catWs, `B${r}`) ?? '').trim();
    if (catName) {
      const style = CATEGORY_STYLE_MAP[catName] ?? { colore: '#64748b', icona: 'Tag' };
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

function matchCat(desc) {
  if (!desc) return 'Altro';
  const low = desc.toLowerCase();
  for (const r of keywordRules) {
    if (low.includes(r.keyword)) return r.categoria;
  }
  return 'Altro';
}

const recurring = [];
const recWs = wb.Sheets['RICORRENTI'];
if (recWs) {
  const range = xlsxUtils.decode_range(recWs['!ref'] ?? 'A1:F40');
  for (let r = 6; r <= range.e.r + 1; r++) {
    const rawDesc = String(getCellValue(recWs, `A${r}`) ?? '').trim();
    if (!rawDesc || rawDesc.toLowerCase().startsWith('totale')) break;
    let descrizione = normalizeTypo(rawDesc);
    if (descrizione.toLowerCase() === 'treni con carmela') descrizione = 'Treni con Carmela';
    const importo = toNumber(getCellValue(recWs, `B${r}`), 0);
    const d1 = parseExcelDate(getCellValue(recWs, `C${r}`));
    const d2 = parseExcelDate(getCellValue(recWs, `D${r}`));
    const refDate = d2 ?? d1;
    const giornoTipico = refDate ? Number(refDate.split('-')[2]) : 1;
    recurring.push({
      id: slugifyId('rec', descrizione, recurring.length),
      descrizione,
      importo,
      giornoTipico,
      categoria: matchCat(descrizione),
      attiva: true,
    });
  }
}
const recByKey = new Map(recurring.map((r) => [normalizeKey(r.descrizione), r]));

const months = {};
let firstMonthSeen = false;
for (const sheetName of wb.SheetNames) {
  const monthNum = MONTH_SHEET_MAP[sheetName.trim().toUpperCase()];
  if (!monthNum) continue;
  const ws = wb.Sheets[sheetName];
  const monthKey = `${settings.annoLavoro}-${pad2(monthNum)}`;
  const bustaPaga = toNumber(getCellValue(ws, 'B6'), 0);
  const paghetta = toNumber(getCellValue(ws, 'B7'), 0);
  if (!firstMonthSeen) {
    settings.saldoInizialePrimoMese = toNumber(getCellValue(ws, 'B8'), 0);
    firstMonthSeen = true;
  }
  const uscite = [];
  for (let r = 14; r <= 63; r++) {
    const dateVal = getCellValue(ws, `A${r}`);
    const descVal = getCellValue(ws, `B${r}`);
    const amountVal = getCellValue(ws, `C${r}`);
    const typeVal = getCellValue(ws, `D${r}`);
    const manualCatVal = getCellValue(ws, `F${r}`);
    const rawDesc = descVal !== null && descVal !== undefined ? String(descVal).trim() : '';
    const hasAmount = amountVal !== null && amountVal !== undefined && amountVal !== '';
    const importo = hasAmount ? toNumber(amountVal, 0) : 0;
    if (!rawDesc && (!hasAmount || importo === 0)) continue;
    const descrizione = rawDesc ? normalizeTypo(rawDesc) : '';
    const rawType = String(typeVal ?? '').trim().toUpperCase();
    const tipologia = rawType === 'SI' ? 'SI' : rawType === 'X' ? 'X' : 'ORDINARIA';
    const catManuale = manualCatVal ? String(manualCatVal).trim() : null;
    const effectiveCat = catManuale ?? matchCat(descrizione);
    const matchedRec = tipologia === 'SI' && descrizione ? recByKey.get(normalizeKey(descrizione)) : undefined;
    uscite.push({
      id: `exp-${monthKey}-${r}`,
      data: parseExcelDate(dateVal),
      descrizione,
      importo,
      tipologia,
      catManuale,
      isInvestimento: effectiveCat === 'Investimenti',
      ...(matchedRec ? { recurringId: matchedRec.id } : {}),
    });
  }
  months[monthKey] = {
    monthKey,
    year: settings.annoLavoro,
    month: monthNum,
    bustaPaga,
    paghetta,
    altreEntrate: [],
    uscite,
    ricorrentiGenerati: uscite.some((u) => u.tipologia === 'SI'),
  };
}

const debts = [];
const debWs = wb.Sheets['DEBITI'];
if (debWs) {
  const range = xlsxUtils.decode_range(debWs['!ref'] ?? 'A1:E40');
  for (let r = 6; r <= range.e.r + 1; r++) {
    const voce = String(getCellValue(debWs, `A${r}`) ?? '').trim();
    if (!voce || voce.toLowerCase().startsWith('totale')) break;
    const importo = toNumber(getCellValue(debWs, `B${r}`), 0);
    const statoRaw = String(getCellValue(debWs, `C${r}`) ?? '').trim();
    const note = String(getCellValue(debWs, `D${r}`) ?? '').trim();
    debts.push({
      id: slugifyId('deb', voce, debts.length),
      voce,
      importo,
      stato: statoRaw === 'Aperto' || statoRaw === 'Saldato' ? statoRaw : 'Da verificare',
      note,
      data: null,
    });
  }
}

const state = {
  version: 1,
  settings,
  categories,
  keywordRules,
  months,
  recurring,
  debts,
};

// Verify invariants against Excel workbook
let totalEntrate = 0;
let totalUscite = 0;
let totalInvestimenti = 0;
let saldo = settings.saldoInizialePrimoMese;
for (const mKey of Object.keys(months).sort()) {
  const m = months[mKey];
  const ent = m.bustaPaga + m.paghetta;
  const usc = m.uscite.reduce((acc, u) => acc + u.importo, 0);
  const inv = m.uscite.filter((u) => u.isInvestimento).reduce((acc, u) => acc + u.importo, 0);
  totalEntrate += ent;
  totalUscite += usc;
  totalInvestimenti += inv;
  saldo = saldo + ent - usc;
}
const totalRicorrenti = recurring.reduce((a, r) => a + r.importo, 0);
const totalDebiti = debts.reduce((a, d) => a + d.importo, 0);

console.log('Seed invariants:', {
  months: Object.keys(months).sort(),
  totalEntrate,
  totalUscite: Number(totalUscite.toFixed(6)),
  saldoDicembre: Number(saldo.toFixed(6)),
  totalInvestimenti: Number(totalInvestimenti.toFixed(6)),
  totalRicorrenti,
  totalDebiti: Number(totalDebiti.toFixed(6)),
  categories: categories.length,
  keywordRules: keywordRules.length,
});

const assertClose = (label, actual, expected) => {
  if (Math.abs(actual - expected) > 1e-4) {
    throw new Error(`Invariant failed for ${label}: expected ${expected}, got ${actual}`);
  }
};
assertClose('totalEntrate', totalEntrate, 6427);
assertClose('totalUscite', totalUscite, 4688.644);
assertClose('saldoDicembre', saldo, 1738.356);
assertClose('totalInvestimenti', totalInvestimenti, 623.53);
assertClose('totalRicorrenti', totalRicorrenti, 133);
assertClose('totalDebiti', totalDebiti, 441.9);

const outDir = path.join(ROOT, 'src', 'data');
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, 'initialSeed.ts');
const content = `// Auto-generated from data/GESTIONE STIPENDIO.xlsx via scripts/extract-seed.mjs
import type { FinanceState } from '../types/finance';

export const INITIAL_FINANCE_STATE: FinanceState = ${JSON.stringify(state, null, 2)};
`;
fs.writeFileSync(outFile, content, 'utf8');
console.log('Wrote seed file:', outFile);
