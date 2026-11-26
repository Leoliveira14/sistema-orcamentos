import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { toastStore, dismiss, type ToastVariant } from '@/store/toast';
import { closeConfirm, confirmStore } from '@/store/confirm';
import { Dialog } from './dialog';
import { Button } from './button';
import { Input } from './form';
import { IconAlert, IconError, IconInfo, IconLoader, IconSuccess, IconWarning, IconX } from '../icons';

const toastIcon: Record<ToastVariant, { icon: typeof IconSuccess; className: string }> = {
  success: { icon: IconSuccess, className: 'text-emerald-500' },
  error: { icon: IconError, className: 'text-rose-500' },
  info: { icon: IconInfo, className: 'text-blue-500' },
  warning: { icon: IconWarning, className: 'text-amber-500' },
  loading: { icon: IconLoader, className: 'text-slate-400 animate-spin' },
};

export function Toaster() {
  const toasts = toastStore.useStore();
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-[70] flex flex-col items-center gap-2 px-4 lg:bottom-6 lg:right-6 lg:left-auto lg:items-end">
      {toasts.map((t) => {
        const { icon: Icon, className } = toastIcon[t.variant];
        return (
          <div
            key={t.id}
            role={t.variant === 'error' ? 'alert' : 'status'}
            className="pointer-events-auto flex w-full max-w-sm animate-slide-up items-start gap-3 rounded-xl border border-slate-200/80 bg-white p-3.5 pr-2.5 shadow-popover"
          >
            <Icon className={cn('mt-0.5 size-[18px] shrink-0', className)} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-slate-900">{t.title}</p>
              {t.description && <p className="mt-0.5 text-[13px] text-slate-500">{t.description}</p>}
            </div>
            <button type="button" onClick={() => dismiss(t.id)} className="grid size-6 place-items-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Fechar notificação">
              <IconX className="size-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function ConfirmHost() {
  const s = confirmStore.useStore();
  const [typed, setTyped] = useState('');
  useEffect(() => {
    if (s.open) setTyped('');
  }, [s.open]);
  const blocked = !!s.typeToConfirm && typed.trim().toUpperCase() !== s.typeToConfirm.toUpperCase();
  return (
    <Dialog
      open={s.open}
      onClose={() => closeConfirm(false)}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={() => closeConfirm(false)}>
            {s.cancelLabel ?? 'Cancelar'}
          </Button>
          <Button data-autofocus={!s.typeToConfirm || undefined} variant={s.variant === 'destructive' ? 'destructive' : 'primary'} disabled={blocked} onClick={() => closeConfirm(true)}>
            {s.confirmLabel ?? 'Confirmar'}
          </Button>
        </>
      }
    >
      <div className="flex gap-4">
        <div className={cn('grid size-10 shrink-0 place-items-center rounded-full', s.variant === 'destructive' ? 'bg-rose-50 text-rose-600' : 'bg-brand/10 text-brand')}>
          <IconAlert className="size-5" />
        </div>
        <div className="min-w-0 pt-0.5">
          <h2 className="text-base font-semibold text-slate-900">{s.title}</h2>
          {s.description && <p className="mt-1 whitespace-pre-line text-sm text-slate-500">{s.description}</p>}
          {s.typeToConfirm && (
            <div className="mt-4">
              <p className="mb-1.5 text-xs text-slate-600">
                Escreva <strong className="font-semibold text-slate-900">{s.typeToConfirm}</strong> para confirmar.
              </p>
              <Input data-autofocus value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="Confirmação" />
            </div>
          )}
        </div>
      </div>
    </Dialog>
  );
}
