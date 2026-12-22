import { describe, expect, it } from 'vitest';
import type { Expense, FinanceState, MonthData, RecurringItem } from '../types/finance';
import { createBalanceRestart } from './balanceRestart';
import { computeTimeline, createEmptyMonth } from './financeEngine';
import { buildYearReview, latestReviewYear, monthRanges } from './yearReview';

// Tutti i dati di questo file sono inventati: non usare cifre reali né initialSeed.ts.

const spesa = (catManuale: string, importo: number, patch: Partial<Expense> = {}): Expense => ({
  id: `${catManuale}-${importo}`,
  data: null,
  descrizione: catManuale,
  importo,
  tipologia: 'ORDINARIA',
  catManuale,
  isInvestimento: false,
  ...patch,
});

function makeState(
  data: Record<string, [busta: number, uscite?: Expense[]]>,
  patch: Partial<FinanceState> = {}
): FinanceState {
  return {
    version: 1,
    settings: {
      annoLavoro: 2030,
      tassoAnnuoPercent: 0,
      sogliaSpeseRilevanti: 25,
      saldoInizialePrimoMese: 0,
      mostraLiquiditaNetta: false,
      autoGeneraRicorrenti: false,
    },
    categories: [],
    keywordRules: [],
    recurring: [],
    debts: [],
    months: Object.fromEntries(
      Object.entries(data).map(([key, [bustaPaga, uscite = []]]): [string, MonthData] => {
        const [year, month] = key.split('-').map(Number);
        return [key, { ...createEmptyMonth(year, month), bustaPaga, uscite }];
      })
    ),
    ...patch,
  };
}

const review = (state: FinanceState, year = 2030, currentMonthKey = '2031-02') =>
  buildYearReview(state, computeTimeline(state), year, currentMonthKey);
const advice = (state: FinanceState, id: string, year = 2030, currentMonthKey = '2031-02') => {
  const found = review(state, year, currentMonthKey)?.suggestions.find((s) => s.id === id);
  return found && `${found.title} | ${found.text}`.replace(/\s/g, ' ');
};

describe('totali e copertura', () => {
  it('somma i mesi e separa gli investimenti dalle spese', () => {
    const r = review(
      makeState({
        '2030-01': [1000, [spesa('Cibo', 300), spesa('Investimenti', 100)]],
        '2030-02': [1000, [spesa('Cibo', 500)]],
      })
    )!;
    expect(r.totals).toEqual({ entrate: 2000, uscite: 900, avanzo: 1100, investimenti: 100 });
    // Restano 1100 e altri 100 sono investiti
    expect(r.keptPercent).toBe(60);
  });

  it('dichiara i mesi che mancano in un anno finito', () => {
    const r = review(makeState({ '2030-06': [100], '2030-07': [100], '2030-09': [100] }))!;
    expect(r.monthKeys).toEqual(['2030-06', '2030-07', '2030-09']);
    expect(monthRanges(r.missingKeys)).toBe('gennaio-maggio, agosto e ottobre-dicembre');
  });

  it('nell’anno in corso non considera mancanti i mesi futuri e ignora quelli già riempiti', () => {
    const r = review(makeState({ '2030-01': [100], '2030-02': [100], '2030-05': [900] }), 2030, '2030-02')!;
    expect(r.missingKeys).toEqual([]);
    expect(r.openKeys).toEqual(['2030-02']);
    expect(r.totals.entrate).toBe(200);
  });

  it('è assente se l’anno non ha movimenti', () => {
    expect(review(makeState({ '2030-01': [0] }))).toBeNull();
  });

  it('tiene aperto un mese passato finché non arriva la sua busta paga', () => {
    const state = makeState({ '2030-11': [1000], '2030-12': [0, [spesa('Cibo', 400)]] });
    state.settings.stipendioAtteso = { data: '2031-01-10', monthKey: '2030-12' };
    const r = review(state, 2030, '2031-01')!;
    expect(r.openKeys).toEqual(['2030-12']);
    expect(r.closedCount).toBe(1);
    // La quota tenuta non deve crollare solo perché la busta paga è in ritardo
    expect(r.keptPercent).toBe(100);
  });

  it('non conta la ripartenza da un saldo come entrata o uscita', () => {
    const state = makeState({ '2030-01': [1000, [spesa('Cibo', 400)]], '2030-02': [1000] });
    const before = review(state)!;
    state.settings.ripartenza = createBalanceRestart(state, '2030-01-31', 5000);
    const after = review(state)!;
    expect(after.totals).toEqual(before.totals);
    expect(after.balanceEnd).toBe(6000);
    expect(after.rettifica).toBe(4400);
  });
});

