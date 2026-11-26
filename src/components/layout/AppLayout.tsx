import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { cn, formatCurrency, matches } from '@/lib/utils';
import { isActive, Link, navigate, useLocation } from '@/router/router';
import { useAppData } from '@/store/appStore';
import { useNotifications, markNotificationsRead } from '@/hooks/useNotifications';
import { Dropdown } from '../ui/dropdown';
import { Dialog } from '../ui/dialog';
import { Kbd } from '../ui/card';
import { StatusBadge } from '../ui/misc';
import { withTotals } from '@/lib/analytics';
import { effectivePromoStatus } from '@/lib/economics';
import {
  IconBell,
  IconBuilding,
  IconChart,
  IconDashboard,
  IconFile,
  IconFilePlus,
  IconFiles,
  IconFolderPlus,
  IconMore,
  IconPackage,
  IconPlus,
  IconSearch,
  IconSettings,
  IconUser,
  IconUsers,
  IconSuccess,
  IconWarning,
  IconInfo,
  IconError,
  IconDatabase,
  IconX,
  IconWallet,
  IconTag,
  IconTarget,
} from '../icons';

export const NAV = [
  { to: '/', label: 'Dashboard', icon: IconDashboard },
  { to: '/orcamentos/novo', label: 'Novo orçamento', icon: IconFilePlus },
  { to: '/orcamentos', label: 'Orçamentos', icon: IconFiles },
  { to: '/clientes', label: 'Clientes', icon: IconUsers },
  { to: '/produtos', label: 'Produtos e margens', icon: IconWallet },
  { to: '/promocoes', label: 'Promoções', icon: IconTag },
  { to: '/marketing', label: 'Marketing', icon: IconTarget },
  { to: '/servicos', label: 'Serviços da agência', icon: IconPackage },
  { to: '/relatorios', label: 'Relatórios', icon: IconChart },
  { to: '/configuracoes', label: 'Configurações', icon: IconSettings },
];

function navActive(to: string, path: string) {
  if (to === '/orcamentos') return isActive(to, path) && path !== '/orcamentos/novo';
  return isActive(to, path);
}

function BrandMark({ compact }: { compact?: boolean }) {
  const s = useAppData((d) => d.settings);
  return (
    <Link to="/" className="flex min-w-0 items-center gap-2.5">
      {s.logo ? (
        <img src={s.logo} alt="" className="size-8 shrink-0 rounded-lg object-contain" />
      ) : (
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand text-sm font-bold text-white shadow-sm shadow-brand/30">{s.companyName.slice(0, 1).toUpperCase()}</span>
      )}
      {!compact && (
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold tracking-tight text-slate-900">{s.companyName}</span>
          <span className="block truncate text-[11px] text-slate-500">Gestão de orçamentos</span>
        </span>
      )}
    </Link>
  );
}

function Sidebar() {
  const { path } = useLocation();
  const quotes = useAppData((d) => d.quotes);
  const pending = quotes.filter((q) => q.status === 'sent' || q.status === 'viewed').length;
  const promotions = useAppData((d) => d.promotions);
  const activePromos = promotions.filter((p) => effectivePromoStatus(p) === 'active').length;
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200/80 bg-white/80 backdrop-blur-xl lg:flex">
      <div className="flex h-16 items-center px-5">
        <BrandMark />
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2" aria-label="Navegação principal">
        <p className="px-3 pb-2 pt-3 text-[11px] font-medium uppercase tracking-wider text-slate-400">Menu</p>
        {NAV.map((item) => {
          const active = navActive(item.to, path);
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'group flex items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] font-medium transition-colors',
                active ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
              )}
            >
              <Icon className={cn('size-[18px] shrink-0', active ? 'text-white' : 'text-slate-400 group-hover:text-slate-600')} />
              <span className="flex-1 truncate">{item.label}</span>
              {item.to === '/promocoes' && activePromos > 0 && (
                <span className={cn('rounded-full px-1.5 text-[11px] font-semibold tabular-nums', active ? 'bg-white/20 text-white' : 'bg-emerald-50 text-emerald-700')}>{activePromos}</span>
              )}
              {item.to === '/orcamentos' && pending > 0 && (
                <span className={cn('rounded-full px-1.5 text-[11px] font-semibold tabular-nums', active ? 'bg-white/20 text-white' : 'bg-brand/10 text-brand')}>{pending}</span>
              )}
            </Link>
          );
        })}
      </nav>
      <div className="m-3 rounded-xl border border-slate-200/80 bg-gradient-to-br from-slate-50 to-white p-4">
        <div className="flex items-center gap-2 text-[13px] font-medium text-slate-800">
          <IconDatabase className="size-4 text-brand" />
          Dados guardados localmente
        </div>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">Tudo fica neste navegador. Faça backups regulares em Configurações.</p>
        <Link to="/configuracoes?tab=dados" className="mt-2 inline-block text-xs font-medium text-brand hover:underline">
          Gerir dados →
        </Link>
      </div>
    </aside>
  );
}

