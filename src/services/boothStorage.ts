import { DEFAULT_SETTINGS } from '../constants/booth';
import type {
  BoothRecord,
  BoothSettings,
  BoothStatus,
  HeartPosition,
  StorageBackend,
} from '../types/booth';
import { cleanHeart } from '../utils/heartDetection';

const DB_NAME = 'otherhalf-db';
const DB_VERSION = 1;
const STORE_BOOTHS = 'booths';
const MINE_KEY = 'otherhalf-mine';
const SETTINGS_KEY = 'otherhalf-settings';
const LEGACY_PREFIX = 'otherhalf:';
const CHANNEL_NAME = 'otherhalf-sync';

export interface StorageError extends Error {
  status?: number;
}

function makeError(message: string, status?: number): StorageError {
  const err = new Error(message) as StorageError;
  err.status = status;
  return err;
}

export function generateBoothId(): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

export function readBoothIdFromUrl(): string | null {
  const search = new URLSearchParams(window.location.search).get('b');
  if (search) return search;
  const hash = window.location.hash.replace(/^#/, '');
  if (!hash) return null;
  return new URLSearchParams(hash).get('b');
}

export function buildShareUrl(id: string): string {
  if (window.location.protocol === 'file:') {
    const base = window.location.href.split('#')[0].split('?')[0];
    return `${base}#b=${encodeURIComponent(id)}`;
  }
  return `${window.location.origin}${window.location.pathname}?b=${encodeURIComponent(id)}`;
}

export function updateUrlBoothId(id: string | null): void {
  if (window.location.protocol === 'file:') {
    window.location.hash = id ? `b=${encodeURIComponent(id)}` : '';
    return;
  }
  const target = id
    ? `${window.location.pathname}?b=${encodeURIComponent(id)}`
    : window.location.pathname;
  window.history.replaceState(null, '', target);
}

export function getMineIds(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(MINE_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

export function markMineId(id: string): void {
  try {
    const list = getMineIds().filter((x) => x !== id);
    list.push(id);
    localStorage.setItem(MINE_KEY, JSON.stringify(list.slice(-50)));
  } catch {
    // ignore storage limits for ID list
  }
}

export function loadSettings(): BoothSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
    if (!raw || typeof raw !== 'object') return { ...DEFAULT_SETTINGS };
    const captions =
      Array.isArray(raw.captions) && raw.captions.length === 4
        ? raw.captions.map((c: unknown) => (typeof c === 'string' ? c : ''))
        : [...DEFAULT_SETTINGS.captions];
    return {
      ...DEFAULT_SETTINGS,
      ...raw,
      captions,
      keySoft:
        Array.isArray(raw.keySoft) && raw.keySoft.length === 2
          ? [Number(raw.keySoft[0]) || 12, Number(raw.keySoft[1]) || 45]
          : [...DEFAULT_SETTINGS.keySoft],
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: BoothSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore quota errors
  }
}

class BoothStorageService {
  public mode: StorageBackend = 'local';
  public serverInfo: { lanUrl?: string; cloud?: boolean } = {};
  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private channel: BroadcastChannel | null = null;
  private migrated = false;

  constructor() {
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.channel = new BroadcastChannel(CHANNEL_NAME);
      } catch {
        this.channel = null;
      }
    }
  }

  public onSync(handler: (id: string) => void): () => void {
    const bcHandler = (e: MessageEvent) => {
      if (e.data && e.data.type === 'booth-updated' && typeof e.data.id === 'string') {
        handler(e.data.id);
      }
    };
    const storageHandler = (e: StorageEvent) => {
      if (e.key && e.key.startsWith(LEGACY_PREFIX)) {
        handler(e.key.slice(LEGACY_PREFIX.length));
      }
    };
    this.channel?.addEventListener('message', bcHandler);
    window.addEventListener('storage', storageHandler);
    return () => {
      this.channel?.removeEventListener('message', bcHandler);
      window.removeEventListener('storage', storageHandler);
    };
  }

  private notifyUpdated(id: string): void {
    try {
      this.channel?.postMessage({ type: 'booth-updated', id });
    } catch {
      // ignore closed channel
    }
  }

  private openDb(): Promise<IDBDatabase | null> {
    if (this.dbPromise) return this.dbPromise;
    if (typeof indexedDB === 'undefined') {
      this.dbPromise = Promise.resolve(null);
      return this.dbPromise;
    }
    this.dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_BOOTHS)) {
            const store = db.createObjectStore(STORE_BOOTHS, { keyPath: 'id' });
            store.createIndex('updatedAt', 'updatedAt', { unique: false });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return this.dbPromise;
  }

  private async migrateLegacyLocalStorage(): Promise<void> {
    if (this.migrated) return;
    this.migrated = true;
    const db = await this.openDb();
    if (!db) return;

    const keysToMigrate: string[] = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(LEGACY_PREFIX)) keysToMigrate.push(k);
      }
      for (const key of keysToMigrate) {
        const id = key.slice(LEGACY_PREFIX.length);
        const raw = JSON.parse(localStorage.getItem(key) || 'null');
        if (raw && Array.isArray(raw.host)) {
          const rec: BoothRecord = {
            id,
            host: raw.host,
            guest: Array.isArray(raw.guest) ? raw.guest : null,
            heart: cleanHeart(raw.heart),
            createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
            updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
            captions: Array.isArray(raw.captions) ? raw.captions : undefined,
          };
          await this.putIdb(rec);
          localStorage.removeItem(key);
        }
      }
    } catch {
      // ignore migration errors
    }
  }

  private async getIdb(id: string): Promise<BoothRecord | null> {
    await this.migrateLegacyLocalStorage();
    const db = await this.openDb();
    if (!db) {
      const raw = JSON.parse(localStorage.getItem(LEGACY_PREFIX + id) || 'null');
      return raw ? this.normalizeRecord(id, raw) : null;
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_BOOTHS, 'readonly');
        const req = tx.objectStore(STORE_BOOTHS).get(id);
        req.onsuccess = () => resolve((req.result as BoothRecord | undefined) ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  private async putIdb(record: BoothRecord): Promise<void> {
    const db = await this.openDb();
    if (!db) {
      localStorage.setItem(LEGACY_PREFIX + record.id, JSON.stringify(record));
      return;
    }
    await new Promise<void>((resolve, reject) => {
      try {
        const tx = db.transaction(STORE_BOOTHS, 'readwrite');
        tx.objectStore(STORE_BOOTHS).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || makeError('Failed to save to IndexedDB'));
      } catch (err) {
        reject(err);
      }
    });
  }

  public async listLocal(): Promise<BoothRecord[]> {
    await this.migrateLegacyLocalStorage();
    const db = await this.openDb();
    if (!db) {
      const items: BoothRecord[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(LEGACY_PREFIX)) {
          const id = k.slice(LEGACY_PREFIX.length);
          const raw = JSON.parse(localStorage.getItem(k) || 'null');
          if (raw) items.push(this.normalizeRecord(id, raw));
        }
      }
      return items.sort((a, b) => b.updatedAt - a.updatedAt);
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_BOOTHS, 'readonly');
        const req = tx.objectStore(STORE_BOOTHS).getAll();
        req.onsuccess = () => {
          const res = (req.result as BoothRecord[] | undefined) ?? [];
          resolve(res.sort((a, b) => b.updatedAt - a.updatedAt));
        };
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }

  public async deleteLocal(id: string): Promise<void> {
    const db = await this.openDb();
    if (!db) {
      localStorage.removeItem(LEGACY_PREFIX + id);
      return;
    }
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_BOOTHS, 'readwrite');
        tx.objectStore(STORE_BOOTHS).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  private normalizeRecord(id: string, raw: Record<string, unknown>): BoothRecord {
    const now = Date.now();
    return {
      id,
      host: Array.isArray(raw.host) ? (raw.host as string[]) : [],
      guest: Array.isArray(raw.guest) ? (raw.guest as string[]) : null,
      heart: cleanHeart(raw.heart),
      createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : now,
      updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : now,
      captions: Array.isArray(raw.captions)
        ? raw.captions.filter((c): c is string => typeof c === 'string')
        : undefined,
    };
  }

  public async detect(): Promise<StorageBackend> {
    if (window.location.protocol === 'file:') {
      this.mode = 'local';
      return this.mode;
    }
    // Check if the local Node LAN server injected a capability meta tag or if api/booth responds.
    const meta = document.querySelector('meta[name="otherhalf-api"]');
    const shouldProbe =
      meta?.getAttribute('content') === '1' ||
      (window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1');

    if (!shouldProbe) {
      this.mode = 'local';
      return this.mode;
    }

    try {
      const r = await fetch('api/booth?ping=1', { cache: 'no-store' });
      const ct = r.headers.get('content-type') || '';
      if (r.ok && ct.includes('application/json')) {
        const j = await r.json();
        if (j && j.ok && j.blob) {
          this.serverInfo = {
            lanUrl: typeof j.lanUrl === 'string' ? j.lanUrl : undefined,
            cloud: Boolean(j.cloud) && !j.localServer,
          };
          this.mode = 'api';
          return this.mode;
        }
      }
    } catch {
      // No backend available; offline local mode.
    }
    this.mode = 'local';
    return this.mode;
  }

  private async callApi<T>(method: string, query: string, body?: unknown): Promise<T> {
    const r = await fetch(`api/booth${query}`, {
      method,
      cache: 'no-store',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      throw makeError(j.error || 'request failed', r.status);
    }
    return j as T;
  }

  public async create(frames: string[], captions?: string[]): Promise<string> {
    const now = Date.now();
    if (this.mode === 'api') {
      const res = await this.callApi<{ id: string }>('POST', '', {
        role: 'host',
        frames,
        captions,
      });
      // Mirror into local IndexedDB too so the strip stays available offline later.
      await this.putIdb({
        id: res.id,
        host: frames,
        guest: null,
        heart: null,
        createdAt: now,
        updatedAt: now,
        captions,
      }).catch(() => {});
      this.notifyUpdated(res.id);
      return res.id;
    }

    const id = generateBoothId();
    const record: BoothRecord = {
      id,
      host: frames,
      guest: null,
      heart: null,
      createdAt: now,
      updatedAt: now,
      captions,
    };
    await this.putIdb(record);
    this.notifyUpdated(id);
    return id;
  }

  public async status(id: string): Promise<BoothStatus> {
    if (this.mode === 'api') {
      return this.callApi<BoothStatus>('GET', `?id=${encodeURIComponent(id)}&status=1`);
    }
    const d = await this.getIdb(id);
    if (!d) throw makeError('not found', 404);
    return { host: true, guest: !!d.guest };
  }

  public async get(id: string): Promise<BoothRecord> {
    if (this.mode === 'api') {
      const d = await this.callApi<Record<string, unknown>>(
        'GET',
        `?id=${encodeURIComponent(id)}`,
      );
      const rec = this.normalizeRecord(id, d);
      if (rec.host.length) {
        await this.putIdb(rec).catch(() => {});
      }
      return rec;
    }
    const d = await this.getIdb(id);
    if (!d) throw makeError('not found', 404);
    return d;
  }

  public async finish(
    id: string,
    frames: string[],
    heart: HeartPosition | null,
  ): Promise<{ ok: boolean }> {
    if (this.mode === 'api') {
      const res = await this.callApi<{ ok: boolean }>('POST', '', {
        role: 'guest',
        id,
        frames,
        heart,
      });
      const existing = await this.getIdb(id);
      if (existing) {
        await this.putIdb({
          ...existing,
          guest: frames,
          heart: cleanHeart(heart),
          updatedAt: Date.now(),
        }).catch(() => {});
      }
      this.notifyUpdated(id);
      return res;
    }

    const existing = await this.getIdb(id);
    if (!existing) throw makeError('not found', 404);
    const updated: BoothRecord = {
      ...existing,
      guest: frames,
      heart: cleanHeart(heart),
      updatedAt: Date.now(),
    };
    await this.putIdb(updated);
    this.notifyUpdated(id);
    return { ok: true };
  }

  public async saveImportedRecord(rawText: string): Promise<BoothRecord> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw makeError('This file is not a valid .otherhalf booth file.');
    }
    if (!parsed || typeof parsed !== 'object') {
      throw makeError('Invalid booth file format.');
    }
    const obj = parsed as Record<string, unknown>;
    if (!Array.isArray(obj.host) || obj.host.length !== 4) {
      throw makeError('Booth file is missing the 4 host photos.');
    }
    if (!obj.host.every((item) => typeof item === 'string' && item.startsWith('data:image/'))) {
      throw makeError('Booth file contains invalid image data.');
    }
    if (
      obj.guest !== null &&
      obj.guest !== undefined &&
      (!Array.isArray(obj.guest) ||
        obj.guest.length !== 4 ||
        !obj.guest.every((item) => typeof item === 'string' && item.startsWith('data:image/')))
    ) {
      throw makeError('Booth file contains invalid friend image data.');
    }

    const id =
      typeof obj.id === 'string' && /^[a-z0-9_-]{6,32}$/i.test(obj.id)
        ? obj.id
        : generateBoothId();

    const record = this.normalizeRecord(id, obj);
    await this.putIdb(record);
    this.notifyUpdated(id);
    return record;
  }

  public exportRecordPayload(record: BoothRecord): string {
    return JSON.stringify(
      {
        format: 'other-half-booth-v1',
        ...record,
      },
      null,
      2,
    );
  }
}

export const boothStore = new BoothStorageService();
