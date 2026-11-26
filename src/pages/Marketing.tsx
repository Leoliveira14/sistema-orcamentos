import { useEffect, useMemo, useState } from 'react';
import type { Campaign, CampaignChannel, CampaignStatus, CurrencyCode, Market } from '@/types';
import { deleteCampaign, saveCampaign, useAppData, type CampaignInput } from '@/store/appStore';
import { Link, navigate, useLocation } from '@/router/router';
import { confirmDialog } from '@/store/confirm';
import { toast } from '@/store/toast';
import { addDays, cn, formatCurrency, formatDate, formatNumber, formatPercent, todayISO } from '@/lib/utils';
import { campaignActualMetrics, campaignPlanMetrics, campaignProgress, planEconomics, type CampaignMetrics } from '@/lib/economics';
import { convert, MARKET_CURRENCY, MARKET_FLAG, MARKET_LABEL } from '@/lib/fx';
import { Badge, Card, CardBody, CardHeader, EmptyState, PageHeader } from '@/components/ui/card';
import { Button, buttonVariants } from '@/components/ui/button';
import { Field, Input, NumberInput, Segmented, Select, Switch, Textarea } from '@/components/ui/form';
import { Dialog } from '@/components/ui/dialog';
import { Dropdown } from '@/components/ui/dropdown';
import { FilterChip, Stat, StatusBadge, Tabs } from '@/components/ui/misc';
import { GroupedBarChart, Legend, SERIES } from '@/components/charts/charts';
import { IconArrowLeft, IconCalculator, IconChart, IconMore, IconPencil, IconPlus, IconTarget, IconTrash, IconTrendUp, IconWallet, IconUsers, IconWarning } from '@/components/icons';

export const CHANNEL_LABEL: Record<CampaignChannel, string> = {
  meta_ads: 'Meta Ads (Facebook/Instagram)',
  google_ads: 'Google Ads',
  tiktok_ads: 'TikTok Ads',
  influencer: 'Influenciador',
  email: 'E-mail / WhatsApp',
  organic: 'Orgânico / conteúdo',
  event: 'Evento / parceria',
  other: 'Outro',
};
const STATUS: Record<CampaignStatus, { label: string; tone: string; dot: string }> = {
  planned: { label: 'Planeada', tone: 'bg-slate-100 text-slate-700 ring-slate-200', dot: 'bg-slate-400' },
  running: { label: 'A decorrer', tone: 'bg-blue-50 text-blue-700 ring-blue-200', dot: 'bg-blue-500' },
  paused: { label: 'Pausada', tone: 'bg-amber-50 text-amber-800 ring-amber-200', dot: 'bg-amber-500' },
  finished: { label: 'Terminada', tone: 'bg-emerald-50 text-emerald-700 ring-emerald-200', dot: 'bg-emerald-500' },
};

const roasTone = (roas: number, target: number) => (roas === 0 ? 'text-slate-400' : roas >= target ? 'text-emerald-700' : roas >= 1 ? 'text-amber-700' : 'text-rose-700');
const fx = (v: number, d = 2) => `${formatNumber(v, d)}×`;

