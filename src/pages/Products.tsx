import { useEffect, useMemo, useState } from 'react';
import type { CostSettings, CurrencyCode, FixedCost, Market, MarketSettings, PlanCosts, Product, ProductPlan, ProductType } from '@/types';
import {
  createPlan,
  createProduct,
  deleteFixedCost,
  deletePlan,
  deleteProduct,
  duplicatePlan,
  updateCosts,
  updatePlan,
  updateProduct,
  upsertFixedCost,
  useAppData,
  type PlanInput,
  type ProductInput,
} from '@/store/appStore';
import { useLocation } from '@/router/router';
import { confirmDialog } from '@/store/confirm';
import { toast } from '@/store/toast';
import { cn, formatCurrency, formatNumber, formatPercent, omit, uid } from '@/lib/utils';
import { fixedCostsTotal, planEconomics, type PlanEconomics } from '@/lib/economics';
import { convert, MARKET_CURRENCY, MARKET_FLAG, MARKET_LABEL } from '@/lib/fx';
import { Badge, Card, CardBody, CardHeader, EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Field, Input, NumberInput, Segmented, Select, Switch, Textarea } from '@/components/ui/form';
import { Dialog } from '@/components/ui/dialog';
import { Dropdown } from '@/components/ui/dropdown';
import { FilterChip, Stat, Tabs } from '@/components/ui/misc';
import { HorizontalBars } from '@/components/charts/charts';
import { IconCalculator, IconCopy, IconGlobe, IconLayers, IconMore, IconPackage, IconPencil, IconPlus, IconReceipt, IconTrash, IconTrendUp, IconWallet, IconWarning, IconTarget } from '@/components/icons';
import { CATEGORY_COLORS } from '@/data/seed';

type Tab = 'produtos' | 'custos' | 'simulador';

const TYPE_LABEL: Record<ProductType, string> = { saas: 'SaaS próprio', resale: 'Revenda', service: 'Serviço' };

export function marginTone(pct: number) {
  return pct >= 60 ? 'text-emerald-700' : pct >= 30 ? 'text-amber-700' : 'text-rose-700';
}

export default function Products() {
  const { query } = useLocation();
  const [tab, setTab] = useState<Tab>((query.get('tab') as Tab) || 'produtos');
  return (
    <>
      <PageHeader
        title="Produtos e margens"
        description="Preços, custos reais e margem de cada plano em Portugal e no Brasil."
        actions={tab === 'produtos' ? <NewProductButton /> : undefined}
      />
      <div className="mb-5">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: 'produtos', label: 'Produtos e planos', icon: <IconPackage /> },
            { value: 'custos', label: 'Custos, taxas e câmbio', icon: <IconReceipt /> },
            { value: 'simulador', label: 'Simulador de lucro', icon: <IconCalculator /> },
          ]}
        />
      </div>
      {tab === 'produtos' && <ProductsTab />}
      {tab === 'custos' && <CostsTab />}
      {tab === 'simulador' && <SimulatorTab />}
    </>
  );
}

// ─────────────────────────── Produtos ───────────────────────────

function NewProductButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <IconPlus /> Novo produto
      </Button>
      <ProductDialog open={open} onClose={() => setOpen(false)} product={null} />
    </>
  );
}

