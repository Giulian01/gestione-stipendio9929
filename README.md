# Gestione Stipendio (PWA)

App installabile (Android, iOS, desktop) per tracciare entrate, spese, categorie, ricorrenti, investimenti e debiti. I dati vengono salvati in `localStorage` e funzionano offline.

## Stack
React + Vite + TypeScript, Tailwind CSS v4, Recharts, Lucide, SheetJS (`xlsx`), `vite-plugin-pwa`.

## Script
| Comando | Descrizione |
| --- | --- |
| `npm run dev` | Server di sviluppo (http://127.0.0.1:5173) |
| `npm run extract-seed` | Rigenera `src/data/initialSeed.ts` da `data/GESTIONE STIPENDIO.xlsx` |
| `npm run build` | Controllo TypeScript + build di produzione + service worker |
| `npm run preview` | Anteprima della build |
| `npm test` | Test automatici dei calcoli (saldi, ricorrenti, debiti) con dati inventati |

## Deploy su Vercel
1. Pubblica il repository su GitHub, poi su [vercel.com/new](https://vercel.com/new) importalo: il preset **Vite** viene rilevato da `vercel.json`.
2. In alternativa da CLI: `npx vercel --prod`.
3. `vercel.json` gestisce il fallback SPA su `index.html`, la cache immutabile di `/assets` e il non-caching di `sw.js` e `manifest.webmanifest`.

Requisiti: Node.js >= 20.19.

## Promemoria
Le spese fisse in scadenza e lo stipendio in ritardo compaiono nella Home e, se attivate in Impostazioni > Avvisi, come notifiche. Non c'è un server: l'app prepara il piano degli avvisi (`src/utils/reminders.ts`) e il service worker (`public/promemoria-sw.js`) lo controlla all'apertura e, ad app installata, con Periodic Background Sync. Chrome controlla al massimo ogni 12 ore, in un momento deciso da lui; su desktop solo a browser in esecuzione.

## Risparmi
Il conto di risparmio (`savings`, calcoli in `src/utils/savings.ts`) è separato dal conto: ogni versamento toglie il denaro dal saldo con una voce `risparmio` tra le `altreEntrate` del mese, che non conta come entrata né come spesa. Gli interessi maturano ogni giorno al netto del 26%.

## App per l'orologio
Il codice Wear OS è in [`watch/`](watch/README.md) e non fa parte della build su Vercel.