export default function Marketing() {
  const { query } = useLocation();
  const { campaigns, quotes, settings } = useAppData();
  const base = settings.currency;
  const [filter, setFilter] = useState<'all' | CampaignStatus>('all');
  const [dialog, setDialog] = useState<{ open: boolean; campaign: Campaign | null }>({ open: query.get('nova') === '1', campaign: null });
  const money = (v: number) => formatCurrency(v, base);

  const rows = useMemo(
    () =>
      campaigns.map((c) => ({
        c,
        plan: campaignPlanMetrics(c),
        actual: campaignActualMetrics(c, quotes),
      })),
    [campaigns, quotes],
  );
  const list = rows.filter((r) => filter === 'all' || r.c.status === filter);
  const withActual = rows.filter((r) => r.actual.cost > 0 || r.actual.revenue > 0);
  const totSpend = withActual.reduce((s, r) => s + convert(r.actual.cost, r.c.currency, base), 0);
  const totRevenue = withActual.reduce((s, r) => s + convert(r.actual.revenue, r.c.currency, base), 0);
  const totProfit = withActual.reduce((s, r) => s + convert(r.actual.netProfit, r.c.currency, base), 0);
  const totSales = withActual.reduce((s, r) => s + r.actual.sales, 0);
  const plannedBudget = rows.filter((r) => r.c.status === 'planned' || r.c.status === 'running').reduce((s, r) => s + convert(r.plan.cost, r.c.currency, base), 0);

  const remove = async (c: Campaign) => {
    if (!(await confirmDialog({ title: `Eliminar “${c.name}”?`, description: 'Os orçamentos ligados deixam de estar atribuídos a esta campanha.', confirmLabel: 'Eliminar', variant: 'destructive' }))) return;
    deleteCampaign(c.id);
    toast.success('Campanha eliminada');
  };

  return (
    <>
      <PageHeader
        title="Marketing e campanhas"
        description="Defina o objetivo de cada campanha (tráfego pago, influenciadores…) e compare com o resultado real."
        actions={
          <Button onClick={() => setDialog({ open: true, campaign: null })}>
            <IconPlus /> Nova campanha
          </Button>
        }
      />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label="Investido (real)" value={money(totSpend)} sub={`${withActual.length} campanha(s) com resultados · ${money(plannedBudget)} planeados`} icon={<IconWallet />} tone="brand" />
        <Stat label="Receita atribuída" value={money(totRevenue)} sub={`${totSales} venda(s) · setup + mensalidades no horizonte`} icon={<IconTrendUp />} tone="emerald" />
        <Stat label="ROAS global" value={totSpend > 0 ? fx(totRevenue / totSpend) : '—'} sub="Receita ÷ investimento" icon={<IconTarget />} tone="violet" />
        <Stat label="Lucro após marketing" value={<span className={totProfit < 0 ? 'text-rose-700' : ''}>{money(totProfit)}</span>} sub={totSpend > 0 ? `ROI ${formatPercent((totProfit / totSpend) * 100, 0)}` : 'Receita × margem − investimento'} icon={<IconChart />} tone="amber" />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_380px]">
        <Card className="min-w-0">
          <div className="flex flex-wrap gap-2 border-b border-slate-100 p-4">
            {(['all', 'planned', 'running', 'paused', 'finished'] as const).map((s) => (
              <FilterChip key={s} active={filter === s} onClick={() => setFilter(s)} count={s === 'all' ? campaigns.length : campaigns.filter((c) => c.status === s).length}>
                {s === 'all' ? 'Todas' : STATUS[s].label}
              </FilterChip>
            ))}
          </div>
          {list.length === 0 ? (
            <EmptyState icon={<IconTarget />} title="Sem campanhas" description="Planeie a primeira campanha para definir objetivos de ROAS e ROI." action={<Button onClick={() => setDialog({ open: true, campaign: null })}>Nova campanha</Button>} />
          ) : (
            <ul className="divide-y divide-slate-100" data-testid="campaign-list">
              {list.map(({ c, plan, actual }) => {
                const m = (v: number) => formatCurrency(v, c.currency);
                const hasActual = actual.cost > 0 || actual.revenue > 0;
                return (
                  <li key={c.id} className="flex items-start gap-3 px-4 py-4 sm:px-5">
                    <Link to={`/marketing/${c.id}`} className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge className={STATUS[c.status].tone} dot={STATUS[c.status].dot}>
                          {STATUS[c.status].label}
                        </Badge>
                        <span className="text-xs text-slate-500">
                          {MARKET_FLAG[c.market]} {CHANNEL_LABEL[c.channel]}
                        </span>
                        {c.isDemo && <Badge className="bg-amber-50 text-amber-800 ring-amber-200">Exemplo</Badge>}
                      </div>
                      <p className="mt-1 truncate font-medium text-slate-900">{c.name}</p>
                      <p className="text-xs text-slate-500">
                        {formatDate(c.startDate)} – {formatDate(c.endDate)}
                      </p>
                      <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-4">
                        <Metric label="Investimento" plan={m(plan.cost)} actual={hasActual ? m(actual.cost) : null} />
                        <Metric label="Vendas" plan={formatNumber(plan.sales, 1)} actual={hasActual ? String(actual.sales) : null} />
                        <Metric label="ROAS" plan={fx(plan.roas)} actual={hasActual ? fx(actual.roas) : null} tone={hasActual ? roasTone(actual.roas, c.plan.targetRoas) : undefined} />
                        <Metric label="ROI" plan={formatPercent(plan.roi, 0)} actual={hasActual ? formatPercent(actual.roi, 0) : null} tone={hasActual ? (actual.roi >= 0 ? 'text-emerald-700' : 'text-rose-700') : undefined} />
                      </div>
                    </Link>
                    <Dropdown
                      width={200}
                      items={[
                        { label: 'Ver detalhe', icon: <IconChart />, onSelect: () => navigate(`/marketing/${c.id}`) },
                        { label: 'Editar / registar resultados', icon: <IconPencil />, onSelect: () => setDialog({ open: true, campaign: c }) },
                        { separator: true, label: '' },
                        { label: 'Eliminar', icon: <IconTrash />, destructive: true, onSelect: () => remove(c) },
                      ]}
                      trigger={(p) => (
                        <Button {...p} variant="ghost" size="icon-sm" aria-label={`Ações de ${c.name}`}>
                          <IconMore />
                        </Button>
                      )}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <QuickCalculator />
      </div>

      {withActual.length > 0 && (
        <Card className="mt-4">
          <CardHeader title="ROAS planeado vs. real" description="Por campanha com resultados registados" />
          <CardBody>
            <Legend
              className="mb-3"
              items={[
                { label: 'Objetivo', color: SERIES[0] },
                { label: 'Real', color: SERIES[2] },
              ]}
            />
            <GroupedBarChart
              labels={withActual.map((r) => (r.c.name.length > 16 ? `${r.c.name.slice(0, 15)}…` : r.c.name))}
              series={[
                { name: 'Objetivo', color: SERIES[0], values: withActual.map((r) => r.plan.roas) },
                { name: 'Real', color: SERIES[2], values: withActual.map((r) => r.actual.roas) },
              ]}
              format={(v) => fx(v, 1)}
              height={220}
            />
          </CardBody>
        </Card>
      )}
      <CampaignDialog open={dialog.open} campaign={dialog.campaign} onClose={() => setDialog({ open: false, campaign: null })} />
    </>
  );
}

function Metric({ label, plan, actual, tone }: { label: string; plan: string; actual: string | null; tone?: string }) {
  return (
    <div>
      <p className="text-slate-400">{label}</p>
      {actual !== null ? (
        <p className={cn('font-semibold tabular-nums text-slate-900', tone)}>
          {actual} <span className="font-normal text-slate-400">/ obj. {plan}</span>
        </p>
      ) : (
        <p className="tabular-nums text-slate-600">obj. {plan}</p>
      )}
    </div>
  );
}

/** Calculadora rápida: quanto investir e o que esperar. */
function QuickCalculator() {
  const { plans, products, costs } = useAppData();
  const [market, setMarket] = useState<Market>('PT');
  const cur = MARKET_CURRENCY[market];
  const marketPlans = plans.filter((p) => p.market === market && p.active && p.monthlyPrice > 0);
  const [planId, setPlanId] = useState('');
  const plan = marketPlans.find((p) => p.id === planId) ?? marketPlans.find((p) => p.highlight) ?? marketPlans[0];
  const [budget, setBudget] = useState(market === 'PT' ? 300 : 1500);
  const [cpl, setCpl] = useState(market === 'PT' ? 6 : 12);
  const [conv, setConv] = useState(8);
  const [months, setMonths] = useState(12);
  useEffect(() => {
    setBudget(market === 'PT' ? 300 : 1500);
    setCpl(market === 'PT' ? 6 : 12);
    setPlanId('');
  }, [market]);
  if (!plan) return null;
  const e = planEconomics(plan, costs);
  const leads = cpl > 0 ? budget / cpl : 0;
  const sales = (leads * conv) / 100;
  const revenue = sales * (e.setup.net + e.monthly.net * months);
  const profit = sales * (e.setup.contribution + e.monthly.contribution * months) - budget;
  const roas = budget > 0 ? revenue / budget : 0;
  const maxCac = e.setup.contribution + e.monthly.contribution * months;
  const m = (v: number) => formatCurrency(v, cur);
  return (
    <Card className="self-start" data-testid="quick-calc">
      <CardHeader title="Calculadora rápida" description="Quanto devo investir e o que esperar?" icon={<IconCalculator />} />
      <CardBody className="space-y-4">
        <Segmented<Market> className="w-full" value={market} onChange={setMarket} options={[{ value: 'PT', label: `${MARKET_FLAG.PT} Portugal` }, { value: 'BR', label: `${MARKET_FLAG.BR} Brasil` }]} />
        <Field label="Plano vendido">
          {(id) => (
            <Select id={id} value={plan.id} onChange={(ev) => setPlanId(ev.target.value)}>
              {marketPlans.map((p) => (
                <option key={p.id} value={p.id}>
                  {products.find((x) => x.id === p.productId)?.name} {p.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={`Investimento (${cur})`}>{(id) => <NumberInput id={id} value={budget} min={0} step={10} onValueChange={setBudget} />}</Field>
          <Field label={`Custo por lead (${cur})`}>{(id) => <NumberInput id={id} value={cpl} min={0} step={0.5} onValueChange={setCpl} />}</Field>
          <Field label="Conversão lead → venda (%)">{(id) => <NumberInput id={id} value={conv} min={0} max={100} step={0.5} onValueChange={setConv} />}</Field>
          <Field label="Meses de mensalidade">{(id) => <NumberInput id={id} value={months} min={1} max={60} onValueChange={(n) => setMonths(Math.max(1, Math.round(n)))} />}</Field>
        </div>
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-[12.5px]">
          <p className="text-slate-500">Leads esperados</p>
          <p className="text-right font-medium tabular-nums">{formatNumber(leads, 0)}</p>
          <p className="text-slate-500">Vendas esperadas</p>
          <p className="text-right font-medium tabular-nums">{formatNumber(sales, 1)}</p>
          <p className="text-slate-500">Receita (s/ IVA)</p>
          <p className="text-right font-medium tabular-nums">{m(revenue)}</p>
          <p className="text-slate-500">ROAS</p>
          <p className="text-right font-semibold tabular-nums">{fx(roas)}</p>
          <p className="text-slate-500">Lucro após anúncio</p>
          <p className={cn('text-right font-semibold tabular-nums', profit < 0 ? 'text-rose-700' : 'text-emerald-700')}>{m(profit)}</p>
          <p className="text-slate-500">CAC máximo aceitável</p>
          <p className="text-right font-medium tabular-nums">{m(maxCac)}</p>
        </div>
        <p className="text-[11px] text-slate-500">
          CAC máximo = margem do setup + margem mensal × {months} meses. Pagar mais do que isto por cliente dá prejuízo nesse horizonte.
        </p>
      </CardBody>
    </Card>
  );
}

// ─────────────────────────── Formulário ───────────────────────────

function CampaignDialog({ open, onClose, campaign }: { open: boolean; onClose: () => void; campaign: Campaign | null }) {
  const { plans, products, promotions, costs, quotes } = useAppData();
  const today = todayISO();
  const empty = (): CampaignInput => ({
    name: '',
    channel: 'meta_ads',
    status: 'planned',
    market: 'PT',
    currency: 'EUR',
    startDate: today,
    endDate: addDays(today, 14),
    planId: null,
    promotionId: null,
    influencer: null,
    plan: { budget: 300, extraCosts: 0, expectedCpl: 6, expectedConversionPct: 8, ticketSetup: 0, ticketMonthly: 0, horizonMonths: 12, marginPct: 70, targetRoas: 3 },
    actual: { spend: 0, extraCosts: 0, impressions: 0, clicks: 0, leads: 0, sales: 0, revenueSetup: 0, revenueMonthly: 0, notes: '' },
    useLinkedQuotes: true,
    isDemo: false,
  });
  const [form, setForm] = useState<CampaignInput & { id?: string }>(empty);
  const [tab, setTab] = useState<'plano' | 'real'>('plano');
  const [error, setError] = useState('');
  useEffect(() => {
    if (!open) return;
    setForm(campaign ? structuredClone(campaign) : empty());
    setTab(campaign && campaign.status !== 'planned' ? 'real' : 'plano');
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, campaign]);

  const cur = form.currency;
  const marketPlans = plans.filter((p) => p.market === form.market && p.active);
  const setPlan = (patch: Partial<Campaign['plan']>) => setForm((f) => ({ ...f, plan: { ...f.plan, ...patch } }));
  const setActual = (patch: Partial<Campaign['actual']>) => setForm((f) => ({ ...f, actual: { ...f.actual, ...patch } }));

  /** Preenche ticket e margem a partir do plano (e promoção, se houver). */
  const fillFromPlan = (planId: string | null, promoId: string | null = form.promotionId) => {
    const p = plans.find((x) => x.id === planId);
    if (!p) return setForm((f) => ({ ...f, planId: null }));
    const promo = promotions.find((x) => x.id === promoId);
    const e = planEconomics(p, costs, promo ? { setupPct: promo.setupDiscountPct } : undefined);
    const months = form.plan.horizonMonths || 12;
    const promoMonths = promo ? Math.min(months, promo.monthlyDiscountMonths) : 0;
    const promoMonthNet = promo ? e.monthly.net * (1 - promo.monthlyDiscountPct / 100) : e.monthly.net;
    const avgMonthly = (promoMonthNet * promoMonths + e.monthly.net * (months - promoMonths)) / months;
    const revenue = e.setup.net + avgMonthly * months;
    const contrib = e.setup.contribution + e.monthly.contribution * months - (e.monthly.net - promoMonthNet) * promoMonths;
    setForm((f) => ({
      ...f,
      planId: p.id,
      promotionId: promoId,
      plan: { ...f.plan, ticketSetup: Math.round(e.setup.net * 100) / 100, ticketMonthly: Math.round(avgMonthly * 100) / 100, marginPct: revenue > 0 ? Math.round((contrib / revenue) * 1000) / 10 : f.plan.marginPct },
    }));
  };

  const pm = campaignPlanMetrics({ ...form, id: 'x', createdAt: '', updatedAt: '' });
  const am = campaignActualMetrics({ ...form, id: form.id ?? 'x', createdAt: '', updatedAt: '' }, quotes);

  const submit = () => {
    if (!form.name.trim()) {
      setError('Indique o nome da campanha');
      setTab('plano');
      return;
    }
    const saved = saveCampaign({ ...form, name: form.name.trim(), isDemo: false });
    toast.success(campaign ? 'Campanha atualizada' : 'Campanha criada', saved.name);
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="xl"
      title={campaign ? campaign.name : 'Nova campanha'}
      description="Planeamento = objetivo. Resultados = o que aconteceu (preencha no fim ou durante a campanha)."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={submit}>{campaign ? 'Guardar' : 'Criar campanha'}</Button>
        </>
      }
    >
      <div className="mb-5">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: 'plano', label: '1. Planeamento e objetivo', icon: <IconTarget /> },
            { value: 'real', label: '2. Resultados reais', icon: <IconChart /> },
          ]}
        />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        {tab === 'plano' ? (
          <div className="grid content-start gap-4 sm:grid-cols-2">
            <Field label="Nome" required error={error} className="sm:col-span-2">
              {(id) => <Input id={id} value={form.name} invalid={!!error} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ex.: Black Friday — Meta Ads Brasil" />}
            </Field>
            <Field label="Canal">
              {(id) => (
                <Select id={id} value={form.channel} onChange={(e) => {
                  const ch = e.target.value as CampaignChannel;
                  setForm({ ...form, channel: ch, influencer: ch === 'influencer' ? form.influencer ?? { name: '', handle: '', followers: 0, commissionPct: 0 } : null });
                }}>
                  {Object.entries(CHANNEL_LABEL).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Mercado">
              {() => (
                <Segmented<Market>
                  className="w-full"
                  value={form.market}
                  onChange={(mk) => setForm({ ...form, market: mk, currency: MARKET_CURRENCY[mk] as CurrencyCode, planId: null, promotionId: null })}
                  options={[
                    { value: 'PT', label: `${MARKET_FLAG.PT} PT (€)` },
                    { value: 'BR', label: `${MARKET_FLAG.BR} BR (R$)` },
                  ]}
                />
              )}
            </Field>
            <Field label="Início">{(id) => <Input id={id} type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />}</Field>
            <Field label="Fim">{(id) => <Input id={id} type="date" value={form.endDate} min={form.startDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />}</Field>
            <Field label="Plano a vender" hint="Preenche ticket e margem automaticamente.">
              {(id) => (
                <Select id={id} value={form.planId ?? ''} onChange={(e) => fillFromPlan(e.target.value || null)}>
                  <option value="">— Manual —</option>
                  {marketPlans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {products.find((x) => x.id === p.productId)?.name} {p.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Promoção associada">
              {(id) => (
                <Select id={id} value={form.promotionId ?? ''} onChange={(e) => (form.planId ? fillFromPlan(form.planId, e.target.value || null) : setForm({ ...form, promotionId: e.target.value || null }))}>
                  <option value="">Nenhuma</option>
                  {promotions.filter((p) => p.market === 'ALL' || p.market === form.market).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            {form.influencer && (
              <div className="grid gap-4 rounded-xl bg-slate-50 p-4 sm:col-span-2 sm:grid-cols-2">
                <Field label="Influenciador">{(id) => <Input id={id} value={form.influencer!.name} onChange={(e) => setForm({ ...form, influencer: { ...form.influencer!, name: e.target.value } })} />}</Field>
                <Field label="@ / canal">{(id) => <Input id={id} value={form.influencer!.handle} onChange={(e) => setForm({ ...form, influencer: { ...form.influencer!, handle: e.target.value } })} />}</Field>
                <Field label="Seguidores">{(id) => <NumberInput id={id} value={form.influencer!.followers} min={0} onValueChange={(n) => setForm({ ...form, influencer: { ...form.influencer!, followers: n } })} />}</Field>
                <Field label="Comissão por venda (%)" hint="Somada ao custo da campanha.">
                  {(id) => <NumberInput id={id} value={form.influencer!.commissionPct} min={0} max={100} onValueChange={(n) => setForm({ ...form, influencer: { ...form.influencer!, commissionPct: n } })} />}
                </Field>
              </div>
            )}
            <Field label={form.channel === 'influencer' ? `Cachê / fee (${cur})` : `Orçamento de anúncios (${cur})`}>
              {(id) => <NumberInput id={id} value={form.plan.budget} min={0} step={10} onValueChange={(n) => setPlan({ budget: n })} />}
            </Field>
            <Field label={`Outros custos (${cur})`} hint="Criativos, produção, ferramentas.">
              {(id) => <NumberInput id={id} value={form.plan.extraCosts} min={0} step={10} onValueChange={(n) => setPlan({ extraCosts: n })} />}
            </Field>
            <Field label={`Custo por lead esperado (${cur})`}>{(id) => <NumberInput id={id} value={form.plan.expectedCpl} min={0} step={0.5} onValueChange={(n) => setPlan({ expectedCpl: n })} />}</Field>
            <Field label="Conversão lead → venda (%)">{(id) => <NumberInput id={id} value={form.plan.expectedConversionPct} min={0} max={100} step={0.5} onValueChange={(n) => setPlan({ expectedConversionPct: n })} />}</Field>
            <Field label={`Ticket setup por venda (${cur}, s/ IVA)`}>{(id) => <NumberInput id={id} value={form.plan.ticketSetup} min={0} step={0.01} onValueChange={(n) => setPlan({ ticketSetup: n })} />}</Field>
            <Field label={`Mensalidade por venda (${cur}, s/ IVA)`}>{(id) => <NumberInput id={id} value={form.plan.ticketMonthly} min={0} step={0.01} onValueChange={(n) => setPlan({ ticketMonthly: n })} />}</Field>
            <Field label="Horizonte de receita (meses)" hint="Meses de mensalidade contados na receita (LTV).">
              {(id) => <NumberInput id={id} value={form.plan.horizonMonths} min={1} max={60} onValueChange={(n) => setPlan({ horizonMonths: Math.max(1, Math.round(n)) })} />}
            </Field>
            <Field label="Margem de contribuição (%)" hint="Vem do plano; ajuste se necessário.">
              {(id) => <NumberInput id={id} value={form.plan.marginPct} min={0} max={100} step={0.5} onValueChange={(n) => setPlan({ marginPct: n })} />}
            </Field>
            <Field label="ROAS objetivo">{(id) => <NumberInput id={id} value={form.plan.targetRoas} min={0} step={0.1} onValueChange={(n) => setPlan({ targetRoas: n })} />}</Field>
            <Field label="Estado">
              {(id) => (
                <Select id={id} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as CampaignStatus })}>
                  {Object.entries(STATUS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
        ) : (
          <div className="grid content-start gap-4 sm:grid-cols-2">
            <Field label={`Investimento real (${cur})`}>{(id) => <NumberInput id={id} value={form.actual.spend} min={0} step={0.01} onValueChange={(n) => setActual({ spend: n })} />}</Field>
            <Field label={`Outros custos reais (${cur})`}>{(id) => <NumberInput id={id} value={form.actual.extraCosts} min={0} step={0.01} onValueChange={(n) => setActual({ extraCosts: n })} />}</Field>
            <Field label="Impressões">{(id) => <NumberInput id={id} value={form.actual.impressions} min={0} onValueChange={(n) => setActual({ impressions: Math.round(n) })} />}</Field>
            <Field label="Cliques">{(id) => <NumberInput id={id} value={form.actual.clicks} min={0} onValueChange={(n) => setActual({ clicks: Math.round(n) })} />}</Field>
            <Field label="Leads (contactos recebidos)">{(id) => <NumberInput id={id} value={form.actual.leads} min={0} onValueChange={(n) => setActual({ leads: Math.round(n) })} />}</Field>
            <Field label="Vendas registadas manualmente" hint="Além dos orçamentos aprovados ligados.">
              {(id) => <NumberInput id={id} value={form.actual.sales} min={0} onValueChange={(n) => setActual({ sales: Math.round(n) })} />}
            </Field>
            <Field label={`Receita de setup manual (${cur}, s/ IVA)`}>{(id) => <NumberInput id={id} value={form.actual.revenueSetup} min={0} step={0.01} onValueChange={(n) => setActual({ revenueSetup: n })} />}</Field>
            <Field label={`Mensalidades novas manuais (${cur}/mês, s/ IVA)`}>{(id) => <NumberInput id={id} value={form.actual.revenueMonthly} min={0} step={0.01} onValueChange={(n) => setActual({ revenueMonthly: n })} />}</Field>
            <div className="sm:col-span-2">
              <Switch
                checked={form.useLinkedQuotes}
                onChange={(v) => setForm({ ...form, useLinkedQuotes: v })}
                label="Somar orçamentos aprovados ligados a esta campanha"
                description={`${am.linkedTotal} orçamento(s) ligado(s), ${am.linkedApproved} aprovado(s). Ligue um orçamento à campanha no passo “Condições” do criador.`}
              />
            </div>
            <Field label="Notas" className="sm:col-span-2">
              {(id) => <Textarea id={id} rows={3} value={form.actual.notes} onChange={(e) => setActual({ notes: e.target.value })} />}
            </Field>
          </div>
        )}
        <aside className="space-y-3 lg:sticky lg:top-0 lg:self-start" data-testid="campaign-preview">
          <MetricsCard title="Objetivo" m={pm} cur={cur} target={form.plan.targetRoas} />
          {(am.cost > 0 || am.revenue > 0) && <MetricsCard title="Real" m={am} cur={cur} target={form.plan.targetRoas} dark />}
        </aside>
      </div>
    </Dialog>
  );
}

function MetricsCard({ title, m, cur, target, dark }: { title: string; m: CampaignMetrics; cur: CurrencyCode; target: number; dark?: boolean }) {
  const f = (v: number) => formatCurrency(v, cur);
  const rows: [string, string][] = [
    ['Investimento total', f(m.cost)],
    ['Leads', formatNumber(m.leads, 0)],
    ['Vendas', formatNumber(m.sales, m.sales % 1 ? 1 : 0)],
    ['CPL', m.leads ? f(m.cpl) : '—'],
    ['CAC', m.sales ? f(m.cac) : '—'],
    ['Receita (horizonte)', f(m.revenue)],
    ['Receita imediata', f(m.revenueImmediate)],
    ['Lucro bruto', f(m.grossProfit)],
  ];
  return (
    <div className={cn('rounded-xl p-4 text-[12.5px]', dark ? 'bg-slate-900 text-white' : 'border border-slate-200')}>
      <p className={cn('mb-2 text-xs font-semibold uppercase tracking-wide', dark ? 'text-white/60' : 'text-slate-500')}>{title}</p>
      <div className="mb-3 grid grid-cols-2 gap-2">
        <div>
          <p className={dark ? 'text-white/60' : 'text-slate-400'}>ROAS</p>
          <p className={cn('text-xl font-semibold tabular-nums', !dark && roasTone(m.roas, target))}>{fx(m.roas)}</p>
        </div>
        <div>
          <p className={dark ? 'text-white/60' : 'text-slate-400'}>ROI</p>
          <p className={cn('text-xl font-semibold tabular-nums', !dark && (m.roi >= 0 ? 'text-emerald-700' : 'text-rose-700'))}>{formatPercent(m.roi, 0)}</p>
        </div>
      </div>
      {rows.map(([l, v]) => (
        <div key={l} className="flex justify-between gap-2 py-0.5">
          <span className={dark ? 'text-white/60' : 'text-slate-500'}>{l}</span>
          <span className="tabular-nums">{v}</span>
        </div>
      ))}
      <div className={cn('mt-2 flex justify-between border-t pt-2 font-semibold', dark ? 'border-white/15' : 'border-slate-100')}>
        <span>Lucro após campanha</span>
        <span className={cn('tabular-nums', !dark && (m.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'))}>{f(m.netProfit)}</span>
      </div>
      {m.breakEvenSales > 0 && <p className={cn('mt-2 text-[11px]', dark ? 'text-white/50' : 'text-slate-500')}>Precisa de {formatNumber(Math.ceil(m.breakEvenSales), 0)} venda(s) para pagar a campanha.</p>}
    </div>
  );
}

// ─────────────────────────── Detalhe ───────────────────────────

export function CampaignDetail({ id }: { id: string }) {
  const { campaigns, quotes, plans, products, promotions } = useAppData();
  const c = campaigns.find((x) => x.id === id);
  const [edit, setEdit] = useState(false);
  if (!c) {
    return (
      <Card>
        <EmptyState title="Campanha não encontrada" action={<Link to="/marketing" className={buttonVariants()}>Voltar</Link>} />
      </Card>
    );
  }
  const pm = campaignPlanMetrics(c);
  const am = campaignActualMetrics(c, quotes);
  const linked = quotes.filter((q) => q.campaignId === c.id);
  const plan = plans.find((p) => p.id === c.planId);
  const promo = promotions.find((p) => p.id === c.promotionId);
  const progress = campaignProgress(c);
  const f = (v: number) => formatCurrency(v, c.currency);
  const hasActual = am.cost > 0 || am.revenue > 0;
  const compare: [string, string, string, boolean | null][] = [
    ['Investimento', f(pm.cost), hasActual ? f(am.cost) : '—', hasActual ? am.cost <= pm.cost : null],
    ['Leads', formatNumber(pm.leads, 0), hasActual ? formatNumber(am.leads, 0) : '—', hasActual ? am.leads >= pm.leads : null],
    ['CPL', f(pm.cpl), hasActual && am.leads ? f(am.cpl) : '—', hasActual && am.leads ? am.cpl <= pm.cpl : null],
    ['Vendas', formatNumber(pm.sales, 1), hasActual ? String(am.sales) : '—', hasActual ? am.sales >= pm.sales : null],
    ['Conversão', formatPercent(c.plan.expectedConversionPct), hasActual && am.leads ? formatPercent(am.conversionPct) : '—', hasActual && am.leads ? am.conversionPct >= c.plan.expectedConversionPct : null],
    ['CAC', pm.sales ? f(pm.cac) : '—', hasActual && am.sales ? f(am.cac) : '—', hasActual && am.sales && pm.sales ? am.cac <= pm.cac : null],
    ['Receita (horizonte)', f(pm.revenue), hasActual ? f(am.revenue) : '—', hasActual ? am.revenue >= pm.revenue : null],
    ['ROAS', fx(pm.roas), hasActual ? fx(am.roas) : '—', hasActual ? am.roas >= c.plan.targetRoas : null],
    ['ROI', formatPercent(pm.roi, 0), hasActual ? formatPercent(am.roi, 0) : '—', hasActual ? am.roi >= 0 : null],
    ['Lucro após campanha', f(pm.netProfit), hasActual ? f(am.netProfit) : '—', hasActual ? am.netProfit >= 0 : null],
  ];
  return (
    <>
      <Link to="/marketing" className="mb-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-slate-500 hover:text-slate-900">
        <IconArrowLeft className="size-4" /> Marketing
      </Link>
      <PageHeader
        eyebrow={`${MARKET_FLAG[c.market]} ${MARKET_LABEL[c.market]} · ${CHANNEL_LABEL[c.channel]}`}
        title={c.name}
        description={`${formatDate(c.startDate)} – ${formatDate(c.endDate)}${plan ? ` · ${products.find((x) => x.id === plan.productId)?.name} ${plan.name}` : ''}${promo ? ` · ${promo.name}` : ''}`}
        actions={
          <Button onClick={() => setEdit(true)}>
            <IconPencil /> Editar / registar resultados
          </Button>
        }
      />
      <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-slate-200" title={`${Math.round(progress * 100)}% do período`}>
        <div className="h-full rounded-full bg-brand" style={{ width: `${progress * 100}%` }} />
      </div>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label="ROAS real" value={hasActual ? fx(am.roas) : '—'} sub={`Objetivo ${fx(c.plan.targetRoas, 1)} · projeção ${fx(pm.roas)}`} icon={<IconTarget />} tone="violet" />
        <Stat label="ROI real" value={hasActual ? formatPercent(am.roi, 0) : '—'} sub={`Projeção ${formatPercent(pm.roi, 0)}`} icon={<IconTrendUp />} tone="emerald" />
        <Stat label="CAC real" value={hasActual && am.sales ? f(am.cac) : '—'} sub={`${am.sales} venda(s)`} icon={<IconUsers />} tone="blue" />
        <Stat label="Lucro após campanha" value={hasActual ? f(am.netProfit) : '—'} sub={`Margem usada: ${formatPercent(c.plan.marginPct, 0)}`} icon={<IconWallet />} tone="amber" />
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_380px]">
        <Card>
          <CardHeader title="Objetivo vs. real" />
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]" data-testid="campaign-compare">
              <thead>
                <tr className="text-left text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-2.5">Métrica</th>
                  <th className="px-3 py-2.5 text-right">Objetivo</th>
                  <th className="px-5 py-2.5 text-right">Real</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {compare.map(([l, p, a, good]) => (
                  <tr key={l}>
                    <td className="px-5 py-2.5 text-slate-600">{l}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-500">{p}</td>
                    <td className={cn('px-5 py-2.5 text-right font-medium tabular-nums', good === null ? 'text-slate-400' : good ? 'text-emerald-700' : 'text-rose-700')}>{a}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!hasActual && (
            <p className="flex items-start gap-2 border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
              <IconWarning className="mt-px size-3.5 shrink-0" /> Ainda sem resultados. Registe o investimento e as vendas em “Editar / registar resultados”, ou ligue orçamentos a esta campanha.
            </p>
          )}
        </Card>
        <Card>
          <CardHeader title="Orçamentos ligados" description={`${linked.length} orçamento(s) · ${am.linkedApproved} aprovado(s)`} />
          {linked.length === 0 ? (
            <p className="px-5 py-6 text-center text-sm text-slate-500">Nenhum orçamento ligado. No criador de orçamentos, escolha esta campanha em “Origem”.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {linked.map((q) => (
                <li key={q.id}>
                  <Link to={`/orcamentos/${q.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium text-slate-900">{q.client.company}</span>
                      <span className="block text-xs text-slate-500">{q.number}</span>
                    </span>
                    <StatusBadge status={q.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <CampaignDialog open={edit} campaign={c} onClose={() => setEdit(false)} />
    </>
  );
}
