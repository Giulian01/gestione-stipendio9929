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

const CLIENT_ID_KEY = 'gestione_stipendio_gdrive_client_id';
const AUTOSYNC_KEY = 'gestione_stipendio_gdrive_autosync';
const LAST_SYNC_KEY = 'gestione_stipendio_gdrive_last_sync';
const LOCAL_MODIFIED_KEY = 'gestione_stipendio_local_modified_at';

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

export function useGoogleDriveSync(
  state: FinanceState,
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
  const fileIdRef = useRef<string | null>(null);
  const skipNextAutoPushRef = useRef<boolean>(false);
  const stateRef = useRef<FinanceState>(state);
  const isFirstRenderRef = useRef<boolean>(true);
  stateRef.current = state;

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

  const uploadCurrentState = useCallback(
    async (accessToken: string) => {
      const nowIso = new Date().toISOString();
      const payload: DriveSyncPayload = {
        schemaVersion: 1,
        updatedAt: nowIso,
        state: stateRef.current,
      };
      if (!fileIdRef.current) {
        const existing = await findDriveSyncFile(accessToken);
        fileIdRef.current = existing?.id ?? null;
      }
      const meta = await uploadDriveSyncFile(accessToken, payload, fileIdRef.current);
      fileIdRef.current = meta.id;
      writeStored(LAST_SYNC_KEY, nowIso);
      writeStored(LOCAL_MODIFIED_KEY, nowIso);
      setLastSyncedAt(nowIso);
      setStatus('synced');
      setErrorMessage(null);
      setConflict(null);
    },
    []
  );

  const connect = useCallback(async () => {
    setErrorMessage(null);
    setStatus('connecting');
    try {
      const tokenObj = await requestGoogleDriveToken(clientId, 'select_account');
      tokenRef.current = tokenObj;
      setStatus('syncing');

      const existing = await findDriveSyncFile(tokenObj.accessToken);
      if (!existing) {
        await uploadCurrentState(tokenObj.accessToken);
        return;
      }

      fileIdRef.current = existing.id;
      const remotePayload = await downloadDriveSyncFile(tokenObj.accessToken, existing.id);
      const localMod = readStored(LOCAL_MODIFIED_KEY);
      const prevSync = readStored(LAST_SYNC_KEY);

      if (!localMod) {
        // Fresh device/browser: automatically pull cloud state
        skipNextAutoPushRef.current = true;
        onApplyRemoteState(remotePayload.state);
        writeStored(LAST_SYNC_KEY, remotePayload.updatedAt);
        writeStored(LOCAL_MODIFIED_KEY, remotePayload.updatedAt);
        setLastSyncedAt(remotePayload.updatedAt);
        setStatus('synced');
        return;
      }

      const remoteTime = new Date(remotePayload.updatedAt).getTime();
      const localTime = new Date(localMod).getTime();
      const prevSyncTime = prevSync ? new Date(prevSync).getTime() : 0;

      if (Number.isFinite(remoteTime) && remoteTime > prevSyncTime + 2000 && Math.abs(remoteTime - localTime) > 2000) {
        setConflict({
          remoteUpdatedAt: remotePayload.updatedAt,
          localUpdatedAt: localMod,
          remotePayload,
        });
        setStatus('conflict');
        return;
      }

      await uploadCurrentState(tokenObj.accessToken);
    } catch (err) {
      tokenRef.current = null;
      setStatus('error');
      setErrorMessage(err instanceof Error ? err.message : 'Errore connessione Google Drive.');
    }
  }, [clientId, onApplyRemoteState, uploadCurrentState]);

  const disconnect = useCallback(() => {
    if (tokenRef.current) {
      revokeGoogleDriveToken(tokenRef.current.accessToken);
    }
    tokenRef.current = null;
    fileIdRef.current = null;
    setConflict(null);
    setErrorMessage(null);
    setStatus('disconnected');
  }, []);

  const pushNow = useCallback(async () => {
    setErrorMessage(null);
    setStatus('syncing');
    try {
      const token = await ensureValidToken();
      await uploadCurrentState(token);
    } catch (err) {
      setStatus('error');
      setErrorMessage(
        err instanceof Error && err.message === 'TOKEN_EXPIRED'
          ? 'Sessione Google scaduta: clicca di nuovo "Connetti Google Drive".'
          : err instanceof Error
          ? err.message
          : 'Errore durante il caricamento su Drive.'
      );
    }
  }, [ensureValidToken, uploadCurrentState]);

  const pullNow = useCallback(async () => {
    setErrorMessage(null);
    setStatus('syncing');
    try {
      const token = await ensureValidToken();
      const existing = await findDriveSyncFile(token);
      if (!existing) {
        setStatus('error');
        setErrorMessage('Nessun file di sincronizzazione trovato su Google Drive.');
        return;
      }
      fileIdRef.current = existing.id;
      const remotePayload = await downloadDriveSyncFile(token, existing.id);
      skipNextAutoPushRef.current = true;
      onApplyRemoteState(remotePayload.state);
      writeStored(LAST_SYNC_KEY, remotePayload.updatedAt);
      writeStored(LOCAL_MODIFIED_KEY, remotePayload.updatedAt);
      setLastSyncedAt(remotePayload.updatedAt);
      setConflict(null);
      setStatus('synced');
    } catch (err) {
      setStatus('error');
      setErrorMessage(
        err instanceof Error && err.message === 'TOKEN_EXPIRED'
          ? 'Sessione Google scaduta: riconnetti Google Drive.'
          : err instanceof Error
          ? err.message
          : 'Errore durante lo scaricamento da Drive.'
      );
    }
  }, [ensureValidToken, onApplyRemoteState]);

  const resolveConflict = useCallback(
    async (choice: 'use_remote' | 'use_local') => {
      if (!conflict) return;
      if (choice === 'use_remote') {
        skipNextAutoPushRef.current = true;
        onApplyRemoteState(conflict.remotePayload.state);
        writeStored(LAST_SYNC_KEY, conflict.remotePayload.updatedAt);
        writeStored(LOCAL_MODIFIED_KEY, conflict.remotePayload.updatedAt);
        setLastSyncedAt(conflict.remotePayload.updatedAt);
        setConflict(null);
        setStatus('synced');
      } else {
        await pushNow();
      }
    },
    [conflict, onApplyRemoteState, pushNow]
  );

  // Debounced auto-sync on local state changes while connected
  useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return;
    }
    if (skipNextAutoPushRef.current) {
      skipNextAutoPushRef.current = false;
      return;
    }

    writeStored(LOCAL_MODIFIED_KEY, new Date().toISOString());

    if (!tokenRef.current || !autoSync || status === 'conflict') {
      return;
    }

    const timer = window.setTimeout(() => {
      void pushNow();
    }, 2500);

    return () => window.clearTimeout(timer);
  }, [state, autoSync, status, pushNow]);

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
