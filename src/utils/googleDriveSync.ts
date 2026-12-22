import type { FinanceState } from '../types/finance';

const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const SYNC_FILENAME = 'gestione-stipendio-sync.json';

export interface DriveSyncPayload {
  schemaVersion: number;
  updatedAt: string;
  state: FinanceState;
  /** Identifica questa versione; assente nei file scritti dalle versioni precedenti dell'app. */
  revision?: string;
  /** Versioni da cui deriva, dalla più recente. */
  history?: string[];
}

export interface DriveFileMeta {
  id: string;
  name: string;
  modifiedTime?: string;
  size?: string;
}

interface GoogleTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (resp: GoogleTokenResponse) => void;
            error_callback?: (err: { type?: string; message?: string }) => void;
          }) => GoogleTokenClient;
          revoke?: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}

let gisLoadPromise: Promise<void> | null = null;

export function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Ambiente browser non disponibile.'));
  }
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => {
          gisLoadPromise = null;
          reject(new Error('Impossibile caricare Google Identity Services (sei offline?).'));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoadPromise = null;
      reject(new Error('Impossibile caricare Google Identity Services (controlla la connessione).'));
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

export async function requestGoogleDriveToken(
  clientId: string,
  prompt: '' | 'consent' | 'select_account' = 'select_account'
): Promise<{ accessToken: string; expiresAt: number }> {
  const trimmed = clientId.trim();
  if (!trimmed) {
    throw new Error('Inserisci prima il tuo Google OAuth Client ID.');
  }

  await loadGoogleIdentityScript();

  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google OAuth2 non inizializzato correttamente.');
  }

  return new Promise((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: trimmed,
      scope: DRIVE_SCOPE,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(new Error(resp.error_description || resp.error || 'Accesso Google annullato.'));
          return;
        }
        const expiresInSec = resp.expires_in ?? 3500;
        resolve({
          accessToken: resp.access_token,
          expiresAt: Date.now() + Math.max(60, expiresInSec - 60) * 1000,
        });
      },
      error_callback: (err) => {
        reject(new Error(err.message || err.type || 'Popup di accesso Google chiuso o bloccato.'));
      },
    });

    client.requestAccessToken({ prompt });
  });
}

export function revokeGoogleDriveToken(accessToken: string): void {
  try {
    window.google?.accounts?.oauth2?.revoke?.(accessToken);
  } catch {
    // ignore revoke errors
  }
}

async function driveFetch(url: string, accessToken: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.headers ?? {}),
    },
  });
  if (res.status === 401) {
    throw new Error('TOKEN_EXPIRED');
  }
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Errore Google Drive (${res.status}): ${txt.slice(0, 180) || res.statusText}`);
  }
  return res;
}

export async function findDriveSyncFile(accessToken: string): Promise<DriveFileMeta | null> {
  const q = encodeURIComponent(`name='${SYNC_FILENAME}' and trashed=false`);
  const url = `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id,name,modifiedTime,size)&orderBy=createdTime&pageSize=1`;
  // Dal più vecchio: se due dispositivi creano il file insieme, usano poi entrambi lo stesso.
  const res = await driveFetch(url, accessToken);
  const data = (await res.json()) as { files?: DriveFileMeta[] };
  return data.files?.[0] ?? null;
}

export async function downloadDriveSyncFile(
  accessToken: string,
  fileId: string
): Promise<DriveSyncPayload> {
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`;
  const res = await driveFetch(url, accessToken, { cache: 'no-store' });
  const parsed = (await res.json()) as DriveSyncPayload;
  if (!parsed || !parsed.state || !parsed.state.months || !parsed.state.settings) {
    throw new Error('Il file salvato su Google Drive non ha un formato valido.');
  }
  return parsed;
}

export async function uploadDriveSyncFile(
  accessToken: string,
  payload: DriveSyncPayload,
  existingFileId?: string | null
): Promise<DriveFileMeta> {
  const jsonBody = JSON.stringify(payload);

  if (existingFileId) {
    const url = `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(
      existingFileId
    )}?uploadType=media&fields=id,name,modifiedTime,size`;
    const res = await driveFetch(url, accessToken, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json; charset=UTF-8' },
      body: jsonBody,
    });
    return (await res.json()) as DriveFileMeta;
  }

  const boundary = `-------stipendio-sync-${Date.now()}`;
  const metadata = JSON.stringify({
    name: SYNC_FILENAME,
    parents: ['appDataFolder'],
    mimeType: 'application/json',
  });
  const multipartBody =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${metadata}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${jsonBody}\r\n` +
    `--${boundary}--`;

  const url =
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime,size';
  const res = await driveFetch(url, accessToken, {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body: multipartBody,
  });
  return (await res.json()) as DriveFileMeta;
}
