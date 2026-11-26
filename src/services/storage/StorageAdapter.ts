import type { AppData } from '@/types';

/**
 * Contrato de persistência da aplicação.
 *
 * A UI e o store nunca falam diretamente com LocalStorage/IndexedDB — só com este contrato.
 * Para migrar para uma API real basta criar, por exemplo, um `ApiStorageAdapter`
 * que implemente estes métodos com `fetch()` e registá-lo em `services/storage/index.ts`.
 */
export interface StorageAdapter {
  /** Carrega todos os dados. Devolve null se ainda não existir nada guardado. */
  load(): Promise<AppData | null>;
  /** Persiste o estado completo. */
  save(data: AppData): Promise<void>;
  /** Elimina todos os dados guardados. */
  clear(): Promise<void>;
  /** Subscreve alterações feitas noutro separador/janela (opcional). */
  subscribe?(onExternalChange: () => void): () => void;
}

export interface BackupEntry {
  id: string;
  label: string;
  createdAt: string;
  size: number;
  counts: { quotes: number; clients: number; services: number };
  data: AppData;
}

export interface BackupAdapter {
  list(): Promise<BackupEntry[]>;
  create(data: AppData, label: string): Promise<BackupEntry>;
  remove(id: string): Promise<void>;
}