describe('mesi e spese da ricordare', () => {
  it('trova mese migliore, peggiore e spesa più grande, senza investimenti e mesi aperti', () => {
    const r = review(
      makeState({
        '2030-01': [1000, [spesa('Cibo', 900)]],
        '2030-02': [1000, [spesa('Cibo', 100), spesa('Investimenti', 5000, { isInvestimento: true })]],
        '2030-03': [1000, [spesa('Cibo', 50)]],
        '2030-04': [0, [spesa('Viaggi', 700)]],
      }),
      2030,
      '2030-04'
    )!;
    expect(r.bestKey).toBe('2030-03');
    expect(r.worstKey).toBe('2030-01');
    expect(r.biggestExpense).toMatchObject({ importo: 900 });
    expect(r.topCategories.map((c) => [c.categoria, c.importo])).toEqual([['Cibo', 1050], ['Viaggi', 700]]);
  });
});

describe('confronto con l’anno prima', () => {
  it('usa solo i mesi presenti in entrambi gli anni', () => {
    const r = review(
      makeState({
        '2030-06': [1000, [spesa('Cibo', 200)]],
        '2030-07': [1000, [spesa('Cibo', 300)]],
        '2031-05': [9000],
        '2031-06': [1200, [spesa('Cibo', 100)]],
        '2031-07': [1200, [spesa('Cibo', 150)]],
      }),
      2031,
      '2031-08'
    )!;
    expect(r.previous).toMatchObject({
      monthKeys: ['2031-06', '2031-07'],
      now: { entrate: 2400, uscite: 250 },
      before: { entrate: 2000, uscite: 500 },
    });
  });

  it('manca se non ci sono mesi in comune', () => {
    expect(review(makeState({ '2030-06': [100], '2031-01': [100] }), 2031, '2031-08')!.previous).toBeNull();
  });
});

