// Notifiche dei promemoria, caricato dal service worker generato (vedi importScripts in vite.config.ts).
// L'app prepara il piano (src/utils/reminders.ts); qui si confrontano solo le date, anche ad app chiusa.
const PROMEMORIA_DB = 'promemoria';
const PROMEMORIA_STORE = 'dati';

function apriDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(PROMEMORIA_DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(PROMEMORIA_STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function conDb(mode, action) {
  const db = await apriDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(PROMEMORIA_STORE, mode);
      const request = action(tx.objectStore(PROMEMORIA_STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

const leggi = (key) => conDb('readonly', (store) => store.get(key));
const scrivi = (key, value) => conDb('readwrite', (store) => store.put(value, key));

function mostra(titolo, testo, tag) {
  const ora = new Date().getHours();
  return self.registration.showNotification(titolo, {
    body: testo,
    tag,
    lang: 'it',
    icon: '/icons/icon-192.png',
    // L'orario del controllo ad app chiusa lo decide il telefono: di notte niente suono
    silent: ora < 8 || ora >= 22,
  });
}

async function controllaPromemoria() {
  const piano = (await leggi('piano')) ?? [];
  if (piano.length === 0 || Notification.permission !== 'granted') return;
  const adesso = new Date();
  const oggi = [
    adesso.getFullYear(),
    String(adesso.getMonth() + 1).padStart(2, '0'),
    String(adesso.getDate()).padStart(2, '0'),
  ].join('-');

  const mostrati = (await leggi('mostrati')) ?? {};
  const nuovi = piano.filter((p) => p.from <= oggi && oggi <= p.until && !mostrati[p.key]);
  if (nuovi.length === 0) return;

  const scadenze = nuovi.filter((p) => p.gruppo === 'scadenze');
  if (scadenze.length === 1) {
    await mostra(`Scadenza: ${scadenze[0].titolo}`, scadenze[0].testo, `scadenze-${oggi}`);
  } else if (scadenze.length > 1) {
    await mostra(
      `${scadenze.length} scadenze in arrivo`,
      scadenze.map((p) => `${p.titolo}: ${p.testo}`).join('\n'),
      `scadenze-${oggi}`
    );
  }
  for (const p of nuovi.filter((n) => n.gruppo === 'stipendio')) {
    await mostra(p.titolo, p.testo, p.key);
  }

  // Segnati solo dopo averli mostrati; quelli ormai passati non servono più
  const validi = Object.entries(mostrati).filter(([, until]) => until >= oggi);
  await scrivi('mostrati', Object.fromEntries([...validi, ...nuovi.map((p) => [p.key, p.until])]));
}

// Un'operazione alla volta: due schede aperte non devono mostrare lo stesso avviso due volte
let coda = Promise.resolve();
function inCoda(azione) {
  const esito = coda.then(azione);
  coda = esito.catch(() => undefined);
  return esito;
}

self.addEventListener('message', (event) => {
  const { tipo, piano } = event.data ?? {};
  if (tipo === 'promemoria-piano') {
    event.waitUntil(
      inCoda(async () => {
        await scrivi('piano', piano);
        await controllaPromemoria();
      })
    );
  } else if (tipo === 'promemoria-prova') {
    event.waitUntil(mostra('Notifiche attive', 'I promemoria arriveranno così.', 'prova'));
  }
});

self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'promemoria') event.waitUntil(inCoda(controllaPromemoria));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const [aperta] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      if (aperta) await aperta.focus();
      else await self.clients.openWindow('/');
    })()
  );
});
