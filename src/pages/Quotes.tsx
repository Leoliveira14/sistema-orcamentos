import { useMemo, useState } from 'react';
import type { QuoteStatus } from '@/types';
import { useAppData } from '@/store/appStore';
import { useDebounced, usePagination, useQuotesWithTotals } from '@/hooks/common';
import { Link, navigate, useLocation } from '@/router/router';
import { STATUS_META, STATUS_ORDER } from '@/lib/status';
import { formatCurrency, formatDate, matches } from '@/lib/utils';
import { Card, EmptyState, PageHeader } from '@/components/ui/card';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/form';
import { Dropdown } from '@/components/ui/dropdown';
import { FilterChip, Pagination, StatusBadge } from '@/components/ui/misc';
import { confirmDeleteQuote, duplicateAndOpen, statusMenuItems } from '@/components/quote/QuoteActions';
import { downloadQuotePdf } from '@/features/pdf/actions';
import { IconCopy, IconEye, IconFileDown, IconFilePlus, IconFiles, IconMore, IconPencil, IconSearch, IconSort, IconTrash, IconX, IconRefresh } from '@/components/icons';
import type { QuoteWithTotals } from '@/lib/analytics';

type StatusFilter = 'all' | 'pending' | QuoteStatus;
type SortKey = 'date_desc' | 'date_asc' | 'value_desc' | 'value_asc' | 'client';

