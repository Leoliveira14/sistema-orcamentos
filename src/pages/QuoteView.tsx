import { useAppData } from '@/store/appStore';
import { Link } from '@/router/router';
import { withTotals } from '@/lib/analytics';
import { STATUS_META } from '@/lib/status';
import { formatCurrency, formatDate, formatDateTime } from '@/lib/utils';
import { Card, CardBody, CardHeader, EmptyState, PageHeader } from '@/components/ui/card';
import { buttonVariants } from '@/components/ui/button';
import { ScaledDocument } from '@/components/quote/ScaledDocument';
import { QuoteActionBar } from '@/components/quote/QuoteActions';
import { IconArrowLeft, IconBuilding, IconFile, IconHistory, IconMail, IconPhone } from '@/components/icons';

export default function QuoteView({ id }: { id: string }) {
  const quote = useAppData((d) => d.quotes.find((q) => q.id === id));
  const settings = useAppData((d) => d.settings);
  const categories = useAppData((d) => d.categories);
  const client = useAppData((d) => (quote?.clientId ? d.clients.find((c) => c.id === quote.clientId) : undefined));

  if (!quote) {
    return (
      <Card>
        <EmptyState
          icon={<IconFile />}
          title="Orçamento não encontrado"
          description="Pode ter sido eliminado ou o endereço está incorreto."
          action={
            <Link to="/orcamentos" className={buttonVariants()}>
              Ver orçamentos
            </Link>
          }
        />
      </Card>
    );
  }
  const q = withTotals(quote);
  const money = (v: number) => formatCurrency(v, q.currency);

  return (
    <>
      <Link to="/orcamentos" className="mb-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-slate-500 hover:text-slate-900">
        <IconArrowLeft className="size-4" /> Orçamentos
      </Link>
      <PageHeader eyebrow={q.number} title={q.client.company} description={q.title} actions={<QuoteActionBar quote={quote} />} />

      <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
        <div className="min-w-0 rounded-2xl bg-slate-100/70 p-3 sm:p-6">
          <ScaledDocument quote={quote} settings={settings} categories={categories} />
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Resumo" />
            <CardBody className="space-y-2.5 text-[13px]">
              <Row label="Investimento inicial" value={money(q.totals.initialTotal)} />
              <Row label="Mensalidade" value={`${money(q.totals.monthlyTotal)}/mês`} />
              <Row label="Descontos" value={money(q.totals.totalDiscounts)} />
              <div className="flex items-baseline justify-between border-t border-slate-100 pt-2.5">
                <span className="font-medium text-slate-900">Investimento total</span>
                <span className="text-base font-semibold text-slate-900 tabular-nums">{money(q.value)}</span>
              </div>
              <Row label="Emissão" value={formatDate(q.issueDate)} />
              <Row label="Validade" value={formatDate(q.validUntil)} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Cliente" icon={<IconBuilding />} action={client && <Link to={`/clientes/${client.id}`} className="text-xs font-medium text-brand hover:underline">Ficha</Link>} />
            <CardBody className="space-y-1.5 text-[13px]">
              <p className="font-medium text-slate-900">{q.client.contact}</p>
              {q.client.email && (
                <a href={`mailto:${q.client.email}`} className="flex items-center gap-2 text-slate-600 hover:text-brand">
                  <IconMail className="size-3.5" /> {q.client.email}
                </a>
              )}
              {q.client.phone && (
                <a href={`tel:${q.client.phone}`} className="flex items-center gap-2 text-slate-600 hover:text-brand">
                  <IconPhone className="size-3.5" /> {q.client.phone}
                </a>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Histórico" icon={<IconHistory />} />
            <CardBody>
              <ol className="relative space-y-4 border-l border-slate-200 pl-5">
                {[...q.history].reverse().map((h, i) => (
                  <li key={i} className="relative">
                    <span className={`absolute -left-[25px] top-1 size-2.5 rounded-full ring-4 ring-white ${STATUS_META[h.status].dot}`} />
                    <p className="text-[13px] font-medium text-slate-900">{h.status === 'draft' && i === q.history.length - 1 ? 'Criado' : STATUS_META[h.status].label}</p>
                    <p className="text-xs text-slate-500">
                      {formatDateTime(h.at)}
                      {h.note ? ` · ${h.note}` : ''}
                    </p>
                  </li>
                ))}
              </ol>
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-slate-500">{label}</span>
      <span className="text-slate-800 tabular-nums">{value}</span>
    </div>
  );
}
