import { useEffect, useMemo, useState } from 'react';
import type { BillingType, Category, PriceMode, Service } from '@/types';
import { createCategory, createService, deleteCategory, deleteService, duplicateService, updateCategory, updateService, useAppData, type ServiceInput } from '@/store/appStore';
import { useDebounced, usePagination } from '@/hooks/common';
import { useLocation } from '@/router/router';
import { confirmDialog } from '@/store/confirm';
import { toast } from '@/store/toast';
import { cn, formatCurrency, matches, omit } from '@/lib/utils';
import { CATEGORY_COLORS } from '@/data/seed';
import { Badge, Card, CardHeader, EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Field, Input, NumberInput, Segmented, Select, Switch, Textarea } from '@/components/ui/form';
import { Dialog } from '@/components/ui/dialog';
import { Dropdown } from '@/components/ui/dropdown';
import { Pagination } from '@/components/ui/misc';
import { IconCopy, IconFolder, IconFolderPlus, IconLock, IconMore, IconPackage, IconPencil, IconPlus, IconRepeat, IconSearch, IconTrash, IconEye } from '@/components/icons';

const EMPTY_SERVICE = (categoryId: string): ServiceInput => ({
  categoryId,
  name: '',
  description: '',
  price: 0,
  promoPrice: null,
  billing: 'one_time',
  priceMode: 'custom',
  unit: 'projeto',
  active: true,
  isDemo: false,
});