export default function Quotes() {
  const { query } = useLocation();
  const settings = useAppData((d) => d.settings);
  const categories = useAppData((d) => d.categories);
  const quotes = useQuotesWithTotals();
  const [search, setSearch] = useState(query.get('q') ?? '');
  const [status, setStatus] = useState<StatusFilter>((query.get('estado') as StatusFilter) || 'all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sort, setSort] = useState<SortKey>('date_desc');
  const [pageSize, setPageSize] = useState(10);
  const q = useDebounced(search, 150);
  const money = (v: number) => formatCurrency(v, settings.currency);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: quotes.length, pending: quotes.filter((x) => x.status === 'sent' || x.status === 'viewed').length };
    for (const s of STATUS_ORDER) c[s] = quotes.filter((x) => x.status === s).length;
    return c;
  }, [quotes]);

  const filtered = useMemo(() => {
    const list = quotes.filter(
      (x) =>
        (status === 'all' || (status === 'pending' ? x.status === 'sent' || x.status === 'viewed' : x.status === status)) &&
        (!from || x.issueDate >= from) &&
        (!to || x.issueDate <= to) &&
        matches(q, x.number, x.client.company, x.client.contact, x.client.email, x.title),
    );
    const sorters: Record<SortKey, (a: QuoteWithTotals, b: QuoteWithTotals) => number> = {
      date_desc: (a, b) => b.issueDate.localeCompare(a.issueDate) || b.createdAt.localeCompare(a.createdAt),
      date_asc: (a, b) => a.issueDate.localeCompare(b.issueDate) || a.createdAt.localeCompare(b.createdAt),
      value_desc: (a, b) => b.valueBase - a.valueBase,
      value_asc: (a, b) => a.valueBase - b.valueBase,
      client: (a, b) => a.client.company.localeCompare(b.client.company, 'pt'),
    };
    return [...list].sort(sorters[sort]);
  }, [quotes, status, from, to, q, sort]);

  const pg = usePagination(filtered, pageSize, `${status}|${from}|${to}|${q}|${sort}|${pageSize}`);
  const hasFilters = status !== 'all' || from || to || q;
  const totalFiltered = filtered.reduce((s, x) => s + x.valueBase, 0);

  const toggleSort = (key: 'date' | 'value') => {
    setSort((s) => (key === 'date' ? (s === 'date_desc' ? 'date_asc' : 'date_desc') : s === 'value_desc' ? 'value_asc' : 'value_desc'));
  };

  const rowMenu = (x: QuoteWithTotals) => [
    { label: 'Ver', icon: <IconEye />, onSelect: () => navigate(`/orcamentos/${x.id}`) },
    { label: 'Editar', icon: <IconPencil />, onSelect: () => navigate(`/orcamentos/${x.id}/editar`) },
    { label: 'Duplicar', icon: <IconCopy />, onSelect: () => duplicateAndOpen(x.id) },
    { label: 'Gerar PDF', icon: <IconFileDown />, onSelect: () => downloadQuotePdf(x, settings, categories).catch(() => undefined) },
    { separator: true, label: '' },
    ...statusMenuItems(x).map((m) => ({ ...m, label: <>Marcar: {m.label}</> })),
    { separator: true, label: '' },
    { label: 'Eliminar', icon: <IconTrash />, destructive: true, onSelect: () => confirmDeleteQuote(x) },
  ];

  return (
    <>
      <PageHeader
        title="Orçamentos"
        description={`${quotes.length} propostas · ${money(quotes.reduce((s, x) => s + x.valueBase, 0))} orçamentados (convertido em ${settings.currency})`}
        actions={
          <Link to="/orcamentos/novo" className={buttonVariants()}>
            <IconFilePlus /> Novo orçamento
          </Link>
        }
      />

      <Card>
        <div className="space-y-3 border-b border-slate-100 p-4 sm:p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="flex-1">
              <Input leading={<IconSearch />} placeholder="Pesquisar por cliente, número ou projeto…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Pesquisar orçamentos" />
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
              <label className="flex items-center gap-2 text-xs text-slate-500">
                <span className="hidden sm:inline">De</span>
                <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Data inicial" className="sm:w-40" />
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-500">
                <span className="hidden sm:inline">até</span>
                <Input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} aria-label="Data final" className="sm:w-40" />
              </label>
              <div className="col-span-2 sm:w-52">
                <Select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Ordenar">
                  <option value="date_desc">Mais recentes primeiro</option>
                  <option value="date_asc">Mais antigos primeiro</option>
                  <option value="value_desc">Maior valor</option>
                  <option value="value_asc">Menor valor</option>
                  <option value="client">Cliente (A–Z)</option>
                </Select>
              </div>
            </div>
          </div>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 sm:-mx-5 sm:px-5">
            <FilterChip active={status === 'all'} onClick={() => setStatus('all')} count={counts.all}>
              Todos
            </FilterChip>
            <FilterChip active={status === 'pending'} onClick={() => setStatus('pending')} count={counts.pending}>
              Pendentes
            </FilterChip>
            {STATUS_ORDER.map((s) => (
              <FilterChip key={s} active={status === s} onClick={() => setStatus(s)} count={counts[s]}>
                <span className={`size-1.5 rounded-full ${STATUS_META[s].dot}`} />
                {STATUS_META[s].label}
              </FilterChip>
            ))}
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setStatus('all');
                  setFrom('');
                  setTo('');
                  setSearch('');
                }}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-[13px] font-medium text-slate-500 hover:text-slate-900"
              >
                <IconX className="size-3.5" /> Limpar filtros
              </button>
            )}
          </div>
          {hasFilters && (
            <p className="text-xs text-slate-500">
              {filtered.length} resultado{filtered.length === 1 ? '' : 's'} · {money(totalFiltered)}
            </p>
          )}
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<IconFiles />}
            title={quotes.length ? 'Nenhum orçamento corresponde aos filtros' : 'Ainda não existem orçamentos'}
            description={quotes.length ? 'Ajuste a pesquisa ou limpe os filtros.' : 'Crie a primeira proposta comercial.'}
            action={
              quotes.length ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setStatus('all');
                    setFrom('');
                    setTo('');
                    setSearch('');
                  }}
                >
                  <IconRefresh /> Limpar filtros
                </Button>
              ) : (
                <Link to="/orcamentos/novo" className={buttonVariants()}>
                  <IconFilePlus /> Criar orçamento
                </Link>
              )
            }
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-[13px]" data-testid="quotes-table">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-[11px] font-medium uppercase tracking-wide text-slate-500">
                    <th className="px-5 py-3">Nº</th>
                    <th className="px-3 py-3">Cliente</th>
                    <th className="px-3 py-3">
                      <button type="button" onClick={() => toggleSort('date')} className="inline-flex items-center gap-1 uppercase hover:text-slate-900">
                        Data <IconSort className="size-3" />
                      </button>
                    </th>
                    <th className="px-3 py-3">Validade</th>
                    <th className="px-3 py-3 text-right">
                      <button type="button" onClick={() => toggleSort('value')} className="inline-flex items-center gap-1 uppercase hover:text-slate-900">
                        Valor total <IconSort className="size-3" />
                      </button>
                    </th>
                    <th className="px-3 py-3">Estado</th>
                    <th className="w-24 px-5 py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pg.slice.map((x) => (
                    <tr key={x.id} className="group cursor-pointer hover:bg-slate-50/70" onClick={() => navigate(`/orcamentos/${x.id}`)}>
                      <td className="whitespace-nowrap px-5 py-3 font-medium text-slate-900 tabular-nums">
                        {x.number}
                        <span className="ml-1.5 text-[10px] font-normal text-slate-400">{x.market}</span>
                      </td>
                      <td className="max-w-[280px] px-3 py-3">
                        <p className="truncate font-medium text-slate-900">{x.client.company}</p>
                        <p className="truncate text-xs text-slate-500">{x.title || x.client.contact}</p>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-slate-600 tabular-nums">{formatDate(x.issueDate)}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-slate-600 tabular-nums">{formatDate(x.validUntil)}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-right">
                        <p className="font-semibold text-slate-900 tabular-nums">{formatCurrency(x.value, x.currency)}</p>
                        {x.totals.monthlyTotal > 0 && <p className="text-[11px] text-slate-500 tabular-nums">{formatCurrency(x.totals.monthlyTotal, x.currency)}/mês</p>}
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge status={x.status} />
                      </td>
                      <td className="px-5 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="icon-sm" onClick={() => navigate(`/orcamentos/${x.id}/editar`)} aria-label={`Editar ${x.number}`} className="opacity-0 group-hover:opacity-100 focus:opacity-100">
                            <IconPencil />
                          </Button>
                          <Dropdown
                            width={230}
                            items={rowMenu(x)}
                            trigger={(p) => (
                              <Button {...p} variant="ghost" size="icon-sm" aria-label={`Ações de ${x.number}`}>
                                <IconMore />
                              </Button>
                            )}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="divide-y divide-slate-100 md:hidden">
              {pg.slice.map((x) => (
                <li key={x.id} className="flex items-start gap-3 px-4 py-3.5">
                  <Link to={`/orcamentos/${x.id}`} className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-slate-500 tabular-nums">{x.number}</span>
                      <StatusBadge status={x.status} />
                    </div>
                    <p className="mt-1 truncate font-medium text-slate-900">{x.client.company}</p>
                    <p className="truncate text-xs text-slate-500">{x.title}</p>
                    <div className="mt-1.5 flex items-baseline justify-between gap-2">
                      <span className="text-xs text-slate-500">{formatDate(x.issueDate)}</span>
                      <span className="text-sm font-semibold text-slate-900 tabular-nums">{formatCurrency(x.value, x.currency)}</span>
                    </div>
                  </Link>
                  <Dropdown
                    width={230}
                    items={rowMenu(x)}
                    trigger={(p) => (
                      <Button {...p} variant="ghost" size="icon-sm" aria-label={`Ações de ${x.number}`}>
                        <IconMore />
                      </Button>
                    )}
                  />
                </li>
              ))}
            </ul>
            <div className="flex flex-col items-center border-t border-slate-100 sm:flex-row">
              <div className="flex-1 w-full">
                <Pagination page={pg.page} pageCount={pg.pageCount} total={pg.total} pageSize={pg.pageSize} onPage={pg.setPage} />
              </div>
              <label className="flex items-center gap-2 px-5 pb-3 text-xs text-slate-500 sm:pb-0">
                Por página
                <Select value={String(pageSize)} onChange={(e) => setPageSize(Number(e.target.value))} className="h-8 w-20" aria-label="Itens por página">
                  {[10, 20, 50].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </Select>
              </label>
            </div>
          </>
        )}
      </Card>
    </>
  );
}
