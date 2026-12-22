// Auto-generated from data/GESTIONE STIPENDIO.xlsx via scripts/extract-seed.mjs
import type { FinanceState } from '../types/finance';

export const INITIAL_FINANCE_STATE: FinanceState = {
  "version": 1,
  "settings": {
    "annoLavoro": 2026,
    "tassoAnnuoPercent": 2.25,
    "sogliaSpeseRilevanti": 25,
    "saldoInizialePrimoMese": 0,
    "mostraLiquiditaNetta": true,
    "autoGeneraRicorrenti": true
  },
  "categories": [
    {
      "id": "cat-benzina-0",
      "nome": "Benzina",
      "descrizione": "Carburante, rifornimenti auto e trasporti privati",
      "colore": "#f97316",
      "icona": "Fuel"
    },
    {
      "id": "cat-spesa-alimentari-1",
      "nome": "Spesa & Alimentari",
      "descrizione": "Supermercati, discount, spesa per la casa",
      "colore": "#10b981",
      "icona": "ShoppingCart"
    },
    {
      "id": "cat-trasporti-viaggi-2",
      "nome": "Trasporti & Viaggi",
      "descrizione": "Treni, corriere, autobus, biglietti viaggio",
      "colore": "#3b82f6",
      "icona": "Train"
    },
    {
      "id": "cat-uscite-tempo-libero-3",
      "nome": "Uscite & Tempo Libero",
      "descrizione": "Ristoranti, bar, pizzerie, cene e svago",
      "colore": "#ec4899",
      "icona": "Utensils"
    },
    {
      "id": "cat-abbonamenti-utenze-4",
      "nome": "Abbonamenti & Utenze",
      "descrizione": "Telefonia mobile, streaming, servizi online",
      "colore": "#8b5cf6",
      "icona": "Repeat"
    },
    {
      "id": "cat-shopping-articoli-personali-5",
      "nome": "Shopping & Articoli Personali",
      "descrizione": "Amazon, tecnologia, abbigliamento, accessori",
      "colore": "#f59e0b",
      "icona": "ShoppingBag"
    },
    {
      "id": "cat-guida-patente-6",
      "nome": "Guida & Patente",
      "descrizione": "Lezioni di guida, guide certificate ed esami patente",
      "colore": "#06b6d4",
      "icona": "Car"
    },
    {
      "id": "cat-investimenti-7",
      "nome": "Investimenti",
      "descrizione": "Versamenti in fondi, conti deposito e robo-advisor",
      "colore": "#14b8a6",
      "icona": "TrendingUp"
    },
    {
      "id": "cat-regali-8",
      "nome": "Regali",
      "descrizione": "Regali e ricorrenze per familiari e amici",
      "colore": "#f43f5e",
      "icona": "Gift"
    },
    {
      "id": "cat-famiglia-animali-9",
      "nome": "Famiglia & Animali",
      "descrizione": "Spese condivise in famiglia, animali domestici e cura",
      "colore": "#a855f7",
      "icona": "Heart"
    },
    {
      "id": "cat-salute-sport-10",
      "nome": "Salute & Sport",
      "descrizione": "Tiro con l'arco, visite mediche, certificati, palestra",
      "colore": "#22c55e",
      "icona": "Activity"
    },
    {
      "id": "cat-altro-11",
      "nome": "Altro",
      "descrizione": "Spese varie non classificate in altre categorie",
      "colore": "#64748b",
      "icona": "MoreHorizontal"
    }
  ],
  "keywordRules": [
    {
      "id": "kw-benzina-0",
      "keyword": "benzina",
      "categoria": "Benzina"
    },
    {
      "id": "kw-diesel-1",
      "keyword": "diesel",
      "categoria": "Benzina"
    },
    {
      "id": "kw-rifornimento-2",
      "keyword": "rifornimento",
      "categoria": "Benzina"
    },
    {
      "id": "kw-carburante-3",
      "keyword": "carburante",
      "categoria": "Benzina"
    },
    {
      "id": "kw-distributore-4",
      "keyword": "distributore",
      "categoria": "Benzina"
    },
    {
      "id": "kw-gpl-5",
      "keyword": "gpl",
      "categoria": "Benzina"
    },
    {
      "id": "kw-metano-6",
      "keyword": "metano",
      "categoria": "Benzina"
    },
    {
      "id": "kw-lidl-7",
      "keyword": "lidl",
      "categoria": "Spesa & Alimentari"
    },
    {
      "id": "kw-spesa-8",
      "keyword": "spesa",
      "categoria": "Spesa & Alimentari"
    },
    {
      "id": "kw-todis-9",
      "keyword": "todis",
      "categoria": "Spesa & Alimentari"
    },
    {
      "id": "kw-famila-10",
      "keyword": "famila",
      "categoria": "Spesa & Alimentari"
    },
    {
      "id": "kw-conad-11",
      "keyword": "conad",
      "categoria": "Spesa & Alimentari"
    },
    {
      "id": "kw-in-s-mercato-12",
      "keyword": "in's mercato",
      "categoria": "Spesa & Alimentari"
    },
    {
      "id": "kw-eurospin-13",
      "keyword": "eurospin",
      "categoria": "Spesa & Alimentari"
    },
    {
      "id": "kw-coop-14",
      "keyword": "coop",
      "categoria": "Spesa & Alimentari"
    },
    {
      "id": "kw-tedi-15",
      "keyword": "tedi",
      "categoria": "Shopping & Articoli Personali"
    },
    {
      "id": "kw-treni-16",
      "keyword": "treni",
      "categoria": "Trasporti & Viaggi"
    },
    {
      "id": "kw-treno-17",
      "keyword": "treno",
      "categoria": "Trasporti & Viaggi"
    },
    {
      "id": "kw-trenitalia-18",
      "keyword": "trenitalia",
      "categoria": "Trasporti & Viaggi"
    },
    {
      "id": "kw-viaggio-19",
      "keyword": "viaggio",
      "categoria": "Trasporti & Viaggi"
    },
    {
      "id": "kw-biglietti-20",
      "keyword": "biglietti",
      "categoria": "Trasporti & Viaggi"
    },
    {
      "id": "kw-corriera-21",
      "keyword": "corriera",
      "categoria": "Trasporti & Viaggi"
    },
    {
      "id": "kw-pullman-22",
      "keyword": "pullman",
      "categoria": "Trasporti & Viaggi"
    },
    {
      "id": "kw-padova-23",
      "keyword": "padova",
      "categoria": "Trasporti & Viaggi"
    },
    {
      "id": "kw-taranto-24",
      "keyword": "taranto",
      "categoria": "Trasporti & Viaggi"
    },
    {
      "id": "kw-iliad-25",
      "keyword": "iliad",
      "categoria": "Abbonamenti & Utenze"
    },
    {
      "id": "kw-netflix-26",
      "keyword": "netflix",
      "categoria": "Abbonamenti & Utenze"
    },
    {
      "id": "kw-spotify-27",
      "keyword": "spotify",
      "categoria": "Abbonamenti & Utenze"
    },
    {
      "id": "kw-wind-28",
      "keyword": "wind",
      "categoria": "Abbonamenti & Utenze"
    },
    {
      "id": "kw-revolout-29",
      "keyword": "revolout",
      "categoria": "Abbonamenti & Utenze"
    },
    {
      "id": "kw-revolut-30",
      "keyword": "revolut",
      "categoria": "Abbonamenti & Utenze"
    },
    {
      "id": "kw-gemini-31",
      "keyword": "gemini",
      "categoria": "Abbonamenti & Utenze"
    },
    {
      "id": "kw-cena-32",
      "keyword": "cena",
      "categoria": "Uscite & Tempo Libero"
    },
    {
      "id": "kw-pranzo-33",
      "keyword": "pranzo",
      "categoria": "Uscite & Tempo Libero"
    },
    {
      "id": "kw-ristorante-34",
      "keyword": "ristorante",
      "categoria": "Uscite & Tempo Libero"
    },
    {
      "id": "kw-pizzeria-35",
      "keyword": "pizzeria",
      "categoria": "Uscite & Tempo Libero"
    },
    {
      "id": "kw-aperitivo-36",
      "keyword": "aperitivo",
      "categoria": "Uscite & Tempo Libero"
    },
    {
      "id": "kw-amazon-37",
      "keyword": "amazon",
      "categoria": "Shopping & Articoli Personali"
    },
    {
      "id": "kw-smartwatch-38",
      "keyword": "smartwatch",
      "categoria": "Shopping & Articoli Personali"
    },
    {
      "id": "kw-cuffie-39",
      "keyword": "cuffie",
      "categoria": "Shopping & Articoli Personali"
    },
    {
      "id": "kw-g2a-40",
      "keyword": "g2a",
      "categoria": "Shopping & Articoli Personali"
    },
    {
      "id": "kw-chiavetta-41",
      "keyword": "chiavetta",
      "categoria": "Shopping & Articoli Personali"
    },
    {
      "id": "kw-guida-42",
      "keyword": "guida",
      "categoria": "Guida & Patente"
    },
    {
      "id": "kw-esame-43",
      "keyword": "esame",
      "categoria": "Guida & Patente"
    },
    {
      "id": "kw-patente-44",
      "keyword": "patente",
      "categoria": "Guida & Patente"
    },
    {
      "id": "kw-investimento-45",
      "keyword": "investimento",
      "categoria": "Investimenti"
    },
    {
      "id": "kw-investimenti-46",
      "keyword": "investimenti",
      "categoria": "Investimenti"
    },
    {
      "id": "kw-bilanciamento-47",
      "keyword": "bilanciamento",
      "categoria": "Investimenti"
    },
    {
      "id": "kw-regalo-48",
      "keyword": "regalo",
      "categoria": "Regali"
    },
    {
      "id": "kw-gioiello-49",
      "keyword": "gioiello",
      "categoria": "Regali"
    },
    {
      "id": "kw-rosa-dei-venti-50",
      "keyword": "rosa dei venti",
      "categoria": "Regali"
    },
    {
      "id": "kw-arcieri-51",
      "keyword": "arcieri",
      "categoria": "Salute & Sport"
    },
    {
      "id": "kw-medico-52",
      "keyword": "medico",
      "categoria": "Salute & Sport"
    },
    {
      "id": "kw-sportivo-53",
      "keyword": "sportivo",
      "categoria": "Salute & Sport"
    },
    {
      "id": "kw-palestra-54",
      "keyword": "palestra",
      "categoria": "Salute & Sport"
    },
    {
      "id": "kw-kaisa-55",
      "keyword": "kaisa",
      "categoria": "Famiglia & Animali"
    },
    {
      "id": "kw-axolot-56",
      "keyword": "axolot",
      "categoria": "Famiglia & Animali"
    },
    {
      "id": "kw-papa-57",
      "keyword": "papà",
      "categoria": "Famiglia & Animali"
    },
    {
      "id": "kw-mamma-58",
      "keyword": "mamma",
      "categoria": "Famiglia & Animali"
    },
    {
      "id": "kw-carmela-59",
      "keyword": "carmela",
      "categoria": "Famiglia & Animali"
    }
  ],
  "months": {
    "2026-06": {
      "monthKey": "2026-06",
      "year": 2026,
      "month": 6,
      "bustaPaga": 817,
      "paghetta": 200,
      "altreEntrate": [],
      "uscite": [
        {
          "id": "exp-2026-06-14",
          "data": "2026-06-08",
          "descrizione": "Papà",
          "importo": 10,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-06-15",
          "data": "2026-06-10",
          "descrizione": "Spazzola Kaisa",
          "importo": 25,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-06-16",
          "data": "2026-06-10",
          "descrizione": "Cibo Kaisa",
          "importo": 16,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-06-17",
          "data": "2026-06-10",
          "descrizione": "Investimento",
          "importo": 123.97,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": true
        },
        {
          "id": "exp-2026-06-18",
          "data": "2026-06-10",
          "descrizione": "Viaggio",
          "importo": 50,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-viaggio-6"
        },
        {
          "id": "exp-2026-06-19",
          "data": "2026-06-11",
          "descrizione": "Netflix",
          "importo": 7,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-netflix-2"
        },
        {
          "id": "exp-2026-06-20",
          "data": "2026-06-13",
          "descrizione": "Spesa preparazione esame",
          "importo": 18.93,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-06-21",
          "data": "2026-06-16",
          "descrizione": "Revolut",
          "importo": 6,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-revolut-3"
        },
        {
          "id": "exp-2026-06-22",
          "data": "2026-06-16",
          "descrizione": "Smartwatch",
          "importo": 77,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-06-23",
          "data": "2026-06-17",
          "descrizione": "Lezione di guida",
          "importo": 100,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-06-24",
          "data": "2026-06-17",
          "descrizione": "Esame di guida",
          "importo": 150,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-06-25",
          "data": "2026-06-18",
          "descrizione": "Padova",
          "importo": 28,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-06-26",
          "data": "2026-06-18",
          "descrizione": "Bus Padova",
          "importo": 6.8,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-06-27",
          "data": "2026-06-18",
          "descrizione": "Biglietto MOM",
          "importo": 3.8,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-06-28",
          "data": "2026-06-18",
          "descrizione": "Delfi shop",
          "importo": 7,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-06-29",
          "data": "2026-06-18",
          "descrizione": "Cena pre-esame",
          "importo": 9.3,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-06-30",
          "data": "2026-06-18",
          "descrizione": "Bibite",
          "importo": 4.05,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-06-31",
          "data": "2026-06-19",
          "descrizione": "Burritos",
          "importo": 7,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-06-32",
          "data": "2026-06-19",
          "descrizione": "Miscellanous",
          "importo": 30,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-06-33",
          "data": "2026-06-20",
          "descrizione": "Pranzo/cena famiglia",
          "importo": 45,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-06-34",
          "data": "2026-06-22",
          "descrizione": "Domanda di laurea",
          "importo": 16,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-06-35",
          "data": "2026-06-22",
          "descrizione": "Regalo Giorgia",
          "importo": 6,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-06-36",
          "data": "2026-06-25",
          "descrizione": "Cambio Telefonia Giorgia",
          "importo": 10,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-06-37",
          "data": "2026-06-26",
          "descrizione": "Iliad (Numero 1)",
          "importo": 10,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-iliad-numero-1-0"
        },
        {
          "id": "exp-2026-06-38",
          "data": "2026-06-26",
          "descrizione": "Pulizia cani",
          "importo": 13.49,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-06-39",
          "data": "2026-06-26",
          "descrizione": "Biglietti tram",
          "importo": 5.1,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-06-40",
          "data": "2026-06-26",
          "descrizione": "Ins",
          "importo": 6,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-06-41",
          "data": "2026-06-27",
          "descrizione": "Laurea Alexandra",
          "importo": 10,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-06-42",
          "data": "2026-06-27",
          "descrizione": "Pasticceria",
          "importo": 7,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-06-43",
          "data": "2026-06-27",
          "descrizione": "Scarpe Carmela",
          "importo": 20,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-06-44",
          "data": "2026-06-28",
          "descrizione": "Granite",
          "importo": 7,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-06-45",
          "data": "2026-06-29",
          "descrizione": "Biglietto tram",
          "importo": 1.7,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-06-46",
          "data": "2026-06-30",
          "descrizione": "Wind Giorgia",
          "importo": 5,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-wind-giorgia-7"
        },
        {
          "id": "exp-2026-06-47",
          "data": "2026-07-03",
          "descrizione": "Spotify",
          "importo": 3,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-spotify-4"
        },
        {
          "id": "exp-2026-06-48",
          "data": "2026-07-03",
          "descrizione": "Iliad (Numero 3)",
          "importo": 22,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-iliad-numero-3-1"
        }
      ],
      "ricorrentiGenerati": true
    },
    "2026-07": {
      "monthKey": "2026-07",
      "year": 2026,
      "month": 7,
      "bustaPaga": 822,
      "paghetta": 200,
      "altreEntrate": [],
      "uscite": [
        {
          "id": "exp-2026-07-14",
          "data": "2026-06-30",
          "descrizione": "Investimento",
          "importo": 151.44,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": true
        },
        {
          "id": "exp-2026-07-15",
          "data": "2026-06-30",
          "descrizione": "Esame Guida (Robo advisor)",
          "importo": 150,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-07-16",
          "data": "2026-06-30",
          "descrizione": "Regalo Mamma (Robo advisor)",
          "importo": 50,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-07-17",
          "data": "2026-07-02",
          "descrizione": "Spesa",
          "importo": 25.67,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-07-18",
          "data": "2026-07-05",
          "descrizione": "Regalo padre carmela",
          "importo": 9.49,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-07-19",
          "data": "2026-07-05",
          "descrizione": "Regalo madre carmela",
          "importo": 30,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-07-20",
          "data": "2026-07-06",
          "descrizione": "Plague Inc.",
          "importo": 8.9,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-07-21",
          "data": "2026-07-07",
          "descrizione": "Spesa",
          "importo": 17.85,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-07-22",
          "data": "2026-07-08",
          "descrizione": "Spesa",
          "importo": 15.51,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-07-23",
          "data": "2026-07-10",
          "descrizione": "Viaggio",
          "importo": 50,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-viaggio-6"
        },
        {
          "id": "exp-2026-07-24",
          "data": "2026-07-10",
          "descrizione": "Treni con carmela",
          "importo": 30,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-treni-con-carmela-5"
        },
        {
          "id": "exp-2026-07-25",
          "data": "2026-07-11",
          "descrizione": "Netflix",
          "importo": 7,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-netflix-2"
        },
        {
          "id": "exp-2026-07-26",
          "data": "2026-07-11",
          "descrizione": "Fiori Carmela",
          "importo": 20,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-07-27",
          "data": "2026-07-11",
          "descrizione": "Corriera",
          "importo": 7.6,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-07-28",
          "data": "2026-07-11",
          "descrizione": "Famila",
          "importo": 16,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-07-29",
          "data": "2026-07-12",
          "descrizione": "Bar colazione",
          "importo": 13.4,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-07-30",
          "data": "2026-07-12",
          "descrizione": "Famila",
          "importo": 5.9,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-07-31",
          "data": "2026-07-12",
          "descrizione": "Treni con Carmela",
          "importo": 30,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-07-32",
          "data": "2026-07-12",
          "descrizione": "Gelato",
          "importo": 7.2,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-07-33",
          "data": "2026-07-13",
          "descrizione": "Regalo Giorgia",
          "importo": 25,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-07-34",
          "data": "2026-07-14",
          "descrizione": "Pizze",
          "importo": 18,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-07-35",
          "data": "2026-07-14",
          "descrizione": "Gardaland Pranzo",
          "importo": 13.9,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-07-36",
          "data": "2026-07-14",
          "descrizione": "Chiavetta Amazon",
          "importo": 34.21,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-07-37",
          "data": "2026-07-15",
          "descrizione": "Lidl",
          "importo": 9.06,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-07-38",
          "data": "2026-07-16",
          "descrizione": "Revolut",
          "importo": 6,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-revolut-3"
        },
        {
          "id": "exp-2026-07-39",
          "data": "2026-07-19",
          "descrizione": "Salsa",
          "importo": 2.95,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-07-40",
          "data": "2026-07-20",
          "descrizione": "Regalo Anna",
          "importo": 10,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-07-41",
          "data": "2026-07-21",
          "descrizione": "Lidl",
          "importo": 18.86,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-07-42",
          "data": "2026-07-21",
          "descrizione": "Amazon",
          "importo": 27.89,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-07-43",
          "data": "2026-07-22",
          "descrizione": "Glovo",
          "importo": 11.35,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-07-44",
          "data": "2026-07-24",
          "descrizione": "Pepco",
          "importo": 7.7,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-07-45",
          "data": "2026-07-25",
          "descrizione": "",
          "importo": 30.09,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-07-46",
          "data": "2026-07-26",
          "descrizione": "Iliad (Numero 1)",
          "importo": 10,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-iliad-numero-1-0"
        },
        {
          "id": "exp-2026-07-47",
          "data": "2026-07-26",
          "descrizione": "",
          "importo": 49.11,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-07-48",
          "data": "2026-07-27",
          "descrizione": "Trenitalia",
          "importo": 7.9,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-07-49",
          "data": "2026-07-29",
          "descrizione": "Biglietto odissea",
          "importo": 12.27,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-07-50",
          "data": "2026-07-30",
          "descrizione": "Wind Giorgia",
          "importo": 5,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-wind-giorgia-7"
        },
        {
          "id": "exp-2026-07-51",
          "data": "2026-07-31",
          "descrizione": "",
          "importo": 26.77,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-07-52",
          "data": "2026-08-02",
          "descrizione": "Trenitalia",
          "importo": 17.4,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-07-53",
          "data": "2026-08-03",
          "descrizione": "Spotify",
          "importo": 3,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-spotify-4"
        },
        {
          "id": "exp-2026-07-54",
          "data": "2026-08-03",
          "descrizione": "Iliad (Numero 3)",
          "importo": 22,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-iliad-numero-3-1"
        },
        {
          "id": "exp-2026-07-55",
          "data": "2026-08-03",
          "descrizione": "",
          "importo": 102,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-07-56",
          "data": "2026-08-06",
          "descrizione": "Spese",
          "importo": 28.9,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        }
      ],
      "ricorrentiGenerati": true
    },
    "2026-08": {
      "monthKey": "2026-08",
      "year": 2026,
      "month": 8,
      "bustaPaga": 981,
      "paghetta": 200,
      "altreEntrate": [],
      "uscite": [
        {
          "id": "exp-2026-08-14",
          "data": "2026-08-08",
          "descrizione": "Lezioni Guida",
          "importo": 150,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-08-15",
          "data": "2026-08-08",
          "descrizione": "Chiavetta bluetooth",
          "importo": 6.99,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-08-16",
          "data": "2026-08-08",
          "descrizione": "Regalo mamma",
          "importo": 35,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-08-17",
          "data": "2026-08-08",
          "descrizione": "Cena Berti",
          "importo": 10,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-08-18",
          "data": "2026-08-10",
          "descrizione": "Viaggio",
          "importo": 50,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-viaggio-6"
        },
        {
          "id": "exp-2026-08-19",
          "data": "2026-08-10",
          "descrizione": "Treni con carmela",
          "importo": 30,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-treni-con-carmela-5"
        },
        {
          "id": "exp-2026-08-20",
          "data": "2026-08-10",
          "descrizione": "Investimenti",
          "importo": 100,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": true
        },
        {
          "id": "exp-2026-08-21",
          "data": "2026-08-10",
          "descrizione": "Regalo papà",
          "importo": 30,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-08-22",
          "data": "2026-08-10",
          "descrizione": "Carmela",
          "importo": 15.55,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-08-23",
          "data": "2026-08-11",
          "descrizione": "Netflix",
          "importo": 7,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-netflix-2"
        },
        {
          "id": "exp-2026-08-24",
          "data": "2026-08-11",
          "descrizione": "Ritorno amazon",
          "importo": -20,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-08-25",
          "data": "2026-08-12",
          "descrizione": "Bomboletta aria compressa",
          "importo": 4.69,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-08-26",
          "data": "2026-08-12",
          "descrizione": "Lidl",
          "importo": 18.73,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-08-27",
          "data": "2026-08-13",
          "descrizione": "Regalo Steam",
          "importo": 11.19,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-08-28",
          "data": "2026-08-13",
          "descrizione": "Filtro Axolot",
          "importo": 52.254,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-08-29",
          "data": "2026-08-14",
          "descrizione": "Venerdi sera",
          "importo": 24.5,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-08-30",
          "data": "2026-08-14",
          "descrizione": "Bonus papa",
          "importo": -8,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-08-31",
          "data": "2026-08-15",
          "descrizione": "Bevande Ferragosto",
          "importo": 16.45,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-08-32",
          "data": "2026-08-16",
          "descrizione": "Revolut",
          "importo": 6,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-revolut-3"
        },
        {
          "id": "exp-2026-08-33",
          "data": "2026-08-18",
          "descrizione": "Caricatore",
          "importo": 17.99,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-08-34",
          "data": "2026-08-20",
          "descrizione": "Cuffie",
          "importo": 36.45,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-08-35",
          "data": "2026-08-20",
          "descrizione": "Spesa",
          "importo": 19.75,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-08-36",
          "data": "2026-08-20",
          "descrizione": "Vestiti",
          "importo": 15,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-08-37",
          "data": "2026-08-26",
          "descrizione": "Iliad (Numero 1)",
          "importo": 10,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-iliad-numero-1-0"
        },
        {
          "id": "exp-2026-08-38",
          "data": "2026-08-27",
          "descrizione": "Biglietti taranto",
          "importo": 67.8,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-08-39",
          "data": "2026-08-28",
          "descrizione": "Gemini",
          "importo": 1.27,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-08-40",
          "data": "2026-08-29",
          "descrizione": "Cibo Papà",
          "importo": 41,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-08-41",
          "data": "2026-08-30",
          "descrizione": "Wind Giorgia",
          "importo": 5,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-wind-giorgia-7"
        },
        {
          "id": "exp-2026-08-42",
          "data": "2026-09-02",
          "descrizione": "Trenitalia carmela",
          "importo": 4.9,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-08-43",
          "data": "2026-09-03",
          "descrizione": "Spotify",
          "importo": 3,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-spotify-4"
        },
        {
          "id": "exp-2026-08-44",
          "data": "2026-09-03",
          "descrizione": "Iliad (Numero 3)",
          "importo": 22,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-iliad-numero-3-1"
        }
      ],
      "ricorrentiGenerati": true
    },
    "2026-09": {
      "monthKey": "2026-09",
      "year": 2026,
      "month": 9,
      "bustaPaga": 823,
      "paghetta": 200,
      "altreEntrate": [],
      "uscite": [
        {
          "id": "exp-2026-09-14",
          "data": "2026-09-02",
          "descrizione": "Ricarica nonna",
          "importo": 10,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-09-15",
          "data": "2026-09-03",
          "descrizione": "Mercatopoli",
          "importo": 23.95,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-09-16",
          "data": "2026-09-03",
          "descrizione": "Regalo Enea",
          "importo": 36.83,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-09-17",
          "data": "2026-09-04",
          "descrizione": "G2A",
          "importo": 44.34,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-09-18",
          "data": "2026-09-05",
          "descrizione": "Tedi",
          "importo": 28.1,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-09-19",
          "data": "2026-09-05",
          "descrizione": "Colazione offerta",
          "importo": 18.2,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-09-20",
          "data": "2026-09-06",
          "descrizione": "Maglietta",
          "importo": 3.99,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-09-21",
          "data": "2026-09-06",
          "descrizione": "Conad",
          "importo": 12,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-09-22",
          "data": "2026-09-07",
          "descrizione": "Amazon + cover carmela",
          "importo": 19.98,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-09-23",
          "data": "2026-09-07",
          "descrizione": "Todis",
          "importo": 32,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-09-24",
          "data": "2026-09-08",
          "descrizione": "Investimento",
          "importo": 48.12,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": true
        },
        {
          "id": "exp-2026-09-25",
          "data": "2026-09-10",
          "descrizione": "Viaggio",
          "importo": 50,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-viaggio-6"
        },
        {
          "id": "exp-2026-09-26",
          "data": "2026-09-10",
          "descrizione": "Treni con carmela",
          "importo": 30,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-treni-con-carmela-5"
        },
        {
          "id": "exp-2026-09-27",
          "data": "2026-09-10",
          "descrizione": "lidl",
          "importo": 19.12,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-09-28",
          "data": "2026-09-11",
          "descrizione": "Netflix",
          "importo": 7,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-netflix-2"
        },
        {
          "id": "exp-2026-09-29",
          "data": "2026-09-14",
          "descrizione": "Tappetino",
          "importo": 3.99,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-09-30",
          "data": "2026-09-14",
          "descrizione": "Mouse Vinted",
          "importo": 9.92,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-09-31",
          "data": "2026-09-16",
          "descrizione": "Revolut",
          "importo": 6,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-revolut-3"
        },
        {
          "id": "exp-2026-09-32",
          "data": "2026-09-16",
          "descrizione": "Tastiera Vinted",
          "importo": 16.64,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-09-33",
          "data": "2026-09-16",
          "descrizione": "Trenitalia",
          "importo": 15.8,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-09-34",
          "data": "2026-09-19",
          "descrizione": "Caddys",
          "importo": 9.03,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-09-35",
          "data": "2026-09-20",
          "descrizione": "Cena famiglia Carmela",
          "importo": 91.49,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-09-36",
          "data": "2026-09-24",
          "descrizione": "Bollo laurea",
          "importo": 16,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-09-37",
          "data": "2026-09-25",
          "descrizione": "Gioiello Carmela",
          "importo": 40,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-09-38",
          "data": "2026-09-26",
          "descrizione": "Iliad (Numero 1)",
          "importo": 10,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-iliad-numero-1-0"
        },
        {
          "id": "exp-2026-09-39",
          "data": "2026-09-27",
          "descrizione": "Instant gaming",
          "importo": 9.54,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-09-40",
          "data": "2026-09-28",
          "descrizione": "Lidl",
          "importo": 62.05,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-09-41",
          "data": "2026-09-29",
          "descrizione": "Clari",
          "importo": 16.5,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-09-42",
          "data": "2026-09-30",
          "descrizione": "Wind Giorgia",
          "importo": 5,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-wind-giorgia-7"
        },
        {
          "id": "exp-2026-09-43",
          "data": "2026-10-03",
          "descrizione": "Spotify",
          "importo": 3,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-spotify-4"
        },
        {
          "id": "exp-2026-09-44",
          "data": "2026-10-03",
          "descrizione": "Iliad (Numero 3)",
          "importo": 22,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-iliad-numero-3-1"
        },
        {
          "id": "exp-2026-09-45",
          "data": null,
          "descrizione": "Bilanciamento",
          "importo": 200,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": true
        }
      ],
      "ricorrentiGenerati": true
    },
    "2026-10": {
      "monthKey": "2026-10",
      "year": 2026,
      "month": 10,
      "bustaPaga": 822,
      "paghetta": 60,
      "altreEntrate": [],
      "uscite": [
        {
          "id": "exp-2026-10-14",
          "data": "2026-10-01",
          "descrizione": "Arcieri del castello",
          "importo": 170,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-10-15",
          "data": "2026-10-01",
          "descrizione": "Piadineria",
          "importo": 19.4,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-10-16",
          "data": "2026-10-01",
          "descrizione": "Amazon Mirta",
          "importo": 150,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-10-17",
          "data": "2026-10-03",
          "descrizione": "Spesa",
          "importo": 20,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-10-18",
          "data": "2026-10-07",
          "descrizione": "Gelato",
          "importo": 7.2,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-10-19",
          "data": "2026-10-07",
          "descrizione": "Amazon",
          "importo": 16.75,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-10-20",
          "data": "2026-10-07",
          "descrizione": "Certificato medico sportivo",
          "importo": 40,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-10-21",
          "data": "2026-10-09",
          "descrizione": "Amazon",
          "importo": 13.16,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-10-22",
          "data": "2026-10-09",
          "descrizione": "Rosa dei venti",
          "importo": 36,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-10-23",
          "data": "2026-10-10",
          "descrizione": "Viaggio",
          "importo": 50,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-viaggio-6"
        },
        {
          "id": "exp-2026-10-24",
          "data": "2026-10-10",
          "descrizione": "Treni con carmela",
          "importo": 30,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-treni-con-carmela-5"
        },
        {
          "id": "exp-2026-10-25",
          "data": "2026-10-10",
          "descrizione": "Benzina",
          "importo": 44.29,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-10-26",
          "data": "2026-10-10",
          "descrizione": "Lidl",
          "importo": 15.28,
          "tipologia": "X",
          "catManuale": null,
          "isInvestimento": false
        },
        {
          "id": "exp-2026-10-27",
          "data": "2026-10-11",
          "descrizione": "Netflix",
          "importo": 7,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-netflix-2"
        },
        {
          "id": "exp-2026-10-28",
          "data": "2026-10-16",
          "descrizione": "Revolut",
          "importo": 6,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-revolut-3"
        },
        {
          "id": "exp-2026-10-29",
          "data": "2026-10-26",
          "descrizione": "Iliad (Numero 1)",
          "importo": 10,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-iliad-numero-1-0"
        },
        {
          "id": "exp-2026-10-30",
          "data": "2026-10-30",
          "descrizione": "Wind Giorgia",
          "importo": 5,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-wind-giorgia-7"
        },
        {
          "id": "exp-2026-10-31",
          "data": "2026-11-03",
          "descrizione": "Spotify",
          "importo": 3,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-spotify-4"
        },
        {
          "id": "exp-2026-10-32",
          "data": "2026-11-03",
          "descrizione": "Iliad (Numero 3)",
          "importo": 22,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-iliad-numero-3-1"
        }
      ],
      "ricorrentiGenerati": true
    },
    "2026-11": {
      "monthKey": "2026-11",
      "year": 2026,
      "month": 11,
      "bustaPaga": 0,
      "paghetta": 0,
      "altreEntrate": [],
      "uscite": [
        {
          "id": "exp-2026-11-14",
          "data": "2026-11-10",
          "descrizione": "Viaggio",
          "importo": 50,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-viaggio-6"
        },
        {
          "id": "exp-2026-11-15",
          "data": "2026-11-10",
          "descrizione": "Treni con carmela",
          "importo": 30,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-treni-con-carmela-5"
        },
        {
          "id": "exp-2026-11-16",
          "data": "2026-11-11",
          "descrizione": "Netflix",
          "importo": 7,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-netflix-2"
        },
        {
          "id": "exp-2026-11-17",
          "data": "2026-11-16",
          "descrizione": "Revolut",
          "importo": 6,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-revolut-3"
        },
        {
          "id": "exp-2026-11-18",
          "data": "2026-11-26",
          "descrizione": "Iliad (Numero 1)",
          "importo": 10,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-iliad-numero-1-0"
        },
        {
          "id": "exp-2026-11-19",
          "data": "2026-11-30",
          "descrizione": "Wind Giorgia",
          "importo": 5,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-wind-giorgia-7"
        },
        {
          "id": "exp-2026-11-20",
          "data": "2026-12-03",
          "descrizione": "Spotify",
          "importo": 3,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-spotify-4"
        },
        {
          "id": "exp-2026-11-21",
          "data": "2026-12-03",
          "descrizione": "Iliad (Numero 3)",
          "importo": 22,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-iliad-numero-3-1"
        }
      ],
      "ricorrentiGenerati": true
    },
    "2026-12": {
      "monthKey": "2026-12",
      "year": 2026,
      "month": 12,
      "bustaPaga": 1302,
      "paghetta": 0,
      "altreEntrate": [],
      "uscite": [
        {
          "id": "exp-2026-12-14",
          "data": "2026-12-10",
          "descrizione": "Viaggio",
          "importo": 50,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-viaggio-6"
        },
        {
          "id": "exp-2026-12-15",
          "data": "2026-12-10",
          "descrizione": "Treni con carmela",
          "importo": 30,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-treni-con-carmela-5"
        },
        {
          "id": "exp-2026-12-16",
          "data": "2026-12-11",
          "descrizione": "Netflix",
          "importo": 7,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-netflix-2"
        },
        {
          "id": "exp-2026-12-17",
          "data": "2026-12-16",
          "descrizione": "Revolut",
          "importo": 6,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-revolut-3"
        },
        {
          "id": "exp-2026-12-18",
          "data": "2026-12-26",
          "descrizione": "Iliad (Numero 1)",
          "importo": 10,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-iliad-numero-1-0"
        },
        {
          "id": "exp-2026-12-19",
          "data": "2026-12-30",
          "descrizione": "Wind Giorgia",
          "importo": 5,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-wind-giorgia-7"
        },
        {
          "id": "exp-2026-12-20",
          "data": "2027-01-03",
          "descrizione": "Spotify",
          "importo": 3,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-spotify-4"
        },
        {
          "id": "exp-2026-12-21",
          "data": "2027-01-03",
          "descrizione": "Iliad (Numero 3)",
          "importo": 22,
          "tipologia": "SI",
          "catManuale": null,
          "isInvestimento": false,
          "recurringId": "rec-iliad-numero-3-1"
        },
        {
          "id": "exp-2026-12-22",
          "data": "2026-12-01",
          "descrizione": "Benzina",
          "importo": 40,
          "tipologia": "ORDINARIA",
          "catManuale": null,
          "isInvestimento": false
        }
      ],
      "ricorrentiGenerati": true
    }
  },
  "recurring": [
    {
      "id": "rec-iliad-numero-1-0",
      "descrizione": "Iliad (Numero 1)",
      "importo": 10,
      "giornoTipico": 26,
      "categoria": "Abbonamenti & Utenze",
      "attiva": true
    },
    {
      "id": "rec-iliad-numero-3-1",
      "descrizione": "Iliad (Numero 3)",
      "importo": 22,
      "giornoTipico": 3,
      "categoria": "Abbonamenti & Utenze",
      "attiva": true
    },
    {
      "id": "rec-netflix-2",
      "descrizione": "Netflix",
      "importo": 7,
      "giornoTipico": 11,
      "categoria": "Abbonamenti & Utenze",
      "attiva": true
    },
    {
      "id": "rec-revolut-3",
      "descrizione": "Revolut",
      "importo": 6,
      "giornoTipico": 16,
      "categoria": "Abbonamenti & Utenze",
      "attiva": true
    },
    {
      "id": "rec-spotify-4",
      "descrizione": "Spotify",
      "importo": 3,
      "giornoTipico": 3,
      "categoria": "Abbonamenti & Utenze",
      "attiva": true
    },
    {
      "id": "rec-treni-con-carmela-5",
      "descrizione": "Treni con Carmela",
      "importo": 30,
      "giornoTipico": 10,
      "categoria": "Trasporti & Viaggi",
      "attiva": true
    },
    {
      "id": "rec-viaggio-6",
      "descrizione": "Viaggio",
      "importo": 50,
      "giornoTipico": 10,
      "categoria": "Trasporti & Viaggi",
      "attiva": true
    },
    {
      "id": "rec-wind-giorgia-7",
      "descrizione": "Wind Giorgia",
      "importo": 5,
      "giornoTipico": 30,
      "categoria": "Abbonamenti & Utenze",
      "attiva": true
    }
  ],
  "debts": [
    {
      "id": "deb-carmela-0",
      "voce": "CARMELA",
      "importo": 45.95,
      "stato": "Da verificare",
      "note": "",
      "data": null
    },
    {
      "id": "deb-spesa-1",
      "voce": "SPESA",
      "importo": 6.85,
      "stato": "Da verificare",
      "note": "",
      "data": null
    },
    {
      "id": "deb-tedi-2",
      "voce": "TEDI",
      "importo": 21.1,
      "stato": "Da verificare",
      "note": "",
      "data": null
    },
    {
      "id": "deb-action-3",
      "voce": "ACTION",
      "importo": 18,
      "stato": "Da verificare",
      "note": "",
      "data": null
    },
    {
      "id": "deb-papa-4",
      "voce": "PAPA'",
      "importo": 175,
      "stato": "Da verificare",
      "note": "",
      "data": null
    },
    {
      "id": "deb-coco-5",
      "voce": "COCO",
      "importo": 70,
      "stato": "Da verificare",
      "note": "",
      "data": null
    },
    {
      "id": "deb-cena-mamma-6",
      "voce": "CENA MAMMA",
      "importo": 15,
      "stato": "Da verificare",
      "note": "",
      "data": null
    },
    {
      "id": "deb-pranzo-famiglia-carmela-7",
      "voce": "PRANZO FAMIGLIA CARMELA",
      "importo": 90,
      "stato": "Da verificare",
      "note": "",
      "data": null
    }
  ]
};