function ServiceDialog({ open, onClose, service, categories, defaultCategory, onCreated }: { open: boolean; onClose: () => void; service: Service | null; categories: Category[]; defaultCategory: string; onCreated?: (s: Service) => void }) {
  const currency = useAppData((d) => d.settings.currency);
  const [form, setForm] = useState<ServiceInput>(EMPTY_SERVICE(defaultCategory));
  const [hasPromo, setHasPromo] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    if (service) {
      setForm(omit(service, ['id', 'createdAt', 'updatedAt']));
      setHasPromo(service.promoPrice !== null);
    } else {
      setForm(EMPTY_SERVICE(defaultCategory || categories[0]?.id || ''));
      setHasPromo(false);
    }
    setErrors({});
  }, [open, service, defaultCategory, categories]);

  const submit = () => {
    const e: Record<string, string> = {};
    if (!form.name.trim()) e.name = 'Indique o nome do serviço';
    if (!form.categoryId) e.categoryId = 'Escolha uma categoria';
    if (form.price < 0) e.price = 'Preço inválido';
    if (hasPromo && (form.promoPrice === null || form.promoPrice < 0)) e.promoPrice = 'Preço promocional inválido';
    if (hasPromo && form.promoPrice !== null && form.promoPrice >= form.price) e.promoPrice = 'Deve ser inferior ao preço padrão';
    setErrors(e);
    if (Object.keys(e).length) return;
    const data: ServiceInput = { ...form, name: form.name.trim(), promoPrice: hasPromo ? form.promoPrice : null, isDemo: false };
    if (service) {
      updateService(service.id, data);
      toast.success('Serviço atualizado', data.name);
    } else {
      const created = createService(data);
      toast.success('Serviço criado', data.name);
      onCreated?.(created);
    }
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={service ? 'Editar serviço' : 'Novo serviço'}
      description={service?.isDemo ? 'Serviço de exemplo com preço fictício — ao guardar deixa de estar marcado como exemplo.' : 'Defina preço, tipo de cobrança e descrição padrão.'}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={submit}>{service ? 'Guardar alterações' : 'Criar serviço'}</Button>
        </>
      }
    >
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Field label="Nome do serviço" required error={errors.name} className="sm:col-span-2">
          {(id) => <Input id={id} value={form.name} invalid={!!errors.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />}
        </Field>
        <Field label="Categoria" required error={errors.categoryId}>
          {(id) => (
            <Select id={id} value={form.categoryId} invalid={!!errors.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
              <option value="">Selecionar…</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Unidade" hint="Ex.: projeto, hora, mês, página">
          {(id) => <Input id={id} value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} />}
        </Field>
        <Field label="Descrição" className="sm:col-span-2">
          {(id) => <Textarea id={id} rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />}
        </Field>
        <Field label="Tipo de cobrança">
          {() => (
            <Segmented<BillingType>
              className="w-full"
              value={form.billing}
              onChange={(v) => setForm({ ...form, billing: v, unit: v === 'monthly' && form.unit === 'projeto' ? 'mês' : form.unit })}
              options={[
                { value: 'one_time', label: 'Pagamento único' },
                { value: 'monthly', label: 'Mensal' },
              ]}
            />
          )}
        </Field>
        <Field label="Preço" hint={form.priceMode === 'fixed' ? 'Bloqueado nos orçamentos (pode ser desbloqueado pontualmente)' : 'Pode ser ajustado em cada orçamento'}>
          {() => (
            <Segmented<PriceMode>
              className="w-full"
              value={form.priceMode}
              onChange={(v) => setForm({ ...form, priceMode: v })}
              options={[
                { value: 'custom', label: 'Personalizável' },
                { value: 'fixed', label: 'Fixo' },
              ]}
            />
          )}
        </Field>
        <Field label={`Preço padrão (${currency})`} required error={errors.price}>
          {(id) => <NumberInput id={id} value={form.price} min={0} step={0.01} onValueChange={(n) => setForm({ ...form, price: n })} />}
        </Field>
        <div>
          <div className="mb-1.5 flex h-[19.5px] items-center">
            <Switch checked={hasPromo} onChange={(v) => setHasPromo(v)} label={<span className="text-[13px]">Preço promocional</span>} />
          </div>
          {hasPromo && (
            <>
              <NumberInput value={form.promoPrice ?? 0} min={0} step={0.01} onValueChange={(n) => setForm({ ...form, promoPrice: n })} invalid={!!errors.promoPrice} aria-label="Valor promocional" />
              {errors.promoPrice && <p className="mt-1.5 text-xs font-medium text-rose-600">{errors.promoPrice}</p>}
            </>
          )}
        </div>
        <div className="sm:col-span-2">
          <Switch checked={form.active} onChange={(v) => setForm({ ...form, active: v })} label="Ativo" description="Serviços inativos não aparecem no criador de orçamentos." />
        </div>
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}

function CategoryDialog({ open, onClose, category }: { open: boolean; onClose: () => void; category: Category | null }) {
  const count = useAppData((d) => d.categories.length);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState(CATEGORY_COLORS[0]);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!open) return;
    setName(category?.name ?? '');
    setDescription(category?.description ?? '');
    setColor(category?.color ?? CATEGORY_COLORS[count % CATEGORY_COLORS.length]);
    setError('');
  }, [open, category, count]);
  const submit = () => {
    if (!name.trim()) return setError('Indique o nome da categoria');
    if (category) {
      updateCategory(category.id, { name: name.trim(), description, color });
      toast.success('Categoria atualizada');
    } else {
      createCategory({ name: name.trim(), description, color });
      toast.success('Categoria criada', name.trim());
    }
    onClose();
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={category ? 'Editar categoria' : 'Nova categoria'}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={submit}>Guardar</Button>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Field label="Nome" required error={error}>
          {(id) => <Input id={id} value={name} invalid={!!error} onChange={(e) => setName(e.target.value)} />}
        </Field>
        <Field label="Descrição">{(id) => <Textarea id={id} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />}</Field>
        <Field label="Cor">
          {() => (
            <div className="flex flex-wrap items-center gap-2">
              {CATEGORY_COLORS.map((c) => (
                <button key={c} type="button" onClick={() => setColor(c)} className={cn('size-7 rounded-full ring-offset-2 transition', color === c && 'ring-2 ring-slate-900')} style={{ background: c }} aria-label={`Cor ${c}`} />
              ))}
              <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="size-7 cursor-pointer rounded-full border-0 bg-transparent p-0" aria-label="Cor personalizada" />
            </div>
          )}
        </Field>
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}

