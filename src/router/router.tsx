import { useEffect, type AnchorHTMLAttributes, type MouseEvent, type ReactNode } from 'react';
import { createStore } from '@/store/createStore';
import { confirmDialog } from '@/store/confirm';

// Router por hash (#/rota): funciona em qualquer alojamento estático e ao abrir o ficheiro diretamente.

export interface Location {
  path: string;
  query: URLSearchParams;
}

function readLocation(): Location {
  const raw = window.location.hash.replace(/^#/, '') || '/';
  const [path, qs = ''] = raw.split('?');
  return { path: path.startsWith('/') ? path : `/${path}`, query: new URLSearchParams(qs) };
}

const locationStore = createStore<Location>(typeof window === 'undefined' ? { path: '/', query: new URLSearchParams() } : readLocation());

type Blocker = { when: () => boolean; message: string };
let blocker: Blocker | null = null;
let lastHash = typeof window === 'undefined' ? '' : window.location.hash;
let bypass = false;

/** Bloqueia a navegação enquanto houver alterações por guardar. */
export function useNavigationBlocker(when: boolean, message = 'Tem alterações por guardar. Pretende sair sem guardar?') {
  useEffect(() => {
    if (!when) return;
    const b: Blocker = { when: () => true, message };
    blocker = b;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      if (blocker === b) blocker = null;
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [when, message]);
}

async function shouldLeave(): Promise<boolean> {
  if (!blocker || !blocker.when()) return true;
  const ok = await confirmDialog({ title: 'Sair sem guardar?', description: blocker.message, confirmLabel: 'Sair sem guardar', variant: 'destructive' });
  if (ok) blocker = null;
  return ok;
}

if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', async () => {
    if (bypass) {
      bypass = false;
      lastHash = window.location.hash;
      locationStore.set(readLocation());
      return;
    }
    if (blocker && blocker.when()) {
      const target = window.location.hash;
      bypass = true;
      window.location.hash = lastHash; // repõe enquanto pergunta
      if (await shouldLeave()) {
        bypass = true;
        window.location.hash = target;
      }
      return;
    }
    lastHash = window.location.hash;
    locationStore.set(readLocation());
    window.scrollTo({ top: 0 });
  });
}

export async function navigate(to: string, opts: { replace?: boolean; force?: boolean } = {}) {
  if (!opts.force && !(await shouldLeave())) return;
  if (opts.force) blocker = null;
  const hash = `#${to.startsWith('/') ? to : `/${to}`}`;
  if (hash === window.location.hash) {
    locationStore.set(readLocation());
    return;
  }
  if (opts.replace) {
    history.replaceState(null, '', hash);
    lastHash = hash;
    locationStore.set(readLocation());
    window.scrollTo({ top: 0 });
  } else {
    bypass = true;
    window.location.hash = hash;
    window.scrollTo({ top: 0 });
  }
}

export function useLocation(): Location {
  return locationStore.useStore();
}

/** Faz corresponder um padrão como "/orcamentos/:id/editar". */
export function matchPath(pattern: string, path: string): Record<string, string> | null {
  const p = pattern.split('/').filter(Boolean);
  const a = path.split('/').filter(Boolean);
  if (p.length !== a.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(':')) params[p[i].slice(1)] = decodeURIComponent(a[i]);
    else if (p[i] !== a[i]) return null;
  }
  return params;
}

export function isActive(path: string, current: string): boolean {
  if (path === '/') return current === '/';
  return current === path || current.startsWith(`${path}/`);
}

type LinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & { to: string; children: ReactNode };

export function Link({ to, onClick, children, ...rest }: LinkProps) {
  const handle = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    void navigate(to);
  };
  return (
    <a href={`#${to}`} onClick={handle} {...rest}>
      {children}
    </a>
  );
}
