import type { AppData } from '@/types';
import type { BackupAdapter, BackupEntry, StorageAdapter } from './StorageAdapter';
import { idb, STORE_BACKUPS, STORE_FILES } from './indexedDb';
import { uid } from '@/lib/utils';

const PREFIX = 'orcamentos:v1:';
const KEYS = {
  meta: `${PREFIX}meta`,
  categories: `${PREFIX}categories`,
  services: `${PREFIX}services`,
  clients: `${PREFIX}clients`,
  quotes: `${PREFIX}quotes`,
  settings: `${PREFIX}settings`,
  products: `${PREFIX}products`,
  plans: `${PREFIX}plans`,
  costs: `${PREFIX}costs`,
  promotions: `${PREFIX}promotions`,
  campaigns: `${PREFIX}campaigns`,
} as const;
const LOGO_KEY = 'logo';

function readJSON<T>(key: string): T | null {
  const raw = localStorage.getItem(key);
  if (raw === null) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    console.warn(`[storage] Valor corrompido em ${key}; a ignorar.`);
    return null;
  }
}

function writeJSON(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    if (err instanceof DOMException && (err.name === 'QuotaExceededError' || err.code === 22)) {
      throw new Error('Espaço de armazenamento local esgotado. Exporte e limpe dados antigos.');
    }
    throw err;
  }
}

/**
 * Persistência local: coleções em LocalStorage (uma chave por coleção, para escrita parcial e leitura rápida)
 * e o logótipo (ficheiro) em IndexedDB.
 */
export class LocalStorageAdapter implements StorageAdapter {
  private lastSaved: Partial<Record<keyof typeof KEYS, string>> = {};
  private lastLogo: string | null | undefined;

  async load(): Promise<AppData | null> {
    const meta = readJSON<{ version: number }>(KEYS.meta);
    if (!meta) return null;
    const settings = readJSON<AppData['settings']>(KEYS.settings);
    if (!settings) return null;
    let logo: string | null = null;
    try {
      logo = (await idb.get<string>(STORE_FILES, LOGO_KEY)) ?? null;
    } catch {
      logo = null;
    }
    this.lastLogo = logo;
    const data: AppData = {
      version: meta.version,
      categories: readJSON(KEYS.categories) ?? [],
      services: readJSON(KEYS.services) ?? [],
      clients: readJSON(KEYS.clients) ?? [],
      quotes: readJSON(KEYS.quotes) ?? [],
      settings: { ...settings, logo },
      // undefined em dados v1 → a migração acrescenta os dados de negócio
      products: readJSON(KEYS.products) ?? (undefined as never),
      plans: readJSON(KEYS.plans) ?? [],
      costs: readJSON(KEYS.costs) ?? (undefined as never),
      promotions: readJSON(KEYS.promotions) ?? [],
      campaigns: readJSON(KEYS.campaigns) ?? [],
    };
    return data;
  }

  async save(data: AppData): Promise<void> {
    const { logo, ...settings } = data.settings;
    const chunks: [keyof typeof KEYS, unknown][] = [
      ['meta', { version: data.version, savedAt: new Date().toISOString() }],
      ['categories', data.categories],
      ['services', data.services],
      ['clients', data.clients],
      ['quotes', data.quotes],
      ['settings', settings],
      ['products', data.products],
      ['plans', data.plans],
      ['costs', data.costs],
      ['promotions', data.promotions],
      ['campaigns', data.campaigns],
    ];
    for (const [name, value] of chunks) {
      const serialized = JSON.stringify(value);
      if (name !== 'meta' && this.lastSaved[name] === serialized) continue; // só escreve o que mudou
      writeJSON(KEYS[name], value);
      this.lastSaved[name] = serialized;
    }
    if (logo !== this.lastLogo) {
      if (logo) await idb.put(STORE_FILES, logo, LOGO_KEY);
      else await idb.delete(STORE_FILES, LOGO_KEY);
      this.lastLogo = logo;
    }
  }

  async clear(): Promise<void> {
    Object.values(KEYS).forEach((k) => localStorage.removeItem(k));
    this.lastSaved = {};
    this.lastLogo = undefined;
    try {
      await idb.delete(STORE_FILES, LOGO_KEY);
    } catch {
      /* IndexedDB indisponível */
    }
  }

  subscribe(onExternalChange: () => void): () => void {
    const handler = (e: StorageEvent) => {
      if (e.key && e.key.startsWith(PREFIX)) {
        this.lastSaved = {};
        onExternalChange();
      }
    };
    window.addEventListener('storage', handler);
    return () => window.removeEventListener('storage', handler);
  }
}

/** Backups (snapshots completos) guardados em IndexedDB. */
export class IndexedDbBackupAdapter implements BackupAdapter {
  async list(): Promise<BackupEntry[]> {
    const all = await idb.getAll<BackupEntry>(STORE_BACKUPS);
    return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async create(data: AppData, label: string): Promise<BackupEntry> {
    const json = JSON.stringify(data);
    const entry: BackupEntry = {
      id: uid('bkp'),
      label,
      createdAt: new Date().toISOString(),
      size: json.length,
      counts: { quotes: data.quotes.length, clients: data.clients.length, services: data.services.length },
      data: JSON.parse(json),
    };
    await idb.put(STORE_BACKUPS, entry);
    return entry;
  }

  async remove(id: string): Promise<void> {
    await idb.delete(STORE_BACKUPS, id);
  }
}
