import { useMemo } from 'react';
import { useAppData } from '@/store/appStore';
import { useQuotesWithTotals } from '@/hooks/common';
import { computeKPIs, monthlySeries, salesByCategory } from '@/lib/analytics';
import { formatCurrency, formatPercent, monthLabel, relativeTime } from '@/lib/utils';
import { STATUS_META } from '@/lib/status';
import { Link } from '@/router/router';
import { Card, CardBody, CardHeader, EmptyState, PageHeader } from '@/components/ui/card';
import { Stat, StatusBadge } from '@/components/ui/misc';
import { buttonVariants } from '@/components/ui/button';
import { DonutChart, GroupedBarChart, HorizontalBars, Legend, LineChart, SERIES } from '@/components/charts/charts';
import {
  IconArrowRight,
  IconChart,
  IconError,
  IconFilePlus,
  IconFiles,
  IconHistory,
  IconHourglass,
  IconPie,
  IconSend,
  IconSuccess,
  IconTarget,
  IconTrendUp,
  IconWallet,
} from '@/components/icons';
import type { QuoteStatus } from '@/types';
import { daysBetween, todayISO } from '@/lib/utils';
import { campaignActualMetrics, effectivePromoStatus, nextBlackFriday, planEconomics } from '@/lib/economics';
import { convert } from '@/lib/fx';
import { IconTag, IconZap } from '@/components/icons';

