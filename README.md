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

## App per l'orologio
Il codice Wear OS è in [`watch/`](watch/README.md) e non fa parte della build su Vercel.
