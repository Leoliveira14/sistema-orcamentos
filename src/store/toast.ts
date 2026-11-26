import { createStore } from './createStore';
import { uid } from '@/lib/utils';

export type ToastVariant = 'success' | 'error' | 'info' | 'warning' | 'loading';
export interface Toast {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
  duration: number;
}

export const toastStore = createStore<Toast[]>([]);

function push(variant: ToastVariant, title: string, description?: string, duration = 3800): string {
  const id = uid('t');
  toastStore.set((list) => [...list.slice(-4), { id, title, description, variant, duration }]);
  if (duration > 0) setTimeout(() => dismiss(id), duration);
  return id;
}

export function dismiss(id: string) {
  toastStore.set((list) => list.filter((t) => t.id !== id));
}

function update(id: string, variant: ToastVariant, title: string, description?: string, duration = 3800) {
  toastStore.set((list) => list.map((t) => (t.id === id ? { ...t, variant, title, description, duration } : t)));
  if (duration > 0) setTimeout(() => dismiss(id), duration);
}

export const toast = {
  success: (title: string, description?: string) => push('success', title, description),
  error: (title: string, description?: string) => push('error', title, description, 6000),
  info: (title: string, description?: string) => push('info', title, description),
  warning: (title: string, description?: string) => push('warning', title, description, 5000),
  loading: (title: string, description?: string) => push('loading', title, description, 0),
  update,
  dismiss,
  /** Executa uma promessa mostrando estados de carregamento, sucesso e erro. */
  async promise<T>(p: Promise<T>, msgs: { loading: string; success: string; error?: string }): Promise<T> {
    const id = push('loading', msgs.loading, undefined, 0);
    try {
      const r = await p;
      update(id, 'success', msgs.success);
      return r;
    } catch (err) {
      update(id, 'error', msgs.error ?? 'Ocorreu um erro', err instanceof Error ? err.message : String(err), 6000);
      throw err;
    }
  },
};