function MobileNav() {
  const { path } = useLocation();
  const [more, setMore] = useState(false);
  const primary = [NAV[0], NAV[2], NAV[1], NAV[3]];
  const rest = NAV.filter((n) => !primary.includes(n));
  return (
    <>
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden" aria-label="Navegação">
        <div className="grid grid-cols-5">
          {primary.map((item) => {
            const active = navActive(item.to, path);
            const Icon = item.icon;
            const isNew = item.to === '/orcamentos/novo';
            return (
              <Link key={item.to} to={item.to} aria-current={active ? 'page' : undefined} className="flex flex-col items-center gap-1 py-2 text-[10.5px] font-medium">
                {isNew ? (
                  <span className="-mt-5 grid size-12 place-items-center rounded-2xl bg-brand text-white shadow-lg shadow-brand/30">
                    <IconPlus className="size-5" />
                  </span>
                ) : (
                  <Icon className={cn('size-5', active ? 'text-brand' : 'text-slate-400')} />
                )}
                <span className={active ? 'text-slate-900' : 'text-slate-500'}>{isNew ? 'Novo' : item.label === 'Dashboard' ? 'Início' : item.label}</span>
              </Link>
            );
          })}
          <button type="button" onClick={() => setMore(true)} className="flex flex-col items-center gap-1 py-2 text-[10.5px] font-medium text-slate-500">
            <IconMore className="size-5 text-slate-400" />
            Mais
          </button>
        </div>
      </nav>
      <Dialog open={more} onClose={() => setMore(false)} title="Mais opções">
        <div className="grid grid-cols-3 gap-3">
          {rest.map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.to} to={item.to} onClick={() => setMore(false)} className="flex flex-col items-center gap-2 rounded-xl border border-slate-200 p-4 text-center text-xs font-medium text-slate-700 active:bg-slate-50">
                <Icon className="size-5 text-brand" />
                {item.label}
              </Link>
            );
          })}
        </div>
      </Dialog>
    </>
  );
}

