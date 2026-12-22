import { useCallback, useEffect, useRef, useState } from 'react';
import type { FinanceState } from '../types/finance';
import {
  downloadDriveSyncFile,
  findDriveSyncFile,
  requestGoogleDriveToken,
  revokeGoogleDriveToken,
  uploadDriveSyncFile,
  type DriveSyncPayload,
} from '../utils/googleDriveSync';
import {
  deepEqual,
  hasNoFinancialData,
  isPristine,
  mergeStates,
  type MergePreference,
} from '../utils/stateMerge';

const CLIENT_ID_KEY = 'gestione_stipendio_gdrive_client_id';
const AUTOSYNC_KEY = 'gestione_stipendio_gdrive_autosync';
const LAST_SYNC_KEY = 'gestione_stipendio_gdrive_last_sync';
const LOCAL_MODIFIED_KEY = 'gestione_stipendio_local_modified_at';
const SYNC_BASE_KEY = 'gestione_stipendio_gdrive_base';

const AUTO_SYNC_DELAY_MS = 2500;
const MIN_CHECK_INTERVAL_MS = 10_000;
const MAX_HISTORY = 500;

interface SyncSnapshot {
  revision: string;
  state: FinanceState;
}

/**
 * Ultima versione condivisa con Drive. `previous` è quella su cui si basava l'ultimo caricamento:
 * serve se un altro dispositivo, caricando nello stesso istante, ha sostituito `current`.
 */
interface SyncBase {
  current: SyncSnapshot;
  previous: SyncSnapshot | null;
}

/** connect/pull: un dispositivo senza dati propri adotta Drive. pull non carica nulla. */
type SyncMode = 'connect' | 'push' | 'pull';

export type DriveSyncStatus = 'disconnected' | 'connecting' | 'syncing' | 'synced' | 'conflict' | 'error';

export interface DriveConflictInfo {
  remoteUpdatedAt: string;
  localUpdatedAt: string;
  remotePayload: DriveSyncPayload;
}

export interface GoogleDriveSyncHandle {
  clientId: string;
  setClientId: (val: string) => void;
  connected: boolean;
  status: DriveSyncStatus;
  autoSync: boolean;
  setAutoSync: (enabled: boolean) => void;
  lastSyncedAt: string | null;
  errorMessage: string | null;
  conflict: DriveConflictInfo | null;
  connect: () => Promise<void>;
  disconnect: () => void;
  pushNow: () => Promise<void>;
  pullNow: () => Promise<void>;
  resolveConflict: (choice: 'use_remote' | 'use_local') => Promise<void>;
  markLocalModified: () => void;
}

function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(key: string, val: string | null) {
  try {
    if (val === null) localStorage.removeItem(key);
    else localStorage.setItem(key, val);
  } catch {
    // ignore storage errors
  }
}

function parseSyncBase(raw: string | null): SyncBase | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as SyncBase;
    return parsed?.current?.revision && parsed.current.state?.months ? parsed : null;
  } catch {
    return null;
  }
}

function remoteRevision(payload: DriveSyncPayload): string {
  return payload.revision ?? `legacy:${payload.updatedAt}`;
}

/** Cerca la versione comune più recente tra questo dispositivo e il file su Drive. */
function findCommonState(
  base: SyncBase | null,
  remote: DriveSyncPayload,
  local: FinanceState,
  initial: FinanceState
): FinanceState | null {
  const known = new Set([remoteRevision(remote), ...(remote.history ?? [])]);
  if (base && known.has(base.current.revision)) return base.current.state;
  if (base?.previous && known.has(base.previous.revision)) return base.previous.state;
  // File scritto da questo dispositivo con una versione precedente dell'app
  if (!base && !remote.revision && readStored(LAST_SYNC_KEY) === remote.updatedAt) {
    return remote.state;
  }
  // Tutti i dispositivi partono dai dati iniziali; se qui mancano, non sono eliminazioni
  return hasNoFinancialData(local) ? null : initial;
}