function ProductsTab() {
  const { products, plans, costs } = useAppData();
  const [market, setMarket] = useState<'ALL' | Market>('ALL');
  const [planDialog, setPlanDialog] = useState<{ open: boolean; plan: ProductPlan | null; productId: string }>({ open: false, plan: null, productId: '' });
  const [productDialog, setProductDialog] = useState<{ open: boolean; product: Product | null }>({ open: false, product: null });

  const avg = useMemo(() => {
    const list = plans.filter((p) => p.active && p.monthlyPrice > 0 && (market === 'ALL' || p.market === market)).map((p) => planEconomics(p, costs));
    return list.length ? list.reduce((s, e) => s + e.monthly.marginPct, 0) / list.length : 0;
  }, [plans, costs, market]);

  const removeProduct = async (p: Product) => {
    const n = plans.filter((x) => x.productId === p.id).length;
    if (!(await confirmDialog({ title: `Eliminar ${p.name}?`, description: `O produto e os seus ${n} plano(s) serão eliminados. Orçamentos já criados não são alterados.`, confirmLabel: 'Eliminar', variant: 'destructive' }))) return;
    deleteProduct(p.id);
    toast.success('Produto eliminado', p.name);
  };
  const removePlan = async (p: ProductPlan) => {
    if (!(await confirmDialog({ title: `Eliminar o plano ${p.name} (${p.market})?`, description: 'Promoções e campanhas deixam de o referir.', confirmLabel: 'Eliminar', variant: 'destructive' }))) return;
    deletePlan(p.id);
    toast.success('Plano eliminado');
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {(['ALL', 'PT', 'BR'] as const).map((m) => (
          <FilterChip key={m} active={market === m} onClick={() => setMarket(m)}>
            {m === 'ALL' ? 'Todos os mercados' : `${MARKET_FLAG[m]} ${MARKET_LABEL[m]}`}
          </FilterChip>
        ))}
        <span className="ml-auto text-xs text-slate-500">
          Margem média das mensalidades: <strong className={cn('font-semibold', marginTone(avg))}>{formatPercent(avg)}</strong>
        </span>
      </div>

      {products.length === 0 && (
        <Card>
          <EmptyState icon={<IconPackage />} title="Sem produtos" description="Crie o primeiro produto (ex.: AllZap) e os seus planos." action={<NewProductButton />} />
        </Card>
      )}

      <div className="space-y-4">
        {products.map((prod) => {
          const list = plans.filter((p) => p.productId === prod.id && (market === 'ALL' || p.market === market)).sort((a, b) => a.market.localeCompare(b.market) || a.order - b.order);
          return (
            <Card key={prod.id} className="overflow-hidden">
              <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl text-sm font-bold text-white" style={{ background: prod.color }}>
                    {prod.name.slice(0, 1)}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[15px] font-semibold text-slate-900">{prod.name}</h3>
                      <Badge>{TYPE_LABEL[prod.type]}</Badge>
                      {prod.isDemo && <Badge className="bg-amber-50 text-amber-800 ring-amber-200">Preencher dados reais</Badge>}
                      {!prod.active && <Badge>Inativo</Badge>}
                    </div>
                    <p className="mt-0.5 text-[13px] text-slate-500">{prod.description}</p>
                    <div className="mt-1 flex flex-wrap gap-3 text-xs">
                      {(Object.entries(prod.websites) as [Market, string][]).filter(([, u]) => u).map(([m, u]) => (
                        <a key={m} href={u} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand hover:underline">
                          <IconGlobe className="size-3.5" /> {u.replace(/^https?:\/\/(www\.)?/, '')}
                        </a>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button size="sm" variant="secondary" onClick={() => setPlanDialog({ open: true, plan: null, productId: prod.id })}>
                    <IconPlus /> Plano
                  </Button>
                  <Dropdown
                    width={190}
                    items={[
                      { label: 'Editar produto', icon: <IconPencil />, onSelect: () => setProductDialog({ open: true, product: prod }) },
                      { label: 'Eliminar', icon: <IconTrash />, destructive: true, onSelect: () => removeProduct(prod) },
                    ]}
                    trigger={(p) => (
                      <Button {...p} size="icon-sm" variant="ghost" aria-label={`Ações de ${prod.name}`}>
                        <IconMore />
                      </Button>
                    )}
                  />
                </div>
              </div>
              {list.length === 0 ? (
                <p className="px-5 py-6 text-center text-sm text-slate-500">Sem planos {market !== 'ALL' ? `para ${MARKET_LABEL[market]}` : ''}.</p>
              ) : (
                <>
                  <div className="hidden overflow-x-auto lg:block">
                    <table className="w-full min-w-[960px] text-[13px]" data-testid={`plans-${prod.name}`}>
                      <thead>
                        <tr className="border-b border-slate-100 text-left text-[11px] font-medium uppercase tracking-wide text-slate-500">
                          <th className="px-5 py-2.5">Plano</th>
                          <th className="px-3 py-2.5 text-right">Preço</th>
                          <th className="px-3 py-2.5 text-right">Receita líq./mês</th>
                          <th className="px-3 py-2.5 text-right">Custos var./mês</th>
                          <th className="px-3 py-2.5 text-right">Margem/mês</th>
                          <th className="px-3 py-2.5 text-right">Margem setup</th>
                          <th className="px-3 py-2.5 text-right">Lucro 1.º ano</th>
                          <th className="w-12 px-5 py-2.5" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {list.map((p) => {
                          const e = planEconomics(p, costs);
                          const m = (v: number) => formatCurrency(v, p.currency);
                          const undefinedPrice = p.monthlyPrice <= 0 && p.setupPrice <= 0;
                          return (
                            <tr key={p.id} className={cn('cursor-pointer hover:bg-slate-50/70', !p.active && 'opacity-50')} onClick={() => setPlanDialog({ open: true, plan: p, productId: prod.id })}>
                              <td className="px-5 py-3">
                                <div className="flex items-center gap-2">
                                  <span className="text-base leading-none">{MARKET_FLAG[p.market]}</span>
                                  <span className="font-medium text-slate-900">{p.name}</span>
                                  {p.highlight && <Badge className="bg-brand/10 text-brand ring-brand/20">Mais escolhido</Badge>}
                                </div>
                                <p className="mt-0.5 text-xs text-slate-500">
                                  {p.messagesLimit ? `até ${formatNumber(p.messagesLimit)} mensagens` : '—'} · {p.pricesIncludeTax ? 'preço c/ IVA' : 'preço final'}
                                </p>
                              </td>
                              <td className="px-3 py-3 text-right tabular-nums">
                                {undefinedPrice ? (
                                  <span className="text-amber-700">Por definir</span>
                                ) : (
                                  <>
                                    <p className="font-medium text-slate-900">{m(p.monthlyPrice)}/mês</p>
                                    <p className="text-xs text-slate-500">setup {m(p.setupPrice)}</p>
                                  </>
                                )}
                              </td>
                              {undefinedPrice ? (
                                <td colSpan={5} className="px-3 py-3 text-right text-xs text-slate-500">
                                  Defina o preço para calcular a margem · custos estimados {m(e.monthly.variableCosts)}/mês
                                </td>
                              ) : (
                              <>
                              <td className="px-3 py-3 text-right tabular-nums">{m(e.monthly.net)}</td>
                              <td className="px-3 py-3 text-right tabular-nums text-slate-600">{m(e.monthly.variableCosts)}</td>
                              <td className="px-3 py-3 text-right tabular-nums">
                                <p className={cn('font-semibold', marginTone(e.monthly.marginPct))}>{m(e.monthly.contribution)}</p>
                                <p className="text-xs text-slate-500">{e.monthly.net > 0 ? formatPercent(e.monthly.marginPct) : '—'}</p>
                              </td>
                              <td className="px-3 py-3 text-right tabular-nums">
                                <p className={cn('font-medium', e.setup.contribution < 0 ? 'text-rose-700' : 'text-slate-800')}>{m(e.setup.contribution)}</p>
                                <p className="text-xs text-slate-500">{e.setup.net > 0 ? formatPercent(e.setup.marginPct) : '—'}</p>
                              </td>
                              <td className="px-3 py-3 text-right font-semibold tabular-nums text-slate-900">{m(e.firstYear)}</td>
                              </>
                              )}
                              <td className="px-5 py-3 text-right" onClick={(ev) => ev.stopPropagation()}>
                                <PlanMenu plan={p} onEdit={() => setPlanDialog({ open: true, plan: p, productId: prod.id })} onDelete={() => removePlan(p)} />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <ul className="divide-y divide-slate-100 lg:hidden">
                    {list.map((p) => {
                      const e = planEconomics(p, costs);
                      const m = (v: number) => formatCurrency(v, p.currency);
                      return (
                        <li key={p.id} className="flex items-start gap-3 px-4 py-3.5" onClick={() => setPlanDialog({ open: true, plan: p, productId: prod.id })}>
                          <span className="text-lg leading-none">{MARKET_FLAG[p.market]}</span>
                          <div className="min-w-0 flex-1">
                            <p className="font-medium text-slate-900">{p.name}</p>
                            <p className="text-xs text-slate-500">
                              {m(p.monthlyPrice)}/mês · setup {m(p.setupPrice)}
                            </p>
                            <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
                              <div>
                                <p className="text-slate-400">Margem/mês</p>
                                <p className={cn('font-semibold tabular-nums', marginTone(e.monthly.marginPct))}>{m(e.monthly.contribution)}</p>
                              </div>
                              <div>
                                <p className="text-slate-400">Margem %</p>
                                <p className="font-semibold tabular-nums">{e.monthly.net > 0 ? formatPercent(e.monthly.marginPct, 0) : '—'}</p>
                              </div>
                              <div>
                                <p className="text-slate-400">1.º ano</p>
                                <p className="font-semibold tabular-nums">{m(e.firstYear)}</p>
                              </div>
                            </div>
                          </div>
                          <div onClick={(ev) => ev.stopPropagation()}>
                            <PlanMenu plan={p} onEdit={() => setPlanDialog({ open: true, plan: p, productId: prod.id })} onDelete={() => removePlan(p)} />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </Card>
          );
        })}
      </div>
      <p className="mt-4 text-xs text-slate-500">
        Margem/mês = receita sem IVA − Stripe − impostos − IA − servidor − suporte − outros. Lucro 1.º ano = margem do setup + 12 × margem mensal (antes de custos fixos e marketing). Os custos marcados como estimativa devem ser
        substituídos pelos valores reais.
      </p>
      <PlanDialog open={planDialog.open} onClose={() => setPlanDialog({ open: false, plan: null, productId: '' })} plan={planDialog.plan} productId={planDialog.productId} />
      <ProductDialog open={productDialog.open} onClose={() => setProductDialog({ open: false, product: null })} product={productDialog.product} />
    </>
  );
}

function PlanMenu({ plan, onEdit, onDelete }: { plan: ProductPlan; onEdit: () => void; onDelete: () => void }) {
  return (
    <Dropdown
      width={200}
      items={[
        { label: 'Editar custos e preço', icon: <IconPencil />, onSelect: onEdit },
        {
          label: 'Duplicar',
          icon: <IconCopy />,
          onSelect: () => {
            const d = duplicatePlan(plan.id);
            if (d) toast.success('Plano duplicado', d.name);
          },
        },
        {
          label: plan.active ? 'Desativar' : 'Ativar',
          icon: <IconLayers />,
          onSelect: () => updatePlan(plan.id, { active: !plan.active }),
        },
        { separator: true, label: '' },
        { label: 'Eliminar', icon: <IconTrash />, destructive: true, onSelect: onDelete },
      ]}
      trigger={(p) => (
        <Button {...p} variant="ghost" size="icon-sm" aria-label={`Ações do plano ${plan.name} ${plan.market}`}>
          <IconMore />
        </Button>
      )}
    />
  );
}

function ProductDialog({ open, onClose, product }: { open: boolean; onClose: () => void; product: Product | null }) {
  const count = useAppData((d) => d.products.length);
  const empty: ProductInput = { name: '', description: '', type: 'saas', color: CATEGORY_COLORS[count % CATEGORY_COLORS.length], websites: {}, active: true, isDemo: false };
  const [form, setForm] = useState<ProductInput>(empty);
  const [error, setError] = useState('');
  useEffect(() => {
    if (open) {
      setForm(product ? omit(product, ['id', 'createdAt', 'updatedAt']) : empty);
      setError('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, product]);
  const submit = () => {
    if (!form.name.trim()) return setError('Indique o nome do produto');
    if (product) {
      updateProduct(product.id, { ...form, name: form.name.trim(), isDemo: false });
      toast.success('Produto atualizado');
    } else {
      createProduct({ ...form, name: form.name.trim() });
      toast.success('Produto criado', 'Adicione agora os planos e os custos.');
    }
    onClose();
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={product ? 'Editar produto' : 'Novo produto'}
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
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Field label="Nome" required error={error} className="sm:col-span-2">
          {(id) => <Input id={id} value={form.name} invalid={!!error} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ex.: AllZap" />}
        </Field>
        <Field label="Descrição" className="sm:col-span-2">
          {(id) => <Textarea id={id} rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />}
        </Field>
        <Field label="Tipo">
          {(id) => (
            <Select id={id} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as ProductType })}>
              <option value="saas">SaaS próprio</option>
              <option value="resale">Revenda (produto de terceiros)</option>
              <option value="service">Serviço</option>
            </Select>
          )}
        </Field>
        <Field label="Cor">
          {() => (
            <div className="flex flex-wrap gap-2">
              {['#16a34a', ...CATEGORY_COLORS].map((c) => (
                <button key={c} type="button" onClick={() => setForm({ ...form, color: c })} className={cn('size-7 rounded-full ring-offset-2', form.color === c && 'ring-2 ring-slate-900')} style={{ background: c }} aria-label={`Cor ${c}`} />
              ))}
            </div>
          )}
        </Field>
        <Field label="Site Portugal">{(id) => <Input id={id} value={form.websites.PT ?? ''} onChange={(e) => setForm({ ...form, websites: { ...form.websites, PT: e.target.value } })} placeholder="https://" />}</Field>
        <Field label="Site Brasil">{(id) => <Input id={id} value={form.websites.BR ?? ''} onChange={(e) => setForm({ ...form, websites: { ...form.websites, BR: e.target.value } })} placeholder="https://" />}</Field>
        <div className="sm:col-span-2">
          <Switch checked={form.active} onChange={(v) => setForm({ ...form, active: v })} label="Ativo" description="Produtos inativos não aparecem no criador de orçamentos." />
        </div>
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}

const EMPTY_COSTS: PlanCosts = { aiPer1kMessages: 0, usagePct: 60, infraMonthly: 0, supportHoursMonthly: 0.5, setupHours: 2, otherMonthly: 0, resaleCostMonthly: 0, resaleCostSetup: 0 };

function PlanDialog({ open, onClose, plan, productId }: { open: boolean; onClose: () => void; plan: ProductPlan | null; productId: string }) {
  const { costs, products, plans } = useAppData();
  const product = products.find((p) => p.id === (plan?.productId ?? productId));
  const [form, setForm] = useState<PlanInput | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!open) return;
    setErrors({});
    setForm(
      plan
        ? omit(plan, ['id', 'createdAt', 'updatedAt'])
        : {
            productId,
            name: '',
            market: 'PT',
            currency: 'EUR',
            monthlyPrice: 0,
            setupPrice: 0,
            pricesIncludeTax: true,
            messagesLimit: product?.type === 'saas' ? 1000 : null,
            features: [],
            highlight: false,
            active: true,
            costs: { ...EMPTY_COSTS, resaleCostMonthly: 0 },
            notes: '',
            order: plans.filter((p) => p.productId === productId).length + 1,
          },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, plan, productId]);
  if (!form) return null;
  const e = planEconomics({ ...form, id: 'preview', createdAt: '', updatedAt: '' }, costs);
  const cur = form.currency;
  const m = (v: number) => formatCurrency(v, cur);
  const setCost = (k: keyof PlanCosts, v: number) => setForm({ ...form, costs: { ...form.costs, [k]: v } });
  const isResale = product?.type === 'resale';

  const submit = () => {
    const er: Record<string, string> = {};
    if (!form.name.trim()) er.name = 'Indique o nome do plano';
    if (form.monthlyPrice < 0 || form.setupPrice < 0) er.price = 'Preços inválidos';
    setErrors(er);
    if (Object.keys(er).length) return;
    const data = { ...form, name: form.name.trim(), features: form.features.map((f) => f.trim()).filter(Boolean) };
    if (plan) {
      updatePlan(plan.id, data);
      toast.success('Plano atualizado', `${data.name} · margem ${formatPercent(e.monthly.marginPct)}`);
    } else {
      createPlan(data);
      toast.success('Plano criado', data.name);
    }
    if (product?.isDemo) updateProduct(product.id, { isDemo: false });
    onClose();
  };

  const row = (label: string, value: number, opts: { neg?: boolean; strong?: boolean; hint?: string } = {}) => (
    <div className="flex items-baseline justify-between gap-3 py-1">
      <span className={opts.strong ? 'font-medium text-slate-900' : 'text-slate-500'}>
        {label}
        {opts.hint && <span className="ml-1 text-[11px] text-slate-400">{opts.hint}</span>}
      </span>
      <span className={cn('tabular-nums', opts.strong ? 'font-semibold text-slate-900' : opts.neg ? 'text-rose-600' : 'text-slate-700')}>{opts.neg && value > 0 ? `− ${m(value)}` : m(value)}</span>
    </div>
  );

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="xl"
      title={plan ? `${product?.name ?? ''} ${plan.name} · ${MARKET_LABEL[plan.market]}` : `Novo plano · ${product?.name ?? ''}`}
      description="Preço, limites e custos por cliente. A margem é recalculada em tempo real."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={submit}>{plan ? 'Guardar alterações' : 'Criar plano'}</Button>
        </>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nome do plano" required error={errors.name}>
              {(id) => <Input id={id} value={form.name} invalid={!!errors.name} onChange={(ev) => setForm({ ...form, name: ev.target.value })} placeholder="Ex.: Pro" />}
            </Field>
            <Field label="Mercado">
              {() => (
                <Segmented<Market>
                  className="w-full"
                  value={form.market}
                  onChange={(mk) => setForm({ ...form, market: mk, currency: MARKET_CURRENCY[mk], pricesIncludeTax: mk === 'PT' })}
                  options={[
                    { value: 'PT', label: `${MARKET_FLAG.PT} Portugal (€)` },
                    { value: 'BR', label: `${MARKET_FLAG.BR} Brasil (R$)` },
                  ]}
                />
              )}
            </Field>
            <Field label={`Mensalidade (${cur})`} error={errors.price}>
              {(id) => <NumberInput id={id} value={form.monthlyPrice} min={0} step={0.01} onValueChange={(n) => setForm({ ...form, monthlyPrice: n })} />}
            </Field>
            <Field label={`Configuração / setup (${cur})`}>{(id) => <NumberInput id={id} value={form.setupPrice} min={0} step={0.01} onValueChange={(n) => setForm({ ...form, setupPrice: n })} />}</Field>
            <Field label="Limite de mensagens/mês" hint="Deixe 0 se não se aplica.">
              {(id) => <NumberInput id={id} value={form.messagesLimit ?? 0} min={0} step={100} onValueChange={(n) => setForm({ ...form, messagesLimit: n > 0 ? Math.round(n) : null })} />}
            </Field>
            <div className="flex flex-col justify-end gap-3 pb-1">
              <Switch checked={form.pricesIncludeTax} onChange={(v) => setForm({ ...form, pricesIncludeTax: v })} label="Preço publicado inclui IVA" description={`IVA do mercado: ${costs.markets[form.market].vatRate}%`} />
              <Switch checked={form.highlight} onChange={(v) => setForm({ ...form, highlight: v })} label="Destacar como “mais escolhido”" />
            </div>
          </div>

          <div>
            <p className="mb-3 text-[13px] font-semibold text-slate-900">Custos por cliente</p>
            <div className="grid gap-4 sm:grid-cols-2">
              {!isResale && (
                <>
                  <Field label={`IA por 1.000 mensagens (${cur})`} hint="Tokens do modelo + transcrição de áudio + imagens.">
                    {(id) => <NumberInput id={id} value={form.costs.aiPer1kMessages} min={0} step={0.01} onValueChange={(n) => setCost('aiPer1kMessages', n)} />}
                  </Field>
                  <Field label="Utilização média do limite (%)" hint={form.messagesLimit ? `≈ ${formatNumber((form.messagesLimit * form.costs.usagePct) / 100)} mensagens/mês` : undefined}>
                    {(id) => <NumberInput id={id} value={form.costs.usagePct} min={0} max={200} onValueChange={(n) => setCost('usagePct', n)} />}
                  </Field>
                </>
              )}
              <Field label={`Servidor / instância por cliente (${cur}/mês)`}>
                {(id) => <NumberInput id={id} value={form.costs.infraMonthly} min={0} step={0.01} onValueChange={(n) => setCost('infraMonthly', n)} />}
              </Field>
              <Field label="Horas de suporte por mês" hint={`${m(costs.markets[form.market].hourlyCost)}/hora`}>
                {(id) => <NumberInput id={id} value={form.costs.supportHoursMonthly} min={0} step={0.25} onValueChange={(n) => setCost('supportHoursMonthly', n)} />}
              </Field>
              <Field label="Horas de configuração (setup)">{(id) => <NumberInput id={id} value={form.costs.setupHours} min={0} step={0.5} onValueChange={(n) => setCost('setupHours', n)} />}</Field>
              <Field label={`Outros custos mensais (${cur})`} hint="Licenças, ferramentas por cliente.">
                {(id) => <NumberInput id={id} value={form.costs.otherMonthly} min={0} step={0.01} onValueChange={(n) => setCost('otherMonthly', n)} />}
              </Field>
              {isResale && (
                <>
                  <Field label={`Custo de compra mensal (${cur})`} hint="Valor pago ao fornecedor.">
                    {(id) => <NumberInput id={id} value={form.costs.resaleCostMonthly} min={0} step={0.01} onValueChange={(n) => setCost('resaleCostMonthly', n)} />}
                  </Field>
                  <Field label={`Custo de compra único (${cur})`}>{(id) => <NumberInput id={id} value={form.costs.resaleCostSetup} min={0} step={0.01} onValueChange={(n) => setCost('resaleCostSetup', n)} />}</Field>
                </>
              )}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Funcionalidades" hint="Uma por linha — aparecem na proposta.">
              {(id) => <Textarea id={id} rows={5} value={form.features.join('\n')} onChange={(ev) => setForm({ ...form, features: ev.target.value.split('\n') })} />}
            </Field>
            <Field label="Notas internas">{(id) => <Textarea id={id} rows={5} value={form.notes} onChange={(ev) => setForm({ ...form, notes: ev.target.value })} />}</Field>
          </div>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-0 lg:self-start">
          <div className="rounded-xl border border-slate-200 p-4 text-[13px]" data-testid="plan-breakdown">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Mensalidade por cliente</p>
            {row('Preço cobrado', e.monthly.gross)}
            {e.monthly.vat > 0 && row('IVA (entregue ao Estado)', e.monthly.vat, { neg: true })}
            {row('Receita líquida', e.monthly.net, { strong: true })}
            {row('Stripe', e.monthly.stripe, { neg: true })}
            {e.monthly.revenueTax > 0 && row('Impostos s/ faturação', e.monthly.revenueTax, { neg: true })}
            {e.monthly.ai > 0 && row('IA', e.monthly.ai, { neg: true })}
            {e.monthly.infra > 0 && row('Servidor', e.monthly.infra, { neg: true })}
            {e.monthly.support > 0 && row('Suporte', e.monthly.support, { neg: true })}
            {e.monthly.other > 0 && row('Outros', e.monthly.other, { neg: true })}
            {e.monthly.resale > 0 && row('Custo do fornecedor', e.monthly.resale, { neg: true })}
            <div className="mt-2 flex items-baseline justify-between border-t border-slate-100 pt-2">
              <span className="font-semibold text-slate-900">Margem/mês</span>
              <span className={cn('text-lg font-semibold tabular-nums', marginTone(e.monthly.marginPct))} data-testid="plan-margin">
                {m(e.monthly.contribution)}
              </span>
            </div>
            <p className="text-right text-xs text-slate-500">{e.monthly.net > 0 ? `${formatPercent(e.monthly.marginPct)} da receita líquida` : '—'}</p>
          </div>
          <div className="rounded-xl border border-slate-200 p-4 text-[13px]">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Configuração (setup)</p>
            {row('Receita líquida', e.setup.net)}
            {row('Horas da equipa', e.setup.labor, { neg: true })}
            {row('Stripe e impostos', e.setup.stripe + e.setup.revenueTax, { neg: true })}
            {e.setup.resale > 0 && row('Custo do fornecedor', e.setup.resale, { neg: true })}
            {row('Margem do setup', e.setup.contribution, { strong: true })}
          </div>
          <div className="rounded-xl bg-slate-900 p-4 text-white">
            <p className="text-[11px] uppercase tracking-wide text-white/60">Lucro por cliente no 1.º ano</p>
            <p className="text-2xl font-semibold tabular-nums">{m(e.firstYear)}</p>
            <p className="text-[11px] text-white/50">Antes de custos fixos e marketing (CAC).</p>
          </div>
          {e.monthly.contribution < 0 && (
            <p className="flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-xs text-rose-700">
              <IconWarning className="mt-0.5 size-4 shrink-0" /> Este plano dá prejuízo todos os meses com os custos atuais.
            </p>
          )}
        </aside>
      </div>
    </Dialog>
  );
}

// ─────────────────────────── Custos ───────────────────────────

function CostsTab() {
  const costs = useAppData((d) => d.costs);
  const products = useAppData((d) => d.products);
  const base = useAppData((d) => d.settings.currency);
  const setMarket = (mk: Market, patch: Partial<MarketSettings>) => updateCosts({ markets: { ...costs.markets, [mk]: { ...costs.markets[mk], ...patch } } as CostSettings['markets'] });
  const totalFixed = fixedCostsTotal(costs.fixedCosts, base);

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50/60 px-4 py-3 text-[13px] text-blue-900">
        <IconWarning className="mt-0.5 size-4 shrink-0" />
        <p>
          Valores iniciais: taxas públicas do Stripe para contas em Portugal (cartões europeus 1,5% + 0,25 €; cartões internacionais 3,15% + 0,25 € + 2% de conversão) e câmbio de referência de novembro 2026. Os custos de IA, servidor e horas
          são <strong>estimativas</strong> — substitua pelos valores reais das suas faturas. As alterações são guardadas automaticamente. Isto não é aconselhamento fiscal: confirme impostos com o seu contabilista.
        </p>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        {(['PT', 'BR'] as Market[]).map((mk) => {
          const ms = costs.markets[mk];
          const cur = ms.currency;
          const example = mk === 'PT' ? 79 : 397;
          const fee = (example * (ms.stripePct + ms.fxPct)) / 100 + ms.stripeFixed;
          return (
            <Card key={mk}>
              <CardHeader title={`${MARKET_FLAG[mk]} ${ms.label}`} description={`Moeda ${cur}`} />
              <CardBody className="grid gap-4 sm:grid-cols-2">
                <Field label="IVA cobrado ao cliente (%)" hint={mk === 'BR' ? 'Vendas para o Brasil a partir de PT: confirmar com contabilista.' : undefined}>
                  {(id) => <NumberInput id={id} value={ms.vatRate} min={0} max={100} step={0.5} onValueChange={(n) => setMarket(mk, { vatRate: n })} />}
                </Field>
                <Field label="Impostos s/ faturação (%)" hint="Ex.: Simples Nacional, ISS, retenções. 0 se não aplicável.">
                  {(id) => <NumberInput id={id} value={ms.revenueTaxPct} min={0} max={100} step={0.1} onValueChange={(n) => setMarket(mk, { revenueTaxPct: n })} />}
                </Field>
                <Field label="Stripe — taxa (%)">{(id) => <NumberInput id={id} value={ms.stripePct} min={0} max={20} step={0.05} onValueChange={(n) => setMarket(mk, { stripePct: n })} />}</Field>
                <Field label={`Stripe — taxa fixa (${cur})`}>{(id) => <NumberInput id={id} value={ms.stripeFixed} min={0} step={0.01} onValueChange={(n) => setMarket(mk, { stripeFixed: n })} />}</Field>
                <Field label="Conversão de moeda Stripe (%)" hint="2% quando o cliente paga numa moeda diferente da de liquidação.">
                  {(id) => <NumberInput id={id} value={ms.fxPct} min={0} max={10} step={0.1} onValueChange={(n) => setMarket(mk, { fxPct: n })} />}
                </Field>
                <Field label={`Custo da hora da equipa (${cur})`}>{(id) => <NumberInput id={id} value={ms.hourlyCost} min={0} step={1} onValueChange={(n) => setMarket(mk, { hourlyCost: n })} />}</Field>
                <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600 sm:col-span-2">
                  Exemplo: numa cobrança de {formatCurrency(example, cur)} o Stripe fica com <strong className="tabular-nums">{formatCurrency(fee, cur)}</strong> ({formatPercent((fee / example) * 100)}).
                </p>
              </CardBody>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
        <Card>
          <CardHeader
            title="Custos fixos mensais"
            description={`Total: ${formatCurrency(totalFixed, base)}/mês`}
            icon={<IconReceipt />}
            action={
              <Button size="sm" variant="secondary" onClick={() => upsertFixedCost({ id: uid('fix'), name: 'Novo custo', amount: 0, currency: base, category: 'outro', productId: 'all', isEstimate: false })}>
                <IconPlus /> Adicionar
              </Button>
            }
          />
          <div className="divide-y divide-slate-100">
            {costs.fixedCosts.length === 0 && <p className="px-5 py-6 text-center text-sm text-slate-500">Sem custos fixos.</p>}
            {costs.fixedCosts.map((f) => (
              <FixedCostRow key={f.id} fc={f} products={products} />
            ))}
          </div>
        </Card>
        <Card>
          <CardHeader title="Câmbio e lucro" />
          <CardBody className="space-y-4">
            <Field label="1 EUR = x BRL" hint="Usado para consolidar Portugal e Brasil nos KPIs e no simulador.">
              {(id) => <NumberInput id={id} value={costs.eurToBrl} min={0.01} step={0.01} onValueChange={(n) => updateCosts({ eurToBrl: n > 0 ? n : costs.eurToBrl })} />}
            </Field>
            <Field label="Imposto sobre o lucro (%)" hint="Ex.: IRC. Usado só no lucro líquido do simulador.">
              {(id) => <NumberInput id={id} value={costs.profitTaxPct} min={0} max={60} step={0.5} onValueChange={(n) => updateCosts({ profitTaxPct: n })} />}
            </Field>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function FixedCostRow({ fc, products }: { fc: FixedCost; products: Product[] }) {
  const [name, setName] = useState(fc.name);
  useEffect(() => setName(fc.name), [fc.name]);
  return (
    <div className="grid grid-cols-2 items-center gap-2 px-4 py-3 sm:grid-cols-[1fr_110px_90px_150px_auto] sm:px-5">
      <div className="col-span-2 sm:col-span-1">
        <Input value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name !== fc.name && upsertFixedCost({ ...fc, name })} aria-label="Nome do custo" />
        {fc.isEstimate && <span className="mt-1 inline-block text-[11px] text-amber-700">Estimativa — confirme o valor</span>}
      </div>
      <NumberInput value={fc.amount} min={0} step={0.01} onValueChange={(n) => upsertFixedCost({ ...fc, amount: n, isEstimate: false })} aria-label="Valor mensal" />
      <Select value={fc.currency} onChange={(e) => upsertFixedCost({ ...fc, currency: e.target.value as CurrencyCode })} aria-label="Moeda">
        <option value="EUR">EUR</option>
        <option value="BRL">BRL</option>
      </Select>
      <Select value={fc.productId} onChange={(e) => upsertFixedCost({ ...fc, productId: e.target.value })} aria-label="Produto">
        <option value="all">Todos os produtos</option>
        {products.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </Select>
      <Button variant="destructive-ghost" size="icon-sm" onClick={() => deleteFixedCost(fc.id)} aria-label={`Remover ${fc.name}`}>
        <IconTrash />
      </Button>
    </div>
  );
}

// ─────────────────────────── Simulador ───────────────────────────

function SimulatorTab() {
  const { plans, products, costs, quotes, settings } = useAppData();
  const base = settings.currency;
  const active = plans.filter((p) => p.active && (p.monthlyPrice > 0 || p.setupPrice > 0));
  const current = useMemo(() => {
    const m: Record<string, number> = {};
    for (const q of quotes) if (q.status === 'approved') for (const it of q.items) if (it.planId && it.kind === 'monthly') m[it.planId] = (m[it.planId] ?? 0) + it.quantity;
    return m;
  }, [quotes]);
  const [clients, setClients] = useState<Record<string, number>>(() => ({ ...current }));
  const [newPerMonth, setNewPerMonth] = useState<Record<string, number>>({});
  const [marketing, setMarketing] = useState(0);

  const rows = active.map((p) => {
    const e: PlanEconomics = planEconomics(p, costs);
    const n = clients[p.id] ?? 0;
    const nw = newPerMonth[p.id] ?? 0;
    return {
      plan: p,
      product: products.find((x) => x.id === p.productId),
      n,
      nw,
      mrr: convert(e.monthly.net * n, p.currency, base),
      contribution: convert(e.monthly.contribution * n + e.setup.contribution * nw, p.currency, base),
      setupRevenue: convert(e.setup.net * nw, p.currency, base),
      unit: convert(e.monthly.contribution, p.currency, base),
    };
  });
  const mrr = rows.reduce((s, r) => s + r.mrr, 0);
  const setupRevenue = rows.reduce((s, r) => s + r.setupRevenue, 0);
  const contribution = rows.reduce((s, r) => s + r.contribution, 0);
  const fixed = fixedCostsTotal(costs.fixedCosts, base);
  const profit = contribution - fixed - marketing;
  const net = profit > 0 ? profit * (1 - costs.profitTaxPct / 100) : profit;
  const totalClients = rows.reduce((s, r) => s + r.n, 0);
  const avgUnit = totalClients > 0 ? rows.reduce((s, r) => s + r.unit * r.n, 0) / totalClients : rows.length ? rows.reduce((s, r) => s + r.unit, 0) / rows.length : 0;
  const breakEven = avgUnit > 0 ? Math.ceil((fixed + marketing) / avgUnit) : null;
  const money = (v: number) => formatCurrency(v, base);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label="MRR (receita recorrente líquida)" value={money(mrr)} sub={`${totalClients} clientes ativos · ARR ${money(mrr * 12)}`} icon={<IconWallet />} tone="brand" />
        <Stat label="Margem de contribuição/mês" value={money(contribution)} sub={setupRevenue > 0 ? `inclui setups: ${money(setupRevenue)} de receita` : 'mensalidades'} icon={<IconTrendUp />} tone="emerald" />
        <Stat label="Lucro mensal" value={<span className={profit < 0 ? 'text-rose-700' : ''}>{money(profit)}</span>} sub={`Após fixos ${money(fixed)}${marketing ? ` e marketing ${money(marketing)}` : ''}${costs.profitTaxPct ? ` · líquido ${money(net)}` : ''}`} icon={<IconCalculator />} tone={profit < 0 ? 'rose' : 'violet'} />
        <Stat label="Ponto de equilíbrio" value={breakEven === null ? '—' : `${breakEven} clientes`} sub="Para cobrir custos fixos e marketing com a margem média" icon={<IconTarget />} tone="amber" />
      </div>
      <Card>
        <CardHeader
          title="Cenário"
          description="Indique quantos clientes ativos e quantos novos por mês. Os valores são convertidos para a moeda base."
          action={
            <Button size="sm" variant="secondary" onClick={() => setClients({ ...current })}>
              Usar clientes aprovados
            </Button>
          }
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-[13px]">
            <thead>
              <tr className="border-b border-slate-100 text-left text-[11px] font-medium uppercase tracking-wide text-slate-500">
                <th className="px-5 py-2.5">Plano</th>
                <th className="w-32 px-3 py-2.5">Clientes ativos</th>
                <th className="w-32 px-3 py-2.5">Novos / mês</th>
                <th className="px-3 py-2.5 text-right">Margem/cliente</th>
                <th className="px-3 py-2.5 text-right">MRR</th>
                <th className="px-5 py-2.5 text-right">Contribuição</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.plan.id}>
                  <td className="px-5 py-2.5">
                    <span className="mr-1.5">{MARKET_FLAG[r.plan.market]}</span>
                    <span className="font-medium text-slate-900">
                      {r.product?.name} {r.plan.name}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <NumberInput value={r.n} min={0} onValueChange={(n) => setClients({ ...clients, [r.plan.id]: Math.round(n) })} className="h-8" aria-label={`Clientes ${r.plan.name} ${r.plan.market}`} />
                  </td>
                  <td className="px-3 py-2">
                    <NumberInput value={r.nw} min={0} onValueChange={(n) => setNewPerMonth({ ...newPerMonth, [r.plan.id]: Math.round(n) })} className="h-8" aria-label={`Novos ${r.plan.name} ${r.plan.market}`} />
                  </td>
                  <td className={cn('px-3 py-2.5 text-right tabular-nums', r.unit < 0 && 'text-rose-700')}>{money(r.unit)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{money(r.mrr)}</td>
                  <td className="px-5 py-2.5 text-right font-medium tabular-nums text-slate-900">{money(r.contribution)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <CardBody className="grid gap-4 border-t border-slate-100 sm:grid-cols-2">
          <Field label={`Investimento em marketing por mês (${base})`}>{(id) => <NumberInput id={id} value={marketing} min={0} step={10} onValueChange={setMarketing} />}</Field>
          <div className="text-xs text-slate-500 sm:pt-7">Custos fixos considerados: {money(fixed)}/mês (separador “Custos, taxas e câmbio”).</div>
        </CardBody>
      </Card>
      {rows.some((r) => r.contribution > 0) && (
        <Card>
          <CardHeader title="De onde vem a margem" />
          <CardBody>
            <HorizontalBars
              data={rows
                .filter((r) => r.contribution > 0)
                .sort((a, b) => b.contribution - a.contribution)
                .map((r) => ({ label: `${MARKET_FLAG[r.plan.market]} ${r.product?.name ?? ''} ${r.plan.name}`, value: r.contribution, color: r.product?.color ?? '#2a78d6' }))}
              format={money}
            />
          </CardBody>
        </Card>
      )}
    </div>
  );
}