function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const data = useAppData();
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  useEffect(() => {
    if (open) {
      setQ('');
      setActive(0);
    }
  }, [open]);

  const results = useMemo(() => {
    const out: { group: string; id: string; title: string; sub: string; href: string; right?: ReactNode; icon: ReactNode }[] = [];
    const query = q.trim();
    const quotes = data.quotes.filter((x) => matches(query, x.number, x.client.company, x.client.contact, x.title)).slice(0, query ? 6 : 4);
    quotes.forEach((x) =>
      out.push({
        group: 'Orçamentos',
        id: x.id,
        title: `${x.number} · ${x.client.company}`,
        sub: `${x.title || 'Sem título'} — ${formatCurrency(withTotals(x).value, x.currency)}`,
        href: `/orcamentos/${x.id}`,
        right: <StatusBadge status={x.status} />,
        icon: <IconFile />,
      }),
    );
    if (query) {
      data.clients
        .filter((c) => matches(query, c.company, c.contact, c.email, c.phone, c.nif))
        .slice(0, 5)
        .forEach((c) => out.push({ group: 'Clientes', id: c.id, title: c.company, sub: [c.contact, c.email].filter(Boolean).join(' · '), href: `/clientes/${c.id}`, icon: <IconBuilding /> }));
      data.plans
        .filter((p) => matches(query, data.products.find((x) => x.id === p.productId)?.name, p.name, p.market))
        .slice(0, 5)
        .forEach((p) =>
          out.push({
            group: 'Produtos',
            id: p.id,
            title: `${data.products.find((x) => x.id === p.productId)?.name ?? ''} ${p.name} · ${p.market}`,
            sub: `${formatCurrency(p.monthlyPrice, p.currency)}/mês · setup ${formatCurrency(p.setupPrice, p.currency)}`,
            href: '/produtos',
            icon: <IconWallet />,
          }),
        );
      data.campaigns
        .filter((c) => matches(query, c.name))
        .slice(0, 4)
        .forEach((c) => out.push({ group: 'Campanhas', id: c.id, title: c.name, sub: c.market, href: `/marketing/${c.id}`, icon: <IconTarget /> }));
      data.services
        .filter((s) => matches(query, s.name, s.description))
        .slice(0, 5)
        .forEach((s) =>
          out.push({ group: 'Serviços', id: s.id, title: s.name, sub: formatCurrency(s.promoPrice ?? s.price, data.settings.currency) + (s.billing === 'monthly' ? '/mês' : ''), href: `/servicos?editar=${s.id}`, icon: <IconPackage /> }),
        );
    }
    NAV.filter((n) => matches(query, n.label)).forEach((n) => {
      const Icon = n.icon;
      out.push({ group: 'Navegar', id: n.to, title: n.label, sub: 'Ir para a página', href: n.to, icon: <Icon /> });
    });
    return out;
  }, [q, data]);

  useEffect(() => setActive(0), [q]);

  const go = (href: string) => {
    onClose();
    void navigate(href);
  };

  let lastGroup = '';
  return (
    <Dialog open={open} onClose={onClose} size="lg" className="sm:mt-[-12vh]">
      <div className="-mx-5 -mt-5 border-b border-slate-100 px-5 sm:-mx-6 sm:px-6">
        <div className="flex items-center gap-3">
          <IconSearch className="size-4 shrink-0 text-slate-400" />
          <input
            data-autofocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActive((a) => Math.min(results.length - 1, a + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActive((a) => Math.max(0, a - 1));
              } else if (e.key === 'Enter' && results[active]) {
                go(results[active].href);
              }
            }}
            placeholder="Pesquisar orçamentos, clientes, serviços…"
            className="h-14 w-full bg-transparent text-[15px] text-slate-900 outline-none placeholder:text-slate-400"
            aria-label="Pesquisa global"
          />
          <button onClick={onClose} className="grid size-7 place-items-center rounded-md text-slate-400 hover:bg-slate-100" aria-label="Fechar pesquisa">
            <IconX className="size-4" />
          </button>
        </div>
      </div>
      <div className="-mx-3 max-h-[60vh] overflow-y-auto pt-2" role="listbox">
        {results.length === 0 && <p className="px-3 py-10 text-center text-sm text-slate-500">Sem resultados para “{q}”.</p>}
        {results.map((r, i) => {
          const header = r.group !== lastGroup ? r.group : null;
          lastGroup = r.group;
          return (
            <div key={`${r.group}-${r.id}`}>
              {header && <p className="px-3 pb-1 pt-3 text-[11px] font-medium uppercase tracking-wider text-slate-400">{header}</p>}
              <button
                type="button"
                role="option"
                aria-selected={i === active}
                onMouseEnter={() => setActive(i)}
                onClick={() => go(r.href)}
                className={cn('flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left', i === active ? 'bg-slate-100' : '')}
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white text-slate-500 ring-1 ring-slate-200 [&_svg]:size-4">{r.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-medium text-slate-900">{r.title}</span>
                  <span className="block truncate text-xs text-slate-500">{r.sub}</span>
                </span>
                {r.right}
              </button>
            </div>
          );
        })}
      </div>
      <div className="-mx-5 -mb-5 mt-3 hidden items-center gap-4 border-t border-slate-100 px-5 py-2.5 text-[11px] text-slate-500 sm:flex sm:-mx-6 sm:px-6">
        <span className="flex items-center gap-1">
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd> navegar
        </span>
        <span className="flex items-center gap-1">
          <Kbd>Enter</Kbd> abrir
        </span>
        <span className="flex items-center gap-1">
          <Kbd>Esc</Kbd> fechar
        </span>
      </div>
    </Dialog>
  );
}

const notifIcon = {
  warning: <IconWarning className="text-amber-500" />,
  success: <IconSuccess className="text-emerald-500" />,
  info: <IconInfo className="text-blue-500" />,
  danger: <IconError className="text-rose-500" />,
};

