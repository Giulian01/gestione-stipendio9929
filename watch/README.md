# App Android: orologio e widget per il telefono

## Orologio (Wear OS)
Mostra quanto si può spendere al giorno e le spese del mese, e aggiunge spese a voce o col tastierino. Ha anche un riquadro e un dato per il quadrante. I dati passano dallo stesso file su Google Drive usato dalla PWA.

## Widget per il telefono
Mostra nella schermata Home la curiosità che la PWA mostra lo stesso giorno; il tocco apre la PWA. Legge il file su Google Drive e non lo scrive mai. Cambia a mezzanotte anche senza rete, rilegge le spese ogni 3 ore.

L'accesso usa l'account Google del telefono (`AuthorizationClient`): nello stesso progetto Google Cloud della PWA serve un client OAuth di tipo Android con il pacchetto `it.gestionestipendio.telefono` e l'impronta SHA-1 della chiave di firma. Non ci sono id o segreti nell'app.

## Moduli
- `core`: calcoli, sincronizzazione, curiosità e dettatura, senza Android. I calcoli sono una copia di quelli in `../src/utils`.
- `app`: orologio (schermate, riquadro, quadrante, sincronizzazione in background).
- `phone`: widget e schermata per collegarlo.

## Se cambiano i calcoli della PWA
`npm test` fallisce in `src/utils/watchParity.test.ts`. Rigenera i casi con `npx vitest run -u`, poi adegua `Engine.kt` o `Curiosita.kt` finché `gradle :core:test` passa.

## Regole di sincronizzazione
- L'orologio aggiunge solo spese: non modifica, non elimina e non crea il file se manca.
- I campi che non conosce restano identici, perché lavora sul JSON originale.
- Una spesa si considera al sicuro solo quando compare nella storia di una versione successiva del file (vedi `planSync`).
- Un file con `schemaVersion` maggiore di 1 non viene toccato.

## Comandi
Servono JDK 17 o successivo, l'SDK Android 36 e Gradle 8.14.

| Comando | Descrizione |
| --- | --- |
| `gradle :core:test :app:testDebugUnitTest` | Test; le immagini delle schermate finiscono in `app/build/schermate` |
| `gradle :phone:testDebugUnitTest` | Test del widget; immagini in `phone/build/schermate` |
| `gradle :phone:assembleRelease -Pfirma=/percorso/keystore.properties` | APK firmato del widget |
| `gradle :app:assembleRelease -Pfirma=/percorso/keystore.properties` | APK firmato |
| `gradle :app:assembleDebug -PgoogleFinto=http://10.0.2.2:8099` | Prova sull'emulatore con un Google finto |

La chiave di firma, il client OAuth e il suo segreto non vanno mai nel repository, che è pubblico. Il client si invia all'orologio con `adb`, tramite `ClientReceiver`. A ogni versione aumenta `versionCode`.