export default function Catalog() {
  const { query } = useLocation();
  const { categories, services, settings } = useAppData();
  const [cat, setCat] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [billing, setBilling] = useState<'all' | BillingType>('all');
  const [state, setState] = useState<'all' | 'active' | 'inactive' | 'demo'>('all');
  const [svcDialog, setSvcDialog] = useState<{ open: boolean; service: Service | null }>(() => {
    const editId = query.get('editar');
    const s = editId ? services.find((x) => x.id === editId) ?? null : null;
    return { open: query.get('novo') === '1' || !!s, service: s };
  });
  const [catDialog, setCatDialog] = useState<{ open: boolean; category: Category | null }>({ open: false, category: null });
  const q = useDebounced(search, 150);
  const money = (v: number) => formatCurrency(v, settings.currency);

  const filtered = useMemo(
    () =>
      services.filter(
        (s) =>
          (cat === 'all' || s.categoryId === cat) &&
          (billing === 'all' || s.billing === billing) &&
          (state === 'all' || (state === 'active' ? s.active : state === 'inactive' ? !s.active : s.isDemo)) &&
          matches(q, s.name, s.description),
      ),
    [services, cat, billing, state, q],
  );
  const pg = usePagination(filtered, 15, `${cat}|${billing}|${state}|${q}`);
  const demoCount = services.filter((s) => s.isDemo).length;

  const removeCategory = async (c: Category) => {
    const n = services.filter((s) => s.categoryId === c.id).length;
    const ok = await confirmDialog({
      title: `Eliminar a categoria “${c.name}”?`,
      description: n ? `Os ${n} serviços desta categoria também serão eliminados. Os orçamentos já criados não são afetados.` : 'A categoria será eliminada.',
      confirmLabel: 'Eliminar',
      variant: 'destructive',
    });
    if (!ok) return;
    deleteCategory(c.id);
    if (cat === c.id) setCat('all');
    toast.success('Categoria eliminada', c.name);
  };

  const removeService = async (s: Service) => {
    const ok = await confirmDialog({ title: `Eliminar “${s.name}”?`, description: 'O serviço sai do catálogo. Os orçamentos existentes mantêm as suas linhas.', confirmLabel: 'Eliminar', variant: 'destructive' });
    if (!ok) return;
    deleteService(s.id);
    toast.success('Serviço eliminado', s.name);
  };

  return (
    <>
      <PageHeader
        title="Serviços da agência"
        description={`${services.length} serviços em ${categories.length} categorias`}
        actions={
          <>
            <Button variant="secondary" onClick={() => setCatDialog({ open: true, category: null })}>
              <IconFolderPlus /> Nova categoria
            </Button>
            <Button onClick={() => setSvcDialog({ open: true, service: null })} disabled={!categories.length} title={!categories.length ? 'Crie primeiro uma categoria' : undefined}>
              <IconPlus /> Novo serviço
            </Button>
          </>
        }
      />

      {demoCount > 0 && (
        <div className="mb-4 flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-[13px] text-amber-900 sm:flex-row sm:items-center sm:justify-between">
          <p>
            <strong className="font-semibold">{demoCount} serviços de exemplo</strong> com preços fictícios. Edite-os com os seus valores reais — deixam de estar marcados como exemplo.
          </p>
          <button type="button" onClick={() => setState('demo')} className="shrink-0 font-medium underline-offset-2 hover:underline">
            Ver exemplos
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <Card className="min-w-0 self-start lg:sticky lg:top-24">
          <CardHeader title="Categorias" icon={<IconFolder />} />
          <div className="-mx-0 flex gap-1 overflow-x-auto p-2 lg:flex-col">
            <button
              type="button"
              onClick={() => setCat('all')}
              className={cn('flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-medium', cat === 'all' ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100')}
            >
              <IconPackage className="size-4" /> <span className="flex-1">Todas</span>
              <span className="text-xs opacity-70 tabular-nums">{services.length}</span>
            </button>
            {categories.map((c) => (
              <div key={c.id} className={cn('group flex shrink-0 items-center rounded-lg', cat === c.id ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100')}>
                <button type="button" onClick={() => setCat(c.id)} className="flex min-w-0 flex-1 items-center gap-2.5 px-3 py-2 text-left text-[13px] font-medium">
                  <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: c.color }} />
                  <span className="flex-1 truncate">{c.name}</span>
                  <span className="text-xs opacity-70 tabular-nums">{services.filter((s) => s.categoryId === c.id).length}</span>
                </button>
                <Dropdown
                  width={180}
                  items={[
                    { label: 'Editar', icon: <IconPencil />, onSelect: () => setCatDialog({ open: true, category: c }) },
                    { label: 'Eliminar', icon: <IconTrash />, destructive: true, onSelect: () => removeCategory(c) },
                  ]}
                  trigger={(p) => (
                    <button {...p} type="button" className="mr-1 grid size-7 place-items-center rounded-md opacity-60 hover:opacity-100" aria-label={`Ações da categoria ${c.name}`}>
                      <IconMore className="size-4" />
                    </button>
                  )}
                />
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:p-5">
            <div className="flex-1">
              <Input leading={<IconSearch />} placeholder="Pesquisar serviços…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Pesquisar no catálogo" />
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex">
              <Select value={billing} onChange={(e) => setBilling(e.target.value as typeof billing)} aria-label="Tipo de cobrança" className="sm:w-40">
                <option value="all">Todas as cobranças</option>
                <option value="one_time">Pagamento único</option>
                <option value="monthly">Mensal</option>
              </Select>
              <Select value={state} onChange={(e) => setState(e.target.value as typeof state)} aria-label="Estado" className="sm:w-36">
                <option value="all">Todos</option>
                <option value="active">Ativos</option>
                <option value="inactive">Inativos</option>
                <option value="demo">Exemplos</option>
              </Select>
            </div>
          </div>
          {filtered.length === 0 ? (
            <EmptyState
              icon={<IconPackage />}
              title="Sem serviços"
              description={categories.length ? 'Nenhum serviço corresponde aos filtros.' : 'Crie uma categoria e adicione os seus serviços.'}
              action={
                <Button onClick={() => (categories.length ? setSvcDialog({ open: true, service: null }) : setCatDialog({ open: true, category: null }))}>
                  <IconPlus /> {categories.length ? 'Novo serviço' : 'Nova categoria'}
                </Button>
              }
            />
          ) : (
            <>
              <ul className="divide-y divide-slate-100">
                {pg.slice.map((s) => {
                  const c = categories.find((x) => x.id === s.categoryId);
                  return (
                    <li key={s.id} className={cn('flex items-start gap-3 px-4 py-3.5 sm:px-5', !s.active && 'opacity-60')}>
                      <span className="mt-1.5 size-2.5 shrink-0 rounded-[3px]" style={{ background: c?.color ?? '#94a3b8' }} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button type="button" onClick={() => setSvcDialog({ open: true, service: s })} className="text-left text-[13.5px] font-medium text-slate-900 hover:text-brand">
                            {s.name}
                          </button>
                          {s.isDemo && <Badge className="bg-amber-50 text-amber-800 ring-amber-200">Exemplo</Badge>}
                          {s.billing === 'monthly' && (
                            <Badge className="bg-teal-50 text-teal-700 ring-teal-200">
                              <IconRepeat className="size-3" /> Mensal
                            </Badge>
                          )}
                          {s.priceMode === 'fixed' && (
                            <Badge className="bg-slate-50 text-slate-600 ring-slate-200">
                              <IconLock className="size-3" /> Preço fixo
                            </Badge>
                          )}
                          {!s.active && <Badge>Inativo</Badge>}
                        </div>
                        <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">{s.description}</p>
                        {cat === 'all' && c && <p className="mt-0.5 text-[11px] text-slate-400">{c.name}</p>}
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-[13.5px] font-semibold text-slate-900 tabular-nums">
                          {money(s.promoPrice ?? s.price)}
                          <span className="text-xs font-normal text-slate-500"> / {s.unit}</span>
                        </p>
                        {s.promoPrice !== null && <p className="text-[11px] text-slate-400 line-through tabular-nums">{money(s.price)}</p>}
                      </div>
                      <Dropdown
                        width={200}
                        items={[
                          { label: 'Editar', icon: <IconPencil />, onSelect: () => setSvcDialog({ open: true, service: s }) },
                          {
                            label: 'Duplicar',
                            icon: <IconCopy />,
                            onSelect: () => {
                              const d = duplicateService(s.id);
                              if (d) toast.success('Serviço duplicado', d.name);
                            },
                          },
                          {
                            label: s.active ? 'Desativar' : 'Ativar',
                            icon: <IconEye />,
                            onSelect: () => {
                              updateService(s.id, { active: !s.active });
                              toast.success(s.active ? 'Serviço desativado' : 'Serviço ativado', s.name);
                            },
                          },
                          { separator: true, label: '' },
                          { label: 'Eliminar', icon: <IconTrash />, destructive: true, onSelect: () => removeService(s) },
                        ]}
                        trigger={(p) => (
                          <Button {...p} variant="ghost" size="icon-sm" aria-label={`Ações de ${s.name}`}>
                            <IconMore />
                          </Button>
                        )}
                      />
                    </li>
                  );
                })}
              </ul>
              <Pagination page={pg.page} pageCount={pg.pageCount} total={pg.total} pageSize={pg.pageSize} onPage={pg.setPage} />
            </>
          )}
        </Card>
      </div>

      <ServiceDialog open={svcDialog.open} onClose={() => setSvcDialog({ open: false, service: null })} service={svcDialog.service} categories={categories} defaultCategory={cat !== 'all' ? cat : ''}
        onCreated={(s) => {
          // mostra o serviço acabado de criar
          setCat(s.categoryId);
          setSearch('');
          setBilling('all');
          setState('all');
        }}
      />
      <CategoryDialog open={catDialog.open} onClose={() => setCatDialog({ open: false, category: null })} category={catDialog.category} />
    </>
  );
}
