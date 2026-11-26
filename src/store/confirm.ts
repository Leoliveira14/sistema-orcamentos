import { createStore } from './createStore';

export interface ConfirmOptions {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'default' | 'destructive';
  /** Exige escrever esta palavra para confirmar (ações muito destrutivas). */
  typeToConfirm?: string;
}

interface ConfirmState extends ConfirmOptions {
  open: boolean;
  resolve?: (ok: boolean) => void;
}

export const confirmStore = createStore<ConfirmState>({ open: false, title: '' });

/** Diálogo de confirmação assíncrono: `if (await confirmDialog({...})) { ... }` */
export function confirmDialog(opts: ConfirmOptions): Promise<boolean> {
  const prev = confirmStore.get();
  prev.resolve?.(false);
  return new Promise((resolve) => {
    confirmStore.set({ ...opts, open: true, resolve });
  });
}

export function closeConfirm(ok: boolean) {
  const s = confirmStore.get();
  s.resolve?.(ok);
  confirmStore.set({ ...s, open: false, resolve: undefined });
}