function Notifications() {
  const { list, unread } = useNotifications();
  return (
    <Dropdown
      width={360}
      trigger={(p) => (
        <button {...p} type="button" className="relative grid size-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900" aria-label={`Notificações${unread ? ` (${unread} por ler)` : ''}`}>
          <IconBell className="size-[18px]" />
          {unread > 0 && <span className="absolute right-1.5 top-1.5 grid min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[9.5px] font-bold leading-4 text-white ring-2 ring-white">{unread > 9 ? '9+' : unread}</span>}
        </button>
      )}
    >
      {(close) => (
        <div>
          <div className="flex items-center justify-between px-2.5 pb-2 pt-1.5">
            <p className="text-sm font-semibold text-slate-900">Notificações</p>
            {unread > 0 && (
              <button type="button" className="text-xs font-medium text-brand hover:underline" onClick={() => markNotificationsRead(list.map((n) => n.id))}>
                Marcar todas como lidas
              </button>
            )}
          </div>
          {list.length === 0 ? (
            <p className="px-3 py-8 text-center text-[13px] text-slate-500">Sem notificações. Está tudo em dia.</p>
          ) : (
            <div className="max-h-96 space-y-0.5 overflow-y-auto">
              {list.slice(0, 20).map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    markNotificationsRead([n.id]);
                    close();
                    void navigate(n.href);
                  }}
                  className={cn('flex w-full items-start gap-3 rounded-lg px-2.5 py-2.5 text-left hover:bg-slate-50 [&_svg]:size-4', !n.read && 'bg-brand/[0.04]')}
                >
                  <span className="mt-0.5">{notifIcon[n.kind]}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-medium text-slate-900">{n.title}</span>
                    <span className="block text-xs text-slate-500">{n.description}</span>
                  </span>
                  {!n.read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-brand" />}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </Dropdown>
  );
}

function Topbar({ onSearch }: { onSearch: () => void }) {
  const s = useAppData((d) => d.settings);
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl">
      <div className="flex h-14 items-center gap-3 px-4 sm:h-16 sm:px-6 lg:px-8">
        <div className="lg:hidden">
          <BrandMark compact />
        </div>
        <button
          type="button"
          onClick={onSearch}
          className="group flex h-9 min-w-0 flex-1 items-center gap-2.5 rounded-lg bg-slate-100/80 px-3 text-left text-[13px] text-slate-500 ring-1 ring-inset ring-transparent transition hover:bg-white hover:ring-slate-200 sm:max-w-md"
          aria-label="Abrir pesquisa global"
        >
          <IconSearch className="size-4 shrink-0" />
          <span className="flex-1 truncate">Pesquisar…</span>
          <span className="hidden items-center gap-1 sm:flex">
            <Kbd>Ctrl</Kbd>
            <Kbd>K</Kbd>
          </span>
        </button>
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <Dropdown
            width={230}
            items={[
              { label: 'Novo orçamento', icon: <IconFilePlus />, onSelect: () => navigate('/orcamentos/novo'), hint: 'N' },
              { label: 'Novo cliente', icon: <IconUser />, onSelect: () => navigate('/clientes?novo=1') },
              { label: 'Novo serviço', icon: <IconFolderPlus />, onSelect: () => navigate('/servicos?novo=1') },
              { label: 'Nova campanha', icon: <IconTarget />, onSelect: () => navigate('/marketing?nova=1') },
              { label: 'Promoções / Black Friday', icon: <IconTag />, onSelect: () => navigate('/promocoes') },
            ]}
            trigger={(p) => (
              <button {...p} type="button" className="hidden h-9 items-center gap-1.5 rounded-lg bg-brand px-3 text-[13px] font-medium text-white shadow-sm shadow-brand/20 hover:bg-brand/90 sm:inline-flex" aria-label="Ação rápida">
                <IconPlus className="size-4" />
                Criar
              </button>
            )}
          />
          <Notifications />
          <Dropdown
            width={240}
            trigger={(p) => (
              <button {...p} type="button" className="flex items-center gap-2 rounded-lg p-1 hover:bg-slate-100" aria-label="Perfil do utilizador">
                <span className="grid size-8 place-items-center rounded-full bg-gradient-to-br from-brand to-slate-900 text-xs font-semibold text-white">
                  {s.userName
                    .split(' ')
                    .map((p) => p[0])
                    .slice(0, 2)
                    .join('')
                    .toUpperCase()}
                </span>
                <span className="hidden text-left xl:block">
                  <span className="block text-[13px] font-medium leading-tight text-slate-900">{s.userName}</span>
                  <span className="block text-[11px] leading-tight text-slate-500">{s.userRole}</span>
                </span>
              </button>
            )}
            items={[
              { label: 'Perfil e empresa', icon: <IconUser />, onSelect: () => navigate('/configuracoes') },
              { label: 'Backup e dados', icon: <IconDatabase />, onSelect: () => navigate('/configuracoes?tab=dados') },
              { label: 'Relatórios', icon: <IconChart />, onSelect: () => navigate('/relatorios') },
            ]}
          />
        </div>
      </div>
    </header>
  );
}

export function AppLayout({ children }: { children: ReactNode }) {
  const [search, setSearch] = useState(false);
  const searchRef = useRef(setSearch);
  searchRef.current = setSearch;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current(true);
      }
      const tag = (e.target as HTMLElement)?.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target as HTMLElement)?.isContentEditable;
      if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && e.key === '/' && !document.querySelector('[role=dialog]')) {
        e.preventDefault();
        searchRef.current(true);
      }
      if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'n' && !document.querySelector('[role=dialog]')) {
        void navigate('/orcamentos/novo');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="min-h-dvh bg-canvas">
      <Sidebar />
      <div className="lg:pl-64">
        <Topbar onSearch={() => setSearch(true)} />
        <main className="mx-auto w-full max-w-[1400px] px-4 pb-28 pt-5 sm:px-6 sm:pt-7 lg:px-8 lg:pb-12">{children}</main>
      </div>
      <MobileNav />
      <CommandPalette open={search} onClose={() => setSearch(false)} />
    </div>
  );
}
