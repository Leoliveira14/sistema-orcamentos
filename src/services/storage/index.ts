import { IndexedDbBackupAdapter, LocalStorageAdapter } from './localStorageAdapter';
import type { BackupAdapter, StorageAdapter } from './StorageAdapter';

/**
 * Ponto único de configuração da persistência.
 * Para usar uma API real no futuro: `export const storage: StorageAdapter = new ApiStorageAdapter(baseUrl)`.
 */
export const storage: StorageAdapter = new LocalStorageAdapter();
export const backups: BackupAdapter = new IndexedDbBackupAdapter();

export type { StorageAdapter, BackupAdapter, BackupEntry } from './StorageAdapter';
