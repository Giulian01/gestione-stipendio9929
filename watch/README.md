# App Android: orologio e widget per il telefono

## Orologio (Wear OS)
Mostra spese del mese per categoria, saldo sul conto, quanto si può spendere al giorno, giorni allo stipendio e curiosità del giorno. Ha quattro riquadri (riepilogo, spese del mese, stipendio, curiosità) e un dato per il quadrante. Legge lo stesso file su Google Drive usato dalla PWA e non lo scrive mai.

L'accesso si dà dal computer: `installazione/collega-google.ps1` apre Google nel browser con un client OAuth di tipo "App desktop" e passa l'accesso all'orologio con `adb` (`ClientReceiver`). Il codice da scrivere sul telefono non funziona: per `drive.appdata` Google risponde `invalid_scope`.

## Widget per il telefono
Mostra nella schermata Home la curiosità che la PWA mostra lo stesso giorno; il tocco apre la PWA. Legge il file su Google Drive e non lo scrive mai. Cambia a mezzanotte anche senza rete, rilegge le spese ogni 3 ore.

L'accesso usa l'account Google del telefono (`AuthorizationClient`): nello stesso progetto Google Cloud della PWA serve un client OAuth di tipo Android con il pacchetto `it.gestionestipendio.telefono` e l'impronta SHA-1 della chiave di firma. Non ci sono id o segreti nell'app.

## Moduli
- `core`: calcoli, lettura da Drive e curiosità, senza Android. I calcoli sono una copia di quelli in `../src/utils`.
- `app`: orologio (schermate, riquadri, quadrante, lettura in background).
- `phone`: widget e schermata per collegarlo.
- `installazione`: script per Windows che installano l'app sull'orologio e la collegano a Google.
- `comuni/res`: icone delle curiosità e carattere, usati da orologio e telefono.

## Se cambiano i calcoli della PWA
`npm test` fallisce in `src/utils/watchParity.test.ts`. Rigenera i casi con `npx vitest run -u`, poi adegua `Engine.kt` o `Curiosita.kt` finché `gradle :core:test` passa.

## Lettura da Drive
- Nessuna delle due app crea o modifica il file.
- Se il file manca, è rovinato o ha una `schemaVersion` maggiore di 1, restano i dati letti prima.
- L'orologio rilegge ogni 3 ore, all'apertura dell'app e quando si guarda un riquadro con dati di oltre 15 minuti.

## Comandi
Servono JDK 17 o successivo, l'SDK Android 36 e Gradle 8.14.

| Comando | Descrizione |
| --- | --- |
| `gradle :core:test :app:testDebugUnitTest` | Test; le immagini di schermate e riquadri finiscono in `app/build/schermate` |
| `gradle :phone:testDebugUnitTest` | Test del widget; immagini in `phone/build/schermate` |
| `gradle :phone:assembleRelease -Pfirma=/percorso/keystore.properties` | APK firmato del widget |
| `gradle :app:assembleRelease -Pfirma=/percorso/keystore.properties` | APK firmato |
| `gradle :app:assembleDebug -PgoogleFinto=http://10.0.2.2:8099` | Prova sull'emulatore con un Google finto |

La chiave di firma, il client OAuth e il suo segreto non vanno mai nel repository, che è pubblico. A ogni versione aumenta `versionCode`.