describe('suggerimenti', () => {
  const quarter = (amounts: number[], cat = 'Svago', income = 1000) =>
    Object.fromEntries(
      amounts.map((a, i): [string, [number, Expense[]]] => [`2030-0${i + 1}`, [income, [spesa(cat, a)]]])
    );
  const svago = { id: 'c', nome: 'Svago', descrizione: '', colore: '', icona: '' };

  it('aspetta almeno tre mesi chiusi', () => {
    expect(review(makeState(quarter([100, 900])))!.suggestions).toEqual([]);
  });

  it('se si spende più di quanto entra dice quanto manca al mese', () => {
    expect(advice(makeState(quarter([1100, 1300, 900])), 'pareggio')).toBe(
      'Riporta le spese sotto le entrate | Nei 3 mesi chiusi le spese hanno superato le entrate in media di 100,00 € al mese. Per chiudere in pari nel 2031 vanno ridotte almeno di questa cifra.'
    );
  });

  it('dimensiona la riserva sul mese peggiore', () => {
    expect(advice(makeState(quarter([100, 1250, 100])), 'riserva')).toBe(
      'Tieni una riserva di 250,00 € | In 1 mese su 3 le spese hanno superato le entrate: febbraio, quando mancavano 250,00 €.'
    );
  });

  it('propone un limite pari al mese tipico e stima il risparmio', () => {
    // Mediana 100; oltre il limite 60 + 0 + 0 in tre mesi, cioè 240 l'anno
    const state = makeState(quarter([160, 98, 100]), { categories: [svago] });
    expect(advice(state, 'limite-Svago')).toBe(
      'Limite per Svago: 100,00 € al mese | Un mese tipico è già entro questa cifra, ma il massimo è stato 160,00 € (gennaio). Rispettandolo spenderesti circa 240,00 € in meno in un anno.'
    );
  });

  it('elenca i mesi in perdita e indica il peggiore', () => {
    expect(advice(makeState(quarter([1100, 1250, 100])), 'riserva')).toBe(
      'Tieni una riserva di 250,00 € | In 2 mesi su 3 le spese hanno superato le entrate: gennaio-febbraio. Nel più difficile, febbraio, mancavano 250,00 €.'
    );
  });

  it('non propone limiti per colpa di un imprevisto', () => {
    const state = makeState(quarter([100, 100, 100]), { categories: [svago] });
    state.months['2030-02'].uscite.push(spesa('Svago', 800, { tipologia: 'X' }));
    expect(advice(state, 'limite-Svago')).toBeUndefined();
  });

  it('segnala un budget superato quasi sempre invece di proporne uno', () => {
    const state = makeState(quarter([160, 140, 100]), { categories: [{ ...svago, budgetMensile: 120 }] });
    expect(advice(state, 'limite-Svago')).toBeUndefined();
    expect(advice(state, 'budget-Svago')).toBe(
      'Rivedi il budget di Svago | Hai speso più del limite attuale di 120,00 € in 2 mesi su 3, in media di 30,00 €. Riduci la spesa oppure porta il limite alla tua media, 133,33 €.'
    );
  });

  it('calcola le spese fisse dell’anno dopo dalle scadenze vere', () => {
    const rec = (descrizione: string, importo: number, patch: Partial<RecurringItem> = {}): RecurringItem => ({
      id: descrizione, descrizione, importo, giornoTipico: 1, categoria: 'Casa', attiva: true, ...patch,
    });
    const state = makeState(quarter([100, 100, 100]), {
      recurring: [
        rec('Palestra', 20, { meseFine: '2031-03' }),
        rec('Polizza', 300, { frequenza: 'annuale', meseInizio: '2030-05' }),
        rec('In pausa', 99, { attiva: false }),
        rec('Fondo', 50, { categoria: 'Investimenti' }),
      ],
    });
    expect(advice(state, 'fisse')).toBe(
      'Controlla le spese fisse: 360,00 € già previsti nel 2031 | Sono 30,00 € al mese (3,0% delle entrate medie). La più pesante è Polizza, 300,00 € in un anno: parti da lì per capire se ti servono ancora tutte.'
    );
    // Per un anno lontano le ricorrenti di oggi non dicono nulla
    expect(advice(state, 'fisse', 2030, '2033-01')).toBeUndefined();
  });

  it('non scambia un investimento per un mese in perdita', () => {
    const state = makeState(quarter([100, 100, 100]));
    state.months['2030-02'].uscite.push(spesa('Investimenti', 5000));
    expect(advice(state, 'pareggio')).toBeUndefined();
    expect(advice(state, 'riserva')).toBeUndefined();
  });

  it('trasforma gli imprevisti in una quota mensile', () => {
    const state = makeState(quarter([100, 100, 100]));
    state.months['2030-01'].uscite.push(spesa('Auto', 200, { tipologia: 'X' }));
    state.months['2030-03'].uscite.push(spesa('Auto', 100, { tipologia: 'X' }));
    expect(advice(state, 'imprevisti')).toBe(
      'Metti via 100,00 € al mese per gli imprevisti | Ne hai avuti in 2 mesi su 3, per 300,00 € in tutto: con questa quota li avresti coperti.'
    );
  });

  it('propone quanto risparmiare in base al mese tipico', () => {
    expect(advice(makeState(quarter([700, 800, 100])), 'risparmio')).toBe(
      'Metti da parte 300,00 € appena arriva lo stipendio | In almeno metà dei mesi chiusi ti è rimasta questa cifra o di più. In un anno sarebbero 3.600,00 €.'
    );
  });

  it('avvisa se gli obiettivi chiedono più di quanto resta', () => {
    const state = makeState(quarter([700, 800, 100]), {
      goals: [{ id: 'g', nome: 'Viaggio', obiettivo: 5000, scadenza: '2031-11', versamenti: [] }],
    });
    expect(advice(state, 'obiettivi')).toBe(
      'Rivedi gli obiettivi di risparmio | Per rispettare le scadenze servono 500,00 € al mese, ma in un mese tipico te ne restano 300,00 €. Sposta una scadenza o riduci le uscite.'
    );
    expect(advice(state, 'risparmio')).toBeUndefined();
  });

  it('chiede di dividere Altro quando pesa troppo', () => {
    const state = makeState(quarter([300, 300, 300], 'Altro'));
    expect(advice(state, 'altro')).toContain('900,00 € (100,0% delle spese)');
  });
});

describe('anno da proporre', () => {
  it('propone l’anno prima finché quello nuovo non ha tre mesi chiusi', () => {
    const months = (state: FinanceState) => computeTimeline(state).orderedMonths;
    const state = makeState({ '2030-12': [100], '2031-01': [100], '2031-02': [100], '2031-03': [100] });
    expect(latestReviewYear(months(state), '2031-01')).toBe(2030);
    expect(latestReviewYear(months(state), '2031-03')).toBe(2030);
    expect(latestReviewYear(months(state), '2031-04')).toBe(2031);
    expect(latestReviewYear(months(makeState({ '2031-01': [100] })), '2031-01')).toBe(2031);
    expect(latestReviewYear(months(makeState({})), '2031-02')).toBeNull();
  });
});
