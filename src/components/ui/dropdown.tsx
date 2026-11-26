import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';

export interface MenuItem {
  label: ReactNode;
  icon?: ReactNode;
  onSelect?: () => void;
  destructive?: boolean;
  disabled?: boolean;
  separator?: boolean;
  hint?: ReactNode;
}

interface DropdownProps {
  trigger: (props: { onClick: () => void; 'aria-expanded': boolean; 'aria-haspopup': 'menu'; ref: (el: HTMLElement | null) => void }) => ReactNode;
  items?: MenuItem[];
  children?: ReactNode | ((close: () => void) => ReactNode);
  align?: 'start' | 'end';
  width?: number;
  className?: string;
}

/** Menu suspenso posicionado em "fixed" para não ser cortado por contentores com overflow. */
export function Dropdown({ trigger, items, children, align = 'end', width = 220, className }: DropdownProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; maxH: number } | null>(null);
  const triggerEl = useRef<HTMLElement | null>(null);
  const menuEl = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);

  const place = useCallback(() => {
    const t = triggerEl.current;
    if (!t) return;
    const r = t.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const w = Math.min(width, vw - 16);
    let left = align === 'end' ? r.right - w : r.left;
    left = Math.max(8, Math.min(left, vw - w - 8));
    const menuH = menuEl.current?.offsetHeight ?? 240;
    const spaceBelow = vh - r.bottom - 8;
    const openUp = spaceBelow < Math.min(menuH, 260) && r.top > spaceBelow;
    const top = openUp ? Math.max(8, r.top - Math.min(menuH, r.top - 16) - 6) : r.bottom + 6;
    setPos({ top, left, maxH: openUp ? r.top - 16 : spaceBelow - 6 });
  }, [align, width]);

  useLayoutEffect(() => {
    if (open) place();
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (menuEl.current?.contains(target) || triggerEl.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && menuEl.current) {
        e.preventDefault();
        const els = [...menuEl.current.querySelectorAll<HTMLElement>('[role=menuitem]:not([disabled])')];
        const i = els.indexOf(document.activeElement as HTMLElement);
        const next = e.key === 'ArrowDown' ? els[(i + 1) % els.length] : els[(i - 1 + els.length) % els.length];
        next?.focus();
      }
    };
    const onScroll = () => place();
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onScroll);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onScroll);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open, place]);

  return (
    <>
      {trigger({
        onClick: () => setOpen((o) => !o),
        'aria-expanded': open,
        'aria-haspopup': 'menu',
        ref: (el) => {
          triggerEl.current = el;
        },
      })}
      {open &&
        createPortal(
          <div
            ref={menuEl}
            role="menu"
            style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999, width: Math.min(width, window.innerWidth - 16), maxHeight: pos?.maxH }}
            className={cn('fixed z-[60] animate-scale-in overflow-y-auto rounded-xl border border-slate-200/80 bg-white p-1 shadow-popover', className)}
          >
            {typeof children === 'function' ? children(close) : children}
            {items?.map((item, i) =>
              item.separator ? (
                <div key={i} className="my-1 h-px bg-slate-100" />
              ) : (
                <button
                  key={i}
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  onClick={() => {
                    setOpen(false);
                    item.onSelect?.();
                  }}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium outline-none transition-colors disabled:opacity-40 [&_svg]:size-4 [&_svg]:shrink-0',
                    item.destructive ? 'text-rose-600 hover:bg-rose-50 focus:bg-rose-50' : 'text-slate-700 hover:bg-slate-100 focus:bg-slate-100',
                  )}
                >
                  {item.icon && <span className={item.destructive ? 'text-rose-500' : 'text-slate-400'}>{item.icon}</span>}
                  <span className="flex-1">{item.label}</span>
                  {item.hint && <span className="text-xs text-slate-400">{item.hint}</span>}
                </button>
              ),
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