export default function Dashboard() {
  const data = useAppData();
  const quotes = useQuotesWithTotals();
  const cur = data.settings.currency;
  const compact = (v: number) => formatCurrency(v, cur, { compact: true });

  const kpi = useMemo(() => computeKPIs(data.quotes), [data.quotes]);
  const months = useMemo(() => monthlySeries(data.quotes, 6), [data.quotes]);
  const byCategory = useMemo(() => salesByCategory(data).slice(0, 7), [data]);

  const activity = useMemo(() => {
    const events = data.quotes.flatMap((q) => q.history.map((h) => ({ quote: q, ev: h })));
    return events.sort((a, b) => b.ev.at.localeCompare(a.ev.at)).slice(0, 7);
  }, [data.quotes]);

  const statusDonut = (
    [
      { s: 'approved', color: '#0ca30c' },
      { s: 'sent', color: SERIES[0] },
      { s: 'viewed', color: SERIES[6] },
      { s: 'draft', color: '#a3a29d' },
      { s: 'rejected', color: '#d03b3b' },
      { s: 'expired', color: '#fab219' },
    ] as { s: QuoteStatus; color: string }[]
  ).map((x) => ({ label: STATUS_META[x.s].label, value: quotes.filter((q) => q.status === x.s).length, color: x.color }));

  const greeting = (() => {
    const h = new Date().getHours();
    return h < 12 ? 'Bom dia' : h < 20 ? 'Boa tarde' : 'Boa noite';
  })();

  if (quotes.length === 0) {
    return (
      <>
        <PageHeader title={`${greeting}, ${data.settings.userName}`} description="Ainda não existem orçamentos. Comece por criar o primeiro." />
        <Card>
          <EmptyState
            icon={<IconFiles />}
            title="Sem orçamentos ainda"
            description="Crie a primeira proposta comercial para ver aqui indicadores, gráficos e atividade."
            action={
              <Link to="/orcamentos/novo" className={buttonVariants()}>
                <IconFilePlus /> Criar orçamento
              </Link>
            }
          />
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow={new Intl.DateTimeFormat('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())}
        title={`${greeting}, ${data.settings.userName.split(' ')[0]}`}
        description="Visão geral da atividade comercial, calculada a partir dos orçamentos registados."
        actions={
          <>
            <Link to="/relatorios" className={buttonVariants({ variant: 'secondary' })}>
              <IconChart /> Relatórios
            </Link>
            <Link to="/orcamentos/novo" className={buttonVariants()}>
              <IconFilePlus /> Novo orçamento
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Stat label="Valor total orçamentado" value={compact(kpi.totalValue)} sub={`${kpi.total} orçamentos criados`} icon={<IconWallet />} tone="brand" />
        <Stat label="Valor total aprovado" value={compact(kpi.approvedValue)} sub={`Ticket médio ${compact(kpi.averageTicket)}`} icon={<IconTrendUp />} tone="emerald" />
        <Stat label="Taxa de conversão" value={formatPercent(kpi.conversionRate)} sub={`${kpi.approved} de ${kpi.sent} enviados`} icon={<IconTarget />} tone="violet" />
        <Stat label="Em negociação" value={compact(kpi.pendingValue)} sub={`${kpi.pending} propostas pendentes`} icon={<IconHourglass />} tone="amber" />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 sm:mt-4 sm:grid-cols-3 sm:gap-4 xl:grid-cols-5">
        {[
          { label: 'Criados', value: kpi.total, icon: <IconFiles />, to: '/orcamentos' },
          { label: 'Enviados', value: kpi.sent, icon: <IconSend />, to: '/orcamentos?estado=sent' },
          { label: 'Aprovados', value: kpi.approved, icon: <IconSuccess />, to: '/orcamentos?estado=approved' },
          { label: 'Pendentes', value: kpi.pending, icon: <IconHourglass />, to: '/orcamentos?estado=pending' },
          { label: 'Recusados', value: kpi.rejected, icon: <IconError />, to: '/orcamentos?estado=rejected' },
        ].map((x) => (
          <Link key={x.label} to={x.to} className="group flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-card transition hover:border-slate-300 hover:shadow-md">
            <span className="grid size-8 place-items-center rounded-lg bg-slate-100 text-slate-500 group-hover:bg-brand/10 group-hover:text-brand [&_svg]:size-4">{x.icon}</span>
            <span className="min-w-0">
              <span className="block text-lg font-semibold leading-tight text-slate-900 tabular-nums">{x.value}</span>
              <span className="block text-xs text-slate-500">{x.label}</span>
            </span>
          </Link>
        ))}
      </div>

      <BusinessStrip />

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Evolução dos orçamentos" description="Valor orçamentado vs. aprovado nos últimos 6 meses" icon={<IconTrendUp />} />
          <CardBody>
            <Legend
              className="mb-3"
              items={[
                { label: 'Orçamentado', color: SERIES[0] },
                { label: 'Aprovado', color: SERIES[2] },
              ]}
            />
            <LineChart
              labels={months.map((m) => monthLabel(m.key))}
              series={[
                { name: 'Orçamentado', color: SERIES[0], values: months.map((m) => m.createdValue) },
                { name: 'Aprovado', color: SERIES[2], values: months.map((m) => m.approvedValue) },
              ]}
              format={compact}
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Aprovados vs. pendentes" description="Distribuição por estado" icon={<IconPie />} />
          <CardBody>
            <DonutChart
              data={statusDonut}
              center={
                <>
                  <span className="text-2xl font-semibold text-slate-900 tabular-nums">{kpi.total}</span>
                  <span className="text-xs text-slate-500">orçamentos</span>
                </>
              }
            />
            <Legend className="mt-5 justify-center" items={statusDonut.map((d) => ({ label: d.label, color: d.color, value: d.value }))} />
          </CardBody>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card>
          <CardHeader title="Vendas por categoria" description="Valor aprovado (mensalidades × duração)" icon={<IconChart />} />
          <CardBody>
            {byCategory.length ? (
              <HorizontalBars data={byCategory.map((c) => ({ label: c.name, value: c.value, color: c.color }))} format={compact} />
            ) : (
              <p className="py-8 text-center text-sm text-slate-500">Ainda sem orçamentos aprovados.</p>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Desempenho comercial mensal" description="Nº de propostas criadas vs. aprovadas" icon={<IconTarget />} />
          <CardBody>
            <Legend
              className="mb-3"
              items={[
                { label: 'Criadas', color: SERIES[0] },
                { label: 'Aprovadas', color: SERIES[2] },
              ]}
            />
            <GroupedBarChart
              labels={months.map((m) => monthLabel(m.key))}
              series={[
                { name: 'Criadas', color: SERIES[0], values: months.map((m) => m.created) },
                { name: 'Aprovadas', color: SERIES[2], values: months.map((m) => m.approved) },
              ]}
              format={(v) => String(Math.round(v))}
              height={220}
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Atividade recente"
            icon={<IconHistory />}
            action={
              <Link to="/orcamentos" className="text-xs font-medium text-brand hover:underline">
                Ver todos
              </Link>
            }
          />
          <ul className="divide-y divide-slate-100">
            {activity.map(({ quote, ev }, i) => (
              <li key={`${quote.id}-${i}`}>
                <Link to={`/orcamentos/${quote.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50">
                  <span className={`size-2 shrink-0 rounded-full ${STATUS_META[ev.status].dot}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-slate-900">
                      {quote.number} · {quote.client.company}
                    </span>
                    <span className="block text-xs text-slate-500">
                      {ev.status === 'draft' ? 'Criado' : `Marcado como ${STATUS_META[ev.status].label.toLowerCase()}`} · {relativeTime(ev.at)}
                    </span>
                  </span>
                  <IconArrowRight className="size-3.5 text-slate-300" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader
          title="Propostas a acompanhar"
          description="Enviadas e a aguardar resposta do cliente"
          action={
            <Link to="/orcamentos?estado=pending" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
              Ver todas <IconArrowRight />
            </Link>
          }
        />
        {quotes.filter((q) => q.status === 'sent' || q.status === 'viewed').length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-slate-500">Sem propostas pendentes.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {quotes
              .filter((q) => q.status === 'sent' || q.status === 'viewed')
              .sort((a, b) => a.validUntil.localeCompare(b.validUntil))
              .slice(0, 5)
              .map((q) => (
                <li key={q.id}>
                  <Link to={`/orcamentos/${q.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 hover:bg-slate-50">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-medium text-slate-900">{q.client.company}</span>
                      <span className="block truncate text-xs text-slate-500">
                        {q.number} · {q.title}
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
    </>
  );
}

/** Faixa de negócio: receita recorrente, margem dos planos, marketing e Black Friday. */
function BusinessStrip() {
  const { plans, costs, promotions, campaigns, quotes, settings } = useAppData();
  const base = settings.currency;
  const kpi = useMemo(() => computeKPIs(quotes), [quotes]);
  const margins = plans.filter((p) => p.active && p.monthlyPrice > 0).map((p) => planEconomics(p, costs).monthly.marginPct);
  const avgMargin = margins.length ? margins.reduce((a, b) => a + b, 0) / margins.length : 0;
  const mk = campaigns.map((c) => ({ c, m: campaignActualMetrics(c, quotes) })).filter((x) => x.m.cost > 0);
  const spend = mk.reduce((s, x) => s + convert(x.m.cost, x.c.currency, base), 0);
  const rev = mk.reduce((s, x) => s + convert(x.m.revenue, x.c.currency, base), 0);
  const today = todayISO();
  const bf = nextBlackFriday(today);
  const days = daysBetween(today, bf);
  const active = promotions.filter((p) => effectivePromoStatus(p) === 'active').length;
  const drafts = promotions.filter((p) => p.status === 'draft').length;
  return (
    <div className="mt-3 grid gap-3 sm:mt-4 sm:gap-4 md:grid-cols-2 xl:grid-cols-4">
      <Link to="/produtos?tab=simulador" className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-card transition hover:shadow-md">
        <p className="text-[13px] font-medium text-slate-500">Receita recorrente aprovada</p>
        <p className="mt-1 text-xl font-semibold text-slate-900 tabular-nums">{formatCurrency(kpi.approvedMonthly, base)}<span className="text-sm font-normal text-slate-500">/mês</span></p>
        <p className="text-xs text-slate-500">PT + BR convertidos (1 € = R$ {costs.eurToBrl.toLocaleString('pt-PT')})</p>
      </Link>
      <Link to="/produtos" className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-card transition hover:shadow-md">
        <p className="text-[13px] font-medium text-slate-500">Margem média dos planos</p>
        <p className="mt-1 text-xl font-semibold text-slate-900 tabular-nums">{formatPercent(avgMargin)}</p>
        <p className="text-xs text-slate-500">{margins.length} planos ativos · ver custos</p>
      </Link>
      <Link to="/marketing" className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-card transition hover:shadow-md">
        <p className="text-[13px] font-medium text-slate-500">ROAS do marketing</p>
        <p className="mt-1 text-xl font-semibold text-slate-900 tabular-nums">{spend > 0 ? `${(rev / spend).toLocaleString('pt-PT', { maximumFractionDigits: 2 })}×` : '—'}</p>
        <p className="text-xs text-slate-500">{spend > 0 ? `${formatCurrency(spend, base, { compact: true })} investidos` : 'Sem resultados registados'}</p>
      </Link>
      <Link to="/promocoes" className="flex items-center gap-3 rounded-xl bg-gradient-to-br from-slate-900 to-brand p-4 text-white shadow-card transition hover:shadow-md">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/10">{active ? <IconTag className="size-5" /> : <IconZap className="size-5" />}</span>
        <span className="min-w-0">
          <span className="block text-[13px] text-white/70">Black Friday {bf.slice(0, 4)}</span>
          <span className="block text-lg font-semibold">{days > 0 ? `Faltam ${days} dia${days === 1 ? '' : 's'}` : days === 0 ? 'É hoje!' : 'A decorrer'}</span>
          <span className="block text-xs text-white/70">{active} ativa(s) · {drafts} em rascunho</span>
        </span>
      </Link>
    </div>
  );
}
