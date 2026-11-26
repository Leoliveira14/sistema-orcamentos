import { useEffect, useMemo, useState } from 'react';
import type { Client } from '@/types';
import { createClient, deleteClient, updateClient, useAppData, type ClientInput } from '@/store/appStore';
import { useDebounced, usePagination, useQuotesWithTotals } from '@/hooks/common';
import { Link, navigate, useLocation } from '@/router/router';
import { confirmDialog } from '@/store/confirm';
import { toast } from '@/store/toast';
import { formatCurrency, formatDate, matches } from '@/lib/utils';
import { email, hasErrors, nif, phone, required, url, validate, type Errors } from '@/lib/validation';
import { Avatar, Card, CardBody, CardHeader, EmptyState, PageHeader } from '@/components/ui/card';
import { Button, buttonVariants } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import { Dialog } from '@/components/ui/dialog';
import { Dropdown } from '@/components/ui/dropdown';
import { FilterChip, Pagination, Stat, StatusBadge } from '@/components/ui/misc';
import { IconArrowLeft, IconFilePlus, IconGlobe, IconMail, IconMapPin, IconMore, IconPencil, IconPhone, IconPlus, IconSearch, IconTrash, IconUsers, IconWallet, IconFiles, IconTarget, IconHash } from '@/components/icons';
import type { QuoteWithTotals } from '@/lib/analytics';

const EMPTY: ClientInput = { company: '', contact: '', email: '', phone: '', nif: '', address: '', website: '', notes: '' };

const schema = {
  company: [required<ClientInput>('Indique o nome da empresa')],
  contact: [required<ClientInput>('Indique o nome do responsável')],
  email: [required<ClientInput>('Indique o e-mail'), email<ClientInput>()],
  phone: [required<ClientInput>('Indique o telefone'), phone<ClientInput>()],
  nif: [nif<ClientInput>()],
  website: [url<ClientInput>()],
};

export function ClientFormDialog({ open, onClose, client, onSaved }: { open: boolean; onClose: () => void; client?: Client | null; onSaved?: (c: Client) => void }) {
  const clients = useAppData((d) => d.clients);
  const [form, setForm] = useState<ClientInput>(EMPTY);
  const [errors, setErrors] = useState<Errors<ClientInput>>({});
  useEffect(() => {
    if (open) {
      setForm(client ? { company: client.company, contact: client.contact, email: client.email, phone: client.phone, nif: client.nif, address: client.address, website: client.website, notes: client.notes } : EMPTY);
      setErrors({});
    }
  }, [open, client]);

  const submit = () => {
    const e = validate(form, schema);
    const dup = clients.find((c) => c.id !== client?.id && c.email.trim().toLowerCase() === form.email.trim().toLowerCase() && form.email.trim());
    if (dup) e.email = `Já existe um cliente com este e-mail (${dup.company})`;
    setErrors(e);
    if (hasErrors(e)) return;
    const clean = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, String(v).trim()])) as ClientInput;
    if (client) {
      updateClient(client.id, clean);
      toast.success('Cliente atualizado', clean.company);
      onSaved?.({ ...client, ...clean });
    } else {
      const c = createClient(clean);
      toast.success('Cliente registado', c.company);
      onSaved?.(c);
    }
    onClose();
  };

  const f = (key: keyof ClientInput, label: string, opts: { required?: boolean; type?: string; placeholder?: string; span?: boolean } = {}) => (
    <Field label={label} required={opts.required} error={errors[key]} className={opts.span ? 'sm:col-span-2' : ''}>
      {(id) => <Input id={id} type={opts.type} value={form[key]} placeholder={opts.placeholder} invalid={!!errors[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />}
    </Field>
  );

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={client ? 'Editar cliente' : 'Novo cliente'}
      description={client ? client.company : 'Registe os dados de contacto do cliente.'}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={submit}>{client ? 'Guardar alterações' : 'Registar cliente'}</Button>
        </>
      }
    >
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        noValidate
      >
        {f('company', 'Nome da empresa', { required: true })}
        {f('contact', 'Nome do responsável', { required: true })}
        {f('email', 'E-mail', { required: true, type: 'email' })}
        {f('phone', 'Telefone', { required: true, type: 'tel', placeholder: '+351 9xx xxx xxx' })}
        {f('nif', 'NIF', { placeholder: 'Opcional' })}
        {f('website', 'Website', { placeholder: 'Opcional' })}
        {f('address', 'Morada', { span: true, placeholder: 'Opcional' })}
        <Field label="Observações" className="sm:col-span-2">
          {(id) => <Textarea id={id} rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />}
        </Field>
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}

