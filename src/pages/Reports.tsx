import { useMemo, useState } from 'react';
import { useAppData } from '@/store/appStore';
import { computeKPIs, filterByDate, monthlySeries, salesByCategory, withTotals } from '@/lib/analytics';
import { STATUS_META, STATUS_ORDER } from '@/lib/status';
import { addDays, downloadBlob, formatCurrency, formatDate, formatPercent, monthLabel, parseDate, todayISO } from '@/lib/utils';
import { Card, CardBody, CardHeader, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Segmented } from '@/components/ui/form';
import { Stat, StatusBadge } from '@/components/ui/misc';
import { HorizontalBars, Legend, LineChart, SERIES } from '@/components/charts/charts';
import { IconDownload, IconTarget, IconTrendUp, IconWallet, IconFiles } from '@/components/icons';
import { toast } from '@/store/toast';

type Period = '30' | '90' | '180' | '365' | 'year' | 'custom';

function monthsBetween(from: string, to: string) {
  const a = parseDate(from);
  const b = parseDate(to);
  return Math.max(1, Math.min(24, (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() + 1));
}

export default function Reports() {
  const data = useAppData();
  const cur = data.settings.currency;
  const money = (v: number) => formatCurrency(v, cur);
  const compact = (v: number) => formatCurrency(v, cur, { compact: true });
  const today = todayISO();
  const [period, setPeriod] = useState<Period>('180');
  const [cFrom, setCFrom] = useState(addDays(today, -90));
  const [cTo, setCTo] = useState(today);

  const [from, to] = useMemo(() => {
    if (period === 'custom') return [cFrom, cTo];
    if (period === 'year') return [`${today.slice(0, 4)}-01-01`, today];
    return [addDays(today, -Number(period)), today];
  }, [period, cFrom, cTo, today]);

  const quotes = useMemo(() => filterByDate(data.quotes, from, to), [data.quotes, from, to]);
  const kpi = useMemo(() => computeKPIs(quotes), [quotes]);
  const nMonths = monthsBetween(from, to);
  const months = useMemo(() => monthlySeries(quotes, nMonths, parseDate(to)), [quotes, nMonths, to]);
  const cats = useMemo(() => salesByCategory({ quotes, categories: data.categories }), [quotes, data.categories]);
  const catsAll = useMemo(() => salesByCategory({ quotes, categories: data.categories }, false), [quotes, data.categories]);

  const topClients = useMemo(() => {
    const m = new Map<string, { name: string; count: number; approved: number; value: number }>();
    for (const q of quotes.map(withTotals)) {
      const k = q.clientId ?? q.client.company;
      const r = m.get(k) ?? { name: q.client.company, count: 0, approved: 0, value: 0 };
      r.count++;
      if (q.status === 'approved') {
        r.approved++;
        r.value += q.valueBase;
      }
      m.set(k, r);
    }
    return [...m.values()].sort((a, b) => b.value - a.value || b.count - a.count).slice(0, 8);
  }, [quotes]);

  const exportCsv = () => {
    const rows = [
      ['Número', 'Cliente', 'Responsável', 'E-mail', 'Projeto', 'Emissão', 'Validade', 'Estado', 'Investimento inicial', 'Mensalidade', 'Investimento total', 'Moeda', 'Descontos'],
      ...quotes.map(withTotals).map((q) => [
        q.number,
        q.client.company,
        q.client.contact,
        q.client.email,
        q.title,
        q.issueDate,
        q.validUntil,
        STATUS_META[q.status].label,
        q.totals.initialTotal.toFixed(2).replace('.', ','),
        q.totals.monthlyTotal.toFixed(2).replace('.', ','),
        q.value.toFixed(2).replace('.', ','),
        q.currency,
        q.totals.totalDiscounts.toFixed(2).replace('.', ','),
      ]),
    ];
    const csv = '﻿' + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `relatorio-orcamentos-${from}_${to}.csv`);
    toast.success('Relatório exportado', `${quotes.length} orçamentos em CSV (abre no Excel).`);
  };

  return (
    <>
      <PageHeader
        title="Relatórios"
        description={`Período: ${formatDate(from)} – ${formatDate(to)} · ${quotes.length} orçamentos`}
        actions={
          <Button variant="secondary" onClick={exportCsv} disabled={!quotes.length}>
            <IconDownload /> Exportar CSV
          </Button>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="overflow-x-auto">
          <Segmented<Period>
            value={period}
            onChange={setPeriod}
            options={[
              { value: '30', label: '30 dias' },
              { value: '90', label: '90 dias' },
              { value: '180', label: '6 meses' },
              { value: '365', label: '12 meses' },
              { value: 'year', label: 'Este ano' },
              { value: 'custom', label: 'Personalizado' },
            ]}
          />
        </div>
        {period === 'custom' && (
          <div className="flex items-center gap-2">
            <Input type="date" value={cFrom} max={cTo} onChange={(e) => setCFrom(e.target.value)} aria-label="Desde" className="w-40" />
            <span className="text-xs text-slate-500">até</span>
            <Input type="date" value={cTo} min={cFrom} onChange={(e) => setCTo(e.target.value)} aria-label="Até" className="w-40" />
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label="Orçamentado no período" value={compact(kpi.totalValue)} sub={`${kpi.total} propostas`} icon={<IconFiles />} tone="brand" />
        <Stat label="Aprovado" value={compact(kpi.approvedValue)} sub={`${kpi.approved} propostas`} icon={<IconWallet />} tone="emerald" />
        <Stat label="Taxa de conversão" value={formatPercent(kpi.conversionRate)} sub={`${kpi.rejected} recusadas · ${kpi.expired} expiradas`} icon={<IconTarget />} tone="violet" />
        <Stat label="Receita recorrente aprovada" value={`${compact(kpi.approvedMonthly)}/mês`} sub={`Ticket médio ${compact(kpi.averageTicket)}`} icon={<IconTrendUp />} tone="blue" />
      </div>

      <Card className="mt-4">
        <CardHeader title="Desempenho mensal" description="Valor orçamentado e aprovado por mês" />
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
            height={260}
          />
        </CardBody>
        <div className="overflow-x-auto border-t border-slate-100">
          <table className="w-full min-w-[560px] text-[13px]">
            <thead>
              <tr className="text-left text-[11px] font-medium uppercase tracking-wide text-slate-500">
                <th className="px-5 py-2.5">Mês</th>
                <th className="px-3 py-2.5 text-right">Criados</th>
                <th className="px-3 py-2.5 text-right">Valor orçamentado</th>
                <th className="px-3 py-2.5 text-right">Aprovados</th>
                <th className="px-5 py-2.5 text-right">Valor aprovado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[...months].reverse().map((m) => (
                <tr key={m.key}>
                  <td className="px-5 py-2.5 font-medium capitalize text-slate-900">{monthLabel(m.key)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{m.created}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{money(m.createdValue)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{m.approved}</td>
                  <td className="px-5 py-2.5 text-right font-medium tabular-nums text-slate-900">{money(m.approvedValue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Vendas aprovadas por categoria" />
          <CardBody>
            {cats.length ? <HorizontalBars data={cats.map((c) => ({ label: c.name, value: c.value, color: c.color, sub: `${c.count} linha(s) aprovada(s)` }))} format={money} /> : <p className="py-6 text-center text-sm text-slate-500">Sem vendas aprovadas no período.</p>}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Orçamentos por estado" />
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <tbody className="divide-y divide-slate-100">
                {STATUS_ORDER.map((s) => {
                  const list = quotes.filter((q) => q.status === s).map(withTotals);
                  const val = list.reduce((a, q) => a + q.valueBase, 0);
                  return (
                    <tr key={s}>
                      <td className="px-5 py-3">
                        <StatusBadge status={s} />
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">{list.length}</td>
                      <td className="px-3 py-3 text-right text-slate-500 tabular-nums">{quotes.length ? formatPercent((list.length / quotes.length) * 100, 0) : '—'}</td>
                      <td className="px-5 py-3 text-right font-medium tabular-nums text-slate-900">{money(val)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
        <Card>
          <CardHeader title="Melhores clientes" description="Por valor aprovado no período" />
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="text-left text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-2.5">Cliente</th>
                  <th className="px-3 py-2.5 text-right">Propostas</th>
                  <th className="px-3 py-2.5 text-right">Aprovadas</th>
                  <th className="px-5 py-2.5 text-right">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {topClients.map((c) => (
                  <tr key={c.name}>
                    <td className="max-w-[220px] truncate px-5 py-2.5 font-medium text-slate-900">{c.name}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{c.count}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{c.approved}</td>
                    <td className="px-5 py-2.5 text-right font-medium tabular-nums text-slate-900">{money(c.value)}</td>
                  </tr>
                ))}
                {!topClients.length && (
                  <tr>
                    <td colSpan={4} className="px-5 py-6 text-center text-slate-500">
                      Sem dados no período.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
        <Card>
          <CardHeader title="Procura por categoria" description="Todas as propostas do período (não só aprovadas)" />
          <CardBody>
            {catsAll.length ? <HorizontalBars data={catsAll.map((c) => ({ label: c.name, value: c.value, color: c.color }))} format={compact} /> : <p className="py-6 text-center text-sm text-slate-500">Sem dados no período.</p>}
          </CardBody>
        </Card>
      </div>
    </>
  );
}
