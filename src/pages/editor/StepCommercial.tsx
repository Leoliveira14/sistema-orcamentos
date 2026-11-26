import type { CurrencyCode, DiscountScope, DiscountType, ItemKind, QuoteFee, QuoteItem } from '@/types';
import type { QuoteDraft } from '@/store/appStore';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Field, Input, NumberInput, Segmented, Select, Switch, Textarea } from '@/components/ui/form';
import { Button } from '@/components/ui/button';
import { IconCalculator, IconPercent, IconPlus, IconReceipt, IconTag, IconTrash } from '@/components/icons';
import { formatCurrency, uid } from '@/lib/utils';
import { calculateTotals, lineDiscount, lineGross, lineNet } from '@/lib/calculations';
import { KIND_META } from '@/lib/status';

interface Props {
  draft: QuoteDraft;
  onChange: (patch: Partial<QuoteDraft>) => void;
}

export function StepCommercial({ draft, onChange }: Props) {
  const cur = draft.currency as CurrencyCode;
  const money = (v: number) => formatCurrency(v, cur);
  const t = calculateTotals(draft);
  const updateItem = (id: string, patch: Partial<QuoteItem>) => onChange({ items: draft.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) });
  const updateFee = (id: string, patch: Partial<QuoteFee>) => onChange({ fees: draft.fees.map((f) => (f.id === id ? { ...f, ...patch } : f)) });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SummaryTile label="Investimento inicial" value={money(t.initialTotal)} sub="Pagamento único c/ taxas" tone="brand" />
        <SummaryTile label="Mensalidade" value={`${money(t.monthlyTotal)}`} sub="por mês" tone="teal" />
        <SummaryTile label="Serviços adicionais" value={money(t.additionalNet)} sub="incluídos no inicial (s/ IVA)" tone="orange" />
        <SummaryTile label="Investimento total" value={money(t.grandTotal)} sub={t.monthlyTotal > 0 ? `Inicial + ${draft.monthlyDuration} meses` : 'Pagamento único'} tone="dark" />
      </div>

      <Card>
        <CardHeader title="Preços, quantidades e descontos" description="Ajuste cada linha. Todos os valores são recalculados em tempo real." icon={<IconCalculator />} />
        {/* Desktop: tabela */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[820px] text-[13px]">
            <thead>
              <tr className="border-b border-slate-100 text-left text-[11px] font-medium uppercase tracking-wide text-slate-500">
                <th className="px-5 py-2.5">Serviço</th>
                <th className="w-40 px-2 py-2.5">Tipo</th>
                <th className="w-28 px-2 py-2.5 text-right">Preço unit.</th>
                <th className="w-20 px-2 py-2.5 text-right">Qtd.</th>
                <th className="w-48 px-2 py-2.5">Desconto</th>
                <th className="w-32 px-5 py-2.5 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {draft.items.map((it) => (
                <tr key={it.id} className="align-middle">
                  <td className="px-5 py-3">
                    <p className="font-medium text-slate-900">{it.name}</p>
                    <p className="text-xs text-slate-500">{it.unit}</p>
                  </td>
                  <td className="px-2 py-3">
                    <Select value={it.kind} onChange={(e) => updateItem(it.id, { kind: e.target.value as ItemKind })} className="h-8 text-[13px]" aria-label="Tipo">
                      {(['one_time', 'monthly', 'additional'] as ItemKind[]).map((k) => (
                        <option key={k} value={k}>
                          {KIND_META[k].label}
                        </option>
                      ))}
                    </Select>
                  </td>
                  <td className="px-2 py-3">
                    <NumberInput value={it.unitPrice} min={0} step={0.01} onValueChange={(n) => updateItem(it.id, { unitPrice: n, locked: false })} className="h-8 text-right" aria-label="Preço unitário" />
                  </td>
                  <td className="px-2 py-3">
                    <NumberInput value={it.quantity} min={0} step={1} onValueChange={(n) => updateItem(it.id, { quantity: n })} className="h-8 text-right" aria-label="Quantidade" />
                  </td>
                  <td className="px-2 py-3">
                    <DiscountInput type={it.discountType} value={it.discountValue} cur={cur} onType={(d) => updateItem(it.id, { discountType: d })} onValue={(n) => updateItem(it.id, { discountValue: n })} />
                  </td>
                  <td className="px-5 py-3 text-right tabular-nums">
                    {lineDiscount(it) > 0 && <p className="text-[11px] text-slate-400 line-through">{money(lineGross(it))}</p>}
                    <p className="font-semibold text-slate-900">
                      {money(lineNet(it))}
                      {it.kind === 'monthly' && <span className="text-xs font-normal text-slate-500">/mês</span>}
                    </p>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {/* Mobile: cartões */}
        <ul className="divide-y divide-slate-100 md:hidden">
          {draft.items.map((it) => (
            <li key={it.id} className="space-y-3 px-4 py-4">
              <div className="flex items-start justify-between gap-3">
                <p className="font-medium text-slate-900">{it.name}</p>
                <p className="shrink-0 text-sm font-semibold text-slate-900 tabular-nums">
                  {money(lineNet(it))}
                  {it.kind === 'monthly' && <span className="text-xs font-normal text-slate-500">/mês</span>}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Preço unit.">{(id) => <NumberInput id={id} value={it.unitPrice} min={0} step={0.01} onValueChange={(n) => updateItem(it.id, { unitPrice: n, locked: false })} />}</Field>
                <Field label="Quantidade">{(id) => <NumberInput id={id} value={it.quantity} min={0} onValueChange={(n) => updateItem(it.id, { quantity: n })} />}</Field>
              </div>
              <Select value={it.kind} onChange={(e) => updateItem(it.id, { kind: e.target.value as ItemKind })} aria-label="Tipo">
                {(['one_time', 'monthly', 'additional'] as ItemKind[]).map((k) => (
                  <option key={k} value={k}>
                    {KIND_META[k].label}
                  </option>
                ))}
              </Select>
              <DiscountInput type={it.discountType} value={it.discountValue} cur={cur} onType={(d) => updateItem(it.id, { discountType: d })} onValue={(n) => updateItem(it.id, { discountValue: n })} />
            </li>
          ))}
        </ul>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Desconto global e IVA" icon={<IconPercent />} />
          <CardBody className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Desconto global" hint={draft.globalDiscountType === 'percent' ? 'Percentagem sobre os serviços' : 'Valor fixo deduzido aos serviços'}>
                {() => (
                  <DiscountInput
                    type={draft.globalDiscountType}
                    value={draft.globalDiscountValue}
                    cur={cur}
                    onType={(d) => onChange({ globalDiscountType: d })}
                    onValue={(n) => onChange({ globalDiscountValue: n })}
                  />
                )}
              </Field>
              <Field label="Aplicar a">
                {(id) => (
                  <Select id={id} value={draft.globalDiscountScope} onChange={(e) => onChange({ globalDiscountScope: e.target.value as DiscountScope })}>
                    <option value="one_time">Investimento inicial</option>
                    <option value="monthly">Mensalidade</option>
                    <option value="all">Inicial e mensalidade</option>
                  </Select>
                )}
              </Field>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <Switch checked={draft.vatEnabled} onChange={(v) => onChange({ vatEnabled: v })} label="Aplicar IVA" description="Os totais apresentados ao cliente incluem IVA." />
              {draft.vatEnabled && (
                <div className="mt-4 grid grid-cols-[1fr_auto] items-end gap-3">
                  <Field label="Taxa de IVA (%)">{(id) => <NumberInput id={id} value={draft.vatRate} min={0} max={100} step={0.5} onValueChange={(n) => onChange({ vatRate: n })} />}</Field>
                  <Segmented
                    size="sm"
                    value={String(draft.vatRate)}
                    onChange={(v) => onChange({ vatRate: Number(v) })}
                    options={['23', '13', '6', '0'].map((v) => ({ value: v, label: `${v}%` }))}
                  />
                </div>
              )}
            </div>
            <Field label="Duração considerada para mensalidades (meses)" hint="Usada no cálculo do investimento total.">
              {(id) => <NumberInput id={id} value={draft.monthlyDuration} min={1} max={120} onValueChange={(n) => onChange({ monthlyDuration: Math.max(1, Math.round(n)) })} />}
            </Field>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Taxas adicionais"
            description="Ex.: deslocação, licenças, setup"
            icon={<IconReceipt />}
            action={
              <Button size="sm" variant="secondary" onClick={() => onChange({ fees: [...draft.fees, { id: uid('fee'), label: '', amount: 0, kind: 'one_time' }] })}>
                <IconPlus /> Adicionar
              </Button>
            }
          />
          <CardBody className="space-y-3">
            {draft.fees.length === 0 && <p className="py-4 text-center text-[13px] text-slate-500">Sem taxas adicionais.</p>}
            {draft.fees.map((f) => (
              <div key={f.id} className="grid grid-cols-[1fr_110px_auto] items-center gap-2 sm:grid-cols-[1fr_120px_130px_auto]">
                <Input value={f.label} placeholder="Descrição da taxa" onChange={(e) => updateFee(f.id, { label: e.target.value })} aria-label="Descrição da taxa" className="col-span-3 sm:col-span-1" />
                <NumberInput value={f.amount} min={0} step={0.01} onValueChange={(n) => updateFee(f.id, { amount: n })} aria-label="Valor" />
                <Select value={f.kind} onChange={(e) => updateFee(f.id, { kind: e.target.value as QuoteFee['kind'] })} aria-label="Periodicidade">
                  <option value="one_time">Única</option>
                  <option value="monthly">Mensal</option>
                </Select>
                <Button variant="destructive-ghost" size="icon-sm" onClick={() => onChange({ fees: draft.fees.filter((x) => x.id !== f.id) })} aria-label="Remover taxa">
                  <IconTrash />
                </Button>
              </div>
            ))}
            <div className="border-t border-slate-100 pt-4">
              <Field label="Condições especiais" hint="Ex.: oferta do primeiro mês, preço fidelização 12 meses.">
                {(id) => <Textarea id={id} rows={3} value={draft.specialConditions} onChange={(e) => onChange({ specialConditions: e.target.value })} />}
              </Field>
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function DiscountInput({ type, value, onType, onValue, cur }: { type: DiscountType; value: number; onType: (t: DiscountType) => void; onValue: (n: number) => void; cur: CurrencyCode }) {
  return (
    <div className="flex items-center gap-1.5">
      <Segmented size="sm" value={type} onChange={onType} options={[{ value: 'percent', label: '%' }, { value: 'fixed', label: cur === 'EUR' ? '€' : cur }]} />
      <NumberInput value={value} min={0} max={type === 'percent' ? 100 : undefined} step={type === 'percent' ? 1 : 0.01} onValueChange={onValue} className="h-8 min-w-0 flex-1" aria-label="Valor do desconto" leading={<IconTag />} />
    </div>
  );
}

function SummaryTile({ label, value, sub, tone }: { label: string; value: string; sub: string; tone: 'brand' | 'teal' | 'orange' | 'dark' }) {
  const tones = {
    brand: 'bg-white border-slate-200/80',
    teal: 'bg-white border-slate-200/80',
    orange: 'bg-white border-slate-200/80',
    dark: 'bg-slate-900 border-slate-900 text-white',
  };
  const bars = { brand: 'bg-brand', teal: 'bg-teal-500', orange: 'bg-orange-500', dark: 'bg-white/40' };
  return (
    <div className={`relative overflow-hidden rounded-xl border p-4 shadow-card ${tones[tone]}`}>
      <span className={`absolute inset-x-0 top-0 h-0.5 ${bars[tone]}`} />
      <p className={`text-xs font-medium ${tone === 'dark' ? 'text-white/70' : 'text-slate-500'}`}>{label}</p>
      <p className={`mt-1 text-lg font-semibold tracking-tight tabular-nums sm:text-xl ${tone === 'dark' ? 'text-white' : 'text-slate-900'}`} data-testid={`tile-${tone}`}>
        {value}
      </p>
      <p className={`text-[11px] ${tone === 'dark' ? 'text-white/60' : 'text-slate-400'}`}>{sub}</p>
    </div>
  );
}