export function useGoogleDriveSync(
  state: FinanceState,
  initialState: FinanceState,
  onApplyRemoteState: (remoteState: FinanceState) => void
): GoogleDriveSyncHandle {
  const envClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '';
  const [clientId, setClientIdState] = useState<string>(() => readStored(CLIENT_ID_KEY) || envClientId);
  const [autoSync, setAutoSyncState] = useState<boolean>(() => readStored(AUTOSYNC_KEY) !== 'false');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(() => readStored(LAST_SYNC_KEY));
  const [status, setStatus] = useState<DriveSyncStatus>('disconnected');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [conflict, setConflict] = useState<DriveConflictInfo | null>(null);

  const tokenRef = useRef<{ accessToken: string; expiresAt: number } | null>(null);
  const stateRef = useRef<FinanceState>(state);
  const previousStateRef = useRef<FinanceState>(state);
  const statusRef = useRef<DriveSyncStatus>(status);
  const baseRef = useRef<SyncBase | null | undefined>(undefined);
  if (baseRef.current === undefined) baseRef.current = parseSyncBase(readStored(SYNC_BASE_KEY));
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const lastCheckRef = useRef<number>(0);
  stateRef.current = state;
  statusRef.current = status;

  const connected = status !== 'disconnected' && status !== 'connecting' && tokenRef.current !== null;

  const setClientId = useCallback((val: string) => {
    setClientIdState(val);
    writeStored(CLIENT_ID_KEY, val.trim() || null);
  }, []);

  const setAutoSync = useCallback((enabled: boolean) => {
    setAutoSyncState(enabled);
    writeStored(AUTOSYNC_KEY, enabled ? 'true' : 'false');
  }, []);

  const markLocalModified = useCallback(() => {
    writeStored(LOCAL_MODIFIED_KEY, new Date().toISOString());
  }, []);

  const ensureValidToken = useCallback(async (): Promise<string> => {
    const current = tokenRef.current;
    if (current && Date.now() < current.expiresAt) {
      return current.accessToken;
    }
    const fresh = await requestGoogleDriveToken(clientId, '');
    tokenRef.current = fresh;
    return fresh.accessToken;
  }, [clientId]);

  const rememberBase = useCallback((base: SyncBase, updatedAt: string) => {
    baseRef.current = base;
    writeStored(SYNC_BASE_KEY, JSON.stringify(base));
    writeStored(LAST_SYNC_KEY, updatedAt);
    setLastSyncedAt(updatedAt);
  }, []);

  const applyState = useCallback(
    (next: FinanceState) => {
      if (deepEqual(next, stateRef.current)) return;
      stateRef.current = next;
      onApplyRemoteState(next);
    },
    [onApplyRemoteState]
  );

  const syncOnce = useCallback(
    async (mode: SyncMode, prefer?: MergePreference) => {
      const token = await ensureValidToken();
      const isCurrent = () => tokenRef.current?.accessToken === token;
      lastCheckRef.current = Date.now();

      const upload = async (
        next: FinanceState,
        fileId: string | null,
        parent: DriveSyncPayload | null
      ) => {
        const payload: DriveSyncPayload = {
          schemaVersion: 1,
          updatedAt: new Date().toISOString(),
          state: next,
          revision: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
          history: parent
            ? [remoteRevision(parent), ...(parent.history ?? [])].slice(0, MAX_HISTORY)
            : [],
        };
        await uploadDriveSyncFile(token, payload, fileId);
        rememberBase(
          {
            current: { revision: payload.revision!, state: next },
            previous: parent && { revision: remoteRevision(parent), state: parent.state },
          },
          payload.updatedAt
        );
      };

      const finish = () => {
        if (!isCurrent()) return;
        setConflict(null);
        setErrorMessage(null);
        setStatus('synced');
      };

      const existing = await findDriveSyncFile(token);
      if (!isCurrent()) return;
      if (!existing) {
        if (mode === 'pull') {
          throw new Error('Nessun file di sincronizzazione trovato su Google Drive.');
        }
        await upload(stateRef.current, null, null);
        finish();
        return;
      }

      const remote = await downloadDriveSyncFile(token, existing.id);
      if (!isCurrent()) return;

      const askUser = () => {
        setConflict({
          remoteUpdatedAt: remote.updatedAt,
          localUpdatedAt: readStored(LOCAL_MODIFIED_KEY) ?? new Date().toISOString(),
          remotePayload: remote,
        });
        setErrorMessage(null);
        setStatus('conflict');
      };

      const local = stateRef.current;
      const base = baseRef.current ?? null;
      const isBlank = (s: FinanceState) => hasNoFinancialData(s) || isPristine(s, initialState);

      let next: FinanceState;
      if (isBlank(local) && !isBlank(remote.state)) {
        // Dati iniziali o vuoti contro dati veri: mai sovrascrivere Drive senza chiedere
        if (prefer === 'local') {
          next = local;
        } else if (mode === 'push' && !prefer) {
          askUser();
          return;
        } else {
          next = remote.state;
        }
      } else {
        const common = findCommonState(base, remote, local, initialState);
        const merged = mergeStates(common, local, remote.state, prefer);
        if (merged.conflicts > 0 && !prefer) {
          askUser();
          return;
        }
        next = merged.state;
      }

      applyState(next);
      if (mode === 'pull' || deepEqual(next, remote.state)) {
        rememberBase(
          { current: { revision: remoteRevision(remote), state: remote.state }, previous: null },
          remote.updatedAt
        );
      } else {
        await upload(next, existing.id, remote);
      }
      finish();
    },
    [applyState, ensureValidToken, initialState, rememberBase]
  );

  // Una sincronizzazione alla volta: due in parallelo si sovrascriverebbero a vicenda
  const runSync = useCallback(
    (mode: SyncMode, prefer?: MergePreference): Promise<void> => {
      const run = async () => {
        if (!tokenRef.current) return;
        setErrorMessage(null);
        setStatus('syncing');
        try {
          await syncOnce(mode, prefer);
        } catch (err) {
          // Disconnesso nel frattempo: l'errore non interessa più
          if (!tokenRef.current) return;
          const expired = err instanceof Error && err.message === 'TOKEN_EXPIRED';
          // Senza token torna visibile il pulsante per riconnettersi
          if (expired) tokenRef.current = null;
          setStatus('error');
          setErrorMessage(
            expired
              ? 'Sessione Google scaduta: clicca di nuovo "Connetti Google Drive".'
              : err instanceof Error
              ? err.message
              : 'Errore durante la sincronizzazione con Google Drive.'
          );
        }
      };
      queueRef.current = queueRef.current.then(run);
      return queueRef.current;
    },
    [syncOnce]
  );

  const connect = useCallback(async () => {
    setErrorMessage(null);
    setStatus('connecting');
    try {
      tokenRef.current = await requestGoogleDriveToken(clientId, 'select_account');
    } catch (err) {
      tokenRef.current = null;
      setStatus('error');
      setErrorMessage(err instanceof Error ? err.message : 'Errore connessione Google Drive.');
      return;
    }
    await runSync('connect');
  }, [clientId, runSync]);

  const disconnect = useCallback(() => {
    if (tokenRef.current) {
      revokeGoogleDriveToken(tokenRef.current.accessToken);
    }
    tokenRef.current = null;
    setConflict(null);
    setErrorMessage(null);
    setStatus('disconnected');
  }, []);

  const pushNow = useCallback(() => runSync('push'), [runSync]);
  const pullNow = useCallback(() => runSync('pull'), [runSync]);

  const resolveConflict = useCallback(
    async (choice: 'use_remote' | 'use_local') => {
      if (!conflict) return;
      await runSync('push', choice === 'use_remote' ? 'remote' : 'local');
    },
    [conflict, runSync]
  );

  // Auto-sync ritardato: parte solo se i dati sono diversi dall'ultima versione su Drive.
  // Non dipende da `status`, altrimenti ogni sincronizzazione ne avvierebbe un'altra.
  useEffect(() => {
    const hasUnsyncedChanges = () => !deepEqual(stateRef.current, baseRef.current?.current.state);

    if (previousStateRef.current !== state) {
      previousStateRef.current = state;
      if (hasUnsyncedChanges()) writeStored(LOCAL_MODIFIED_KEY, new Date().toISOString());
    }
    if (!autoSync || !tokenRef.current) return;

    const timer = window.setTimeout(() => {
      if (!tokenRef.current || statusRef.current === 'conflict' || !hasUnsyncedChanges()) return;
      void runSync('push');
    }, AUTO_SYNC_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [state, autoSync, runSync]);

  // Tornando sull'app o di nuovo online, riceve le modifiche fatte da altri dispositivi
  useEffect(() => {
    if (!autoSync) return;
    const check = () => {
      const token = tokenRef.current;
      if (document.visibilityState !== 'visible' || !token || Date.now() >= token.expiresAt) return;
      if (statusRef.current !== 'synced' && statusRef.current !== 'error') return;
      const checkedRecently = Date.now() - lastCheckRef.current < MIN_CHECK_INTERVAL_MS;
      if (statusRef.current === 'synced' && checkedRecently) return;
      void runSync('push');
    };
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    window.addEventListener('online', check);
    return () => {
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
      window.removeEventListener('online', check);
    };
  }, [autoSync, runSync]);

  // Un'altra scheda ha sincronizzato: i dati arrivano dal contesto, qui si aggiorna la base
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === SYNC_BASE_KEY) baseRef.current = parseSyncBase(event.newValue);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  return {
    clientId,
    setClientId,
    connected,
    status,
    autoSync,
    setAutoSync,
    lastSyncedAt,
    errorMessage,
    conflict,
    connect,
    disconnect,
    pushNow,
    pullNow,
    resolveConflict,
    markLocalModified,
  };
}