export async function confirmDeleteClient(c: Client, quoteCount: number) {
  const ok = await confirmDialog({
    title: `Eliminar ${c.company}?`,
    description:
      quoteCount > 0
        ? `Este cliente tem ${quoteCount} orçamento(s). Os orçamentos serão mantidos com os dados atuais, mas deixam de estar associados a uma ficha de cliente.`
        : 'A ficha do cliente será eliminada permanentemente.',
    confirmLabel: 'Eliminar cliente',
    variant: 'destructive',
  });
  if (!ok) return false;
  deleteClient(c.id);
  toast.success('Cliente eliminado', c.company);
  return true;
}

type ClientFilter = 'all' | 'with_approved' | 'with_pending' | 'no_quotes';

export default function Clients() {
  const { query } = useLocation();
  const clients = useAppData((d) => d.clients);
  const currency = useAppData((d) => d.settings.currency);
  const quotes = useQuotesWithTotals();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ClientFilter>('all');
  const [sort, setSort] = useState<'name' | 'value' | 'recent'>('name');
  const [editing, setEditing] = useState<Client | null>(null);
  const [formOpen, setFormOpen] = useState(query.get('novo') === '1');
  const q = useDebounced(search, 150);

  const stats = useMemo(() => {
    const m = new Map<string, { count: number; approved: number; approvedValue: number; pending: number; last: string }>();
    for (const x of quotes) {
      if (!x.clientId) continue;
      const s = m.get(x.clientId) ?? { count: 0, approved: 0, approvedValue: 0, pending: 0, last: '' };
      s.count++;
      if (x.status === 'approved') {
        s.approved++;
        s.approvedValue += x.valueBase;
      }
      if (x.status === 'sent' || x.status === 'viewed') s.pending++;
      if (x.issueDate > s.last) s.last = x.issueDate;
      m.set(x.clientId, s);
    }
    return m;
  }, [quotes]);

  const filtered = useMemo(() => {
    const list = clients.filter((c) => {
      const s = stats.get(c.id);
      if (filter === 'with_approved' && !s?.approved) return false;
      if (filter === 'with_pending' && !s?.pending) return false;
      if (filter === 'no_quotes' && s?.count) return false;
      return matches(q, c.company, c.contact, c.email, c.phone, c.nif, c.address);
    });
    return list.sort((a, b) =>
      sort === 'name' ? a.company.localeCompare(b.company, 'pt') : sort === 'value' ? (stats.get(b.id)?.approvedValue ?? 0) - (stats.get(a.id)?.approvedValue ?? 0) : (stats.get(b.id)?.last ?? b.createdAt).localeCompare(stats.get(a.id)?.last ?? a.createdAt),
    );
  }, [clients, stats, filter, q, sort]);

  const pg = usePagination(filtered, 12, `${filter}|${q}|${sort}`);
  const money = (v: number) => formatCurrency(v, currency);

  const openNew = () => {
    setEditing(null);
    setFormOpen(true);
  };

  return (
    <>
      <PageHeader
        title="Clientes"
        description={`${clients.length} clientes registados`}
        actions={
          <Button onClick={openNew}>
            <IconPlus /> Novo cliente
          </Button>
        }
      />
      <Card>
        <div className="space-y-3 border-b border-slate-100 p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="flex-1">
              <Input leading={<IconSearch />} placeholder="Pesquisar por empresa, contacto, e-mail, telefone ou NIF…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Pesquisar clientes" />
            </div>
            <div className="sm:w-56">
              <Select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Ordenar clientes">
                <option value="name">Nome (A–Z)</option>
                <option value="value">Maior valor contratado</option>
                <option value="recent">Atividade recente</option>
              </Select>
            </div>
          </div>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 sm:-mx-5 sm:px-5">
            {(
              [
                ['all', 'Todos'],
                ['with_approved', 'Com contratos'],
                ['with_pending', 'Com propostas pendentes'],
                ['no_quotes', 'Sem orçamentos'],
              ] as [ClientFilter, string][]
            ).map(([k, l]) => (
              <FilterChip key={k} active={filter === k} onClick={() => setFilter(k)}>
                {l}
              </FilterChip>
            ))}
          </div>
        </div>
        {filtered.length === 0 ? (
          <EmptyState
            icon={<IconUsers />}
            title={clients.length ? 'Nenhum cliente encontrado' : 'Ainda sem clientes'}
            description={clients.length ? 'Ajuste a pesquisa ou o filtro.' : 'Registe o primeiro cliente ou crie um orçamento — o cliente é guardado automaticamente.'}
            action={
              <Button onClick={openNew}>
                <IconPlus /> Novo cliente
              </Button>
            }
          />
        ) : (
          <>
            <ul className="grid gap-px bg-slate-100 sm:grid-cols-2 xl:grid-cols-3">
              {pg.slice.map((c) => {
                const s = stats.get(c.id);
                return (
                  <li key={c.id} className="group relative bg-white p-4 transition hover:bg-slate-50/60 sm:p-5">
                    <Link to={`/clientes/${c.id}`} className="absolute inset-0" aria-label={`Abrir ${c.company}`} />
                    <div className="flex items-start gap-3">
                      <Avatar name={c.company} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-slate-900">{c.company}</p>
                        <p className="truncate text-xs text-slate-500">{c.contact}</p>
                      </div>
                      <div className="relative z-10">
                        <Dropdown
                          width={210}
                          items={[
                            { label: 'Novo orçamento', icon: <IconFilePlus />, onSelect: () => navigate(`/orcamentos/novo?cliente=${c.id}`) },
                            {
                              label: 'Editar',
                              icon: <IconPencil />,
                              onSelect: () => {
                                setEditing(c);
                                setFormOpen(true);
                              },
                            },
                            { separator: true, label: '' },
                            { label: 'Eliminar', icon: <IconTrash />, destructive: true, onSelect: () => confirmDeleteClient(c, s?.count ?? 0) },
                          ]}
                          trigger={(p) => (
                            <Button {...p} variant="ghost" size="icon-sm" aria-label={`Ações de ${c.company}`}>
                              <IconMore />
                            </Button>
                          )}
                        />
                      </div>
                    </div>
                    <div className="mt-3 space-y-1 text-xs text-slate-500">
                      <p className="flex items-center gap-2 truncate">
                        <IconMail className="size-3.5 shrink-0" /> {c.email}
                      </p>
                      <p className="flex items-center gap-2">
                        <IconPhone className="size-3.5 shrink-0" /> {c.phone}
                      </p>
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                      <span className="text-slate-500">
                        {s?.count ?? 0} orçamento{s?.count === 1 ? '' : 's'}
                        {s?.pending ? ` · ${s.pending} pendente${s.pending === 1 ? '' : 's'}` : ''}
                      </span>
                      <span className="font-semibold text-slate-900 tabular-nums">{money(s?.approvedValue ?? 0)}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
            <Pagination page={pg.page} pageCount={pg.pageCount} total={pg.total} pageSize={pg.pageSize} onPage={pg.setPage} />
          </>
        )}
      </Card>
      <ClientFormDialog open={formOpen} onClose={() => setFormOpen(false)} client={editing} />
    </>
  );
}

export function ClientDetail({ id }: { id: string }) {
  const client = useAppData((d) => d.clients.find((c) => c.id === id));
  const currency = useAppData((d) => d.settings.currency);
  const all = useQuotesWithTotals();
  const [edit, setEdit] = useState(false);
  const quotes = useMemo(() => all.filter((q) => q.clientId === id).sort((a, b) => b.issueDate.localeCompare(a.issueDate)), [all, id]);
  if (!client) {
    return (
      <Card>
        <EmptyState
          icon={<IconUsers />}
          title="Cliente não encontrado"
          action={
            <Link to="/clientes" className={buttonVariants()}>
              Ver clientes
            </Link>
          }
        />
      </Card>
    );
  }
  const money = (v: number) => formatCurrency(v, currency);
  const approved = quotes.filter((q) => q.status === 'approved');
  const sum = (l: QuoteWithTotals[]) => l.reduce((s, q) => s + q.valueBase, 0);
  const decided = quotes.filter((q) => q.status !== 'draft').length;

  return (
    <>
      <Link to="/clientes" className="mb-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-slate-500 hover:text-slate-900">
        <IconArrowLeft className="size-4" /> Clientes
      </Link>
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            <Avatar name={client.company} className="size-11 text-sm" /> {client.company}
          </span>
        }
        description={`Cliente desde ${formatDate(client.createdAt.slice(0, 10), 'long')}`}
        actions={
          <>
            <Button variant="secondary" onClick={() => setEdit(true)}>
              <IconPencil /> Editar
            </Button>
            <Button
              variant="destructive-ghost"
              onClick={async () => {
                if (await confirmDeleteClient(client, quotes.length)) void navigate('/clientes');
              }}
            >
              <IconTrash /> Eliminar
            </Button>
            <Link to={`/orcamentos/novo?cliente=${client.id}`} className={buttonVariants()}>
              <IconFilePlus /> Novo orçamento
            </Link>
          </>
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Orçamentos" value={quotes.length} icon={<IconFiles />} />
        <Stat label="Valor orçamentado" value={money(sum(quotes))} icon={<IconWallet />} tone="brand" />
        <Stat label="Valor contratado" value={money(sum(approved))} sub={`${approved.length} aprovado(s)`} icon={<IconWallet />} tone="emerald" />
        <Stat label="Taxa de conversão" value={decided ? `${Math.round((approved.length / decided) * 100)}%` : '—'} icon={<IconTarget />} tone="violet" />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-[320px_1fr]">
        <Card>
          <CardHeader title="Contactos" />
          <CardBody className="space-y-3 text-[13px]">
            <p className="font-medium text-slate-900">{client.contact}</p>
            <a href={`mailto:${client.email}`} className="flex items-center gap-2 text-slate-600 hover:text-brand">
              <IconMail className="size-4 text-slate-400" /> {client.email}
            </a>
            <a href={`tel:${client.phone}`} className="flex items-center gap-2 text-slate-600 hover:text-brand">
              <IconPhone className="size-4 text-slate-400" /> {client.phone}
            </a>
            {client.website && (
              <a href={client.website.startsWith('http') ? client.website : `https://${client.website}`} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-slate-600 hover:text-brand">
                <IconGlobe className="size-4 text-slate-400" /> {client.website}
              </a>
            )}
            {client.address && (
              <p className="flex items-start gap-2 text-slate-600">
                <IconMapPin className="mt-0.5 size-4 shrink-0 text-slate-400" /> {client.address}
              </p>
            )}
            {client.nif && (
              <p className="flex items-center gap-2 text-slate-600">
                <IconHash className="size-4 text-slate-400" /> NIF {client.nif}
              </p>
            )}
            {client.notes && <p className="rounded-lg bg-amber-50/70 p-3 text-xs text-amber-900">{client.notes}</p>}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Histórico de orçamentos" description={`${quotes.length} proposta(s)`} />
          {quotes.length === 0 ? (
            <EmptyState
              title="Sem orçamentos"
              description="Crie a primeira proposta para este cliente — os dados são preenchidos automaticamente."
              action={
                <Link to={`/orcamentos/novo?cliente=${client.id}`} className={buttonVariants()}>
                  <IconFilePlus /> Novo orçamento
                </Link>
              }
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {quotes.map((q) => (
                <li key={q.id}>
                  <Link to={`/orcamentos/${q.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 hover:bg-slate-50">
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13.5px] font-medium text-slate-900">{q.number}</span>
                      <span className="block truncate text-xs text-slate-500">
                        {formatDate(q.issueDate)} · {q.title}
                      </span>
                    </span>
                    <StatusBadge status={q.status} />
                    <span className="w-28 text-right text-[13px] font-semibold text-slate-900 tabular-nums">{formatCurrency(q.value, q.currency)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <ClientFormDialog open={edit} onClose={() => setEdit(false)} client={client} />
    </>
  );
}
