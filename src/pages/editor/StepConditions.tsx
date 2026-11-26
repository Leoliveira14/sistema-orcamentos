import { useState } from 'react';
import type { QuoteDraft } from '@/store/appStore';
import { useAppData } from '@/store/appStore';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Field, Input, NumberInput, Select, Textarea } from '@/components/ui/form';
import { Button } from '@/components/ui/button';
import { IconCalendar, IconChecklist, IconFile, IconPlus, IconRestore, IconTag, IconX } from '@/components/icons';
import { addDays, daysBetween, formatCurrency } from '@/lib/utils';
import { calculateTotals } from '@/lib/calculations';
import type { Errors } from '@/lib/validation';

export type ConditionsErrors = Errors<Pick<QuoteDraft, 'issueDate' | 'validUntil' | 'installments' | 'title'>>;

const PAYMENT_PRESETS = [
  '50% na adjudicação e 50% na entrega.',
  '100% na adjudicação.',
  '30% na adjudicação, 40% a meio do projeto e 30% na entrega.',
  'Pagamento em prestações mensais iguais, por débito direto.',
];

export function StepConditions({ draft, onChange, errors, onPromotion }: { draft: QuoteDraft; onChange: (p: Partial<QuoteDraft>) => void; errors: ConditionsErrors; onPromotion: (id: string | null) => void }) {
  const settings = useAppData((d) => d.settings);
  const campaigns = useAppData((d) => d.campaigns);
  const promotions = useAppData((d) => d.promotions);
  const [benefit, setBenefit] = useState('');
  const validity = daysBetween(draft.issueDate, draft.validUntil);
  const t = calculateTotals(draft);

  const addBenefit = () => {
    const b = benefit.trim();
    if (!b) return;
    onChange({ benefits: [...draft.benefits, b] });
    setBenefit('');
  };

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card className="xl:col-span-2">
        <CardHeader title="Origem e promoção" description="Ligue o orçamento à campanha que o gerou (ROAS/ROI) e aplique uma promoção ativa." icon={<IconTag />} />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <Field label="Campanha de origem" hint="Quando aprovado, a receita conta para o ROAS da campanha.">
            {(id) => (
              <Select id={id} value={draft.campaignId ?? ''} onChange={(e) => onChange({ campaignId: e.target.value || null })}>
                <option value="">Sem campanha (orgânico / indicação)</option>
                {campaigns
                  .filter((c) => c.market === draft.market)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </Select>
            )}
          </Field>
          <Field
            label="Promoção"
            hint={
              draft.promotionId
                ? `${draft.promoMonthlyPct > 0 ? `−${draft.promoMonthlyPct}% nas ${draft.promoMonthlyMonths} primeiras mensalidades. ` : ''}O desconto no setup é aplicado às linhas de plano.`
                : 'Aplica os descontos da promoção às linhas de plano.'
            }
          >
            {(id) => (
              <Select id={id} value={draft.promotionId ?? ''} onChange={(e) => onPromotion(e.target.value || null)}>
                <option value="">Sem promoção</option>
                {promotions
                  .filter((p) => p.market === 'ALL' || p.market === draft.market)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                      {p.status === 'draft' ? ' (rascunho)' : ''}
                    </option>
                  ))}
              </Select>
            )}
          </Field>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Prazos e pagamento" icon={<IconCalendar />} />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <Field label="Data de emissão" required error={errors.issueDate}>
            {(id) => <Input id={id} type="date" value={draft.issueDate} invalid={!!errors.issueDate} onChange={(e) => onChange({ issueDate: e.target.value, validUntil: addDays(e.target.value, Math.max(1, validity)) })} />}
          </Field>
          <Field label="Validade da proposta" required error={errors.validUntil} hint={validity > 0 ? `${validity} dias após a emissão` : undefined}>
            {(id) => (
              <div className="grid grid-cols-[1fr_auto] gap-2">
                <Input id={id} type="date" value={draft.validUntil} invalid={!!errors.validUntil} min={draft.issueDate} onChange={(e) => onChange({ validUntil: e.target.value })} />
                <Select aria-label="Validade rápida" value="" onChange={(e) => e.target.value && onChange({ validUntil: addDays(draft.issueDate, Number(e.target.value)) })} className="w-24">
                  <option value="">Dias</option>
                  {[7, 15, 30, 45, 60, 90].map((d) => (
                    <option key={d} value={d}>
                      {d} dias
                    </option>
                  ))}
                </Select>
              </div>
            )}
          </Field>
          <Field label="Prazo de execução" className="sm:col-span-2">
            {(id) => <Input id={id} value={draft.executionTime} placeholder="Ex.: 30 dias úteis após adjudicação" onChange={(e) => onChange({ executionTime: e.target.value })} />}
          </Field>
          <Field label="Condições de pagamento" className="sm:col-span-2">
            {(id) => (
              <>
                <Textarea id={id} rows={3} value={draft.paymentTerms} onChange={(e) => onChange({ paymentTerms: e.target.value })} />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {PAYMENT_PRESETS.map((p) => (
                    <button key={p} type="button" onClick={() => onChange({ paymentTerms: p })} className="rounded-full bg-slate-100 px-2.5 py-1 text-[11.5px] text-slate-600 hover:bg-slate-200">
                      {p.length > 38 ? `${p.slice(0, 36)}…` : p}
                    </button>
                  ))}
                </div>
              </>
            )}
          </Field>
          <Field
            label="Número de prestações"
            error={errors.installments}
            hint={draft.installments > 1 ? `${draft.installments} × ${formatCurrency(t.installmentValue, draft.currency)} (investimento inicial)` : 'Pagamento único do investimento inicial'}
          >
            {(id) => <NumberInput id={id} value={draft.installments} min={1} max={60} onValueChange={(n) => onChange({ installments: Math.max(1, Math.round(n)) })} />}
          </Field>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Projeto" icon={<IconFile />} />
        <CardBody className="space-y-4">
          <Field label="Título do projeto" hint="Aparece no topo da proposta e na lista de orçamentos." error={errors.title}>
            {(id) => <Input id={id} value={draft.title} placeholder="Ex.: Automação de atendimento e captação de leads" onChange={(e) => onChange({ title: e.target.value })} />}
          </Field>
          <Field label="Descrição do projeto">
            {(id) => <Textarea id={id} rows={5} value={draft.projectDescription} onChange={(e) => onChange({ projectDescription: e.target.value })} />}
          </Field>
          <Field label="Observações" hint="Visível na proposta.">
            {(id) => <Textarea id={id} rows={3} value={draft.notes} onChange={(e) => onChange({ notes: e.target.value })} />}
          </Field>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Benefícios incluídos" description="Lista de valor acrescentado apresentada ao cliente" icon={<IconChecklist />} />
        <CardBody>
          <ul className="space-y-2">
            {draft.benefits.map((b, i) => (
              <li key={i} className="flex items-center gap-2">
                <Input value={b} onChange={(e) => onChange({ benefits: draft.benefits.map((x, j) => (j === i ? e.target.value : x)) })} aria-label={`Benefício ${i + 1}`} />
                <Button variant="ghost" size="icon-sm" onClick={() => onChange({ benefits: draft.benefits.filter((_, j) => j !== i) })} aria-label="Remover benefício">
                  <IconX />
                </Button>
              </li>
            ))}
          </ul>
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              addBenefit();
            }}
          >
            <Input value={benefit} onChange={(e) => setBenefit(e.target.value)} placeholder="Novo benefício…" aria-label="Novo benefício" />
            <Button type="submit" variant="secondary">
              <IconPlus /> Adicionar
            </Button>
          </form>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Termos e condições"
          icon={<IconChecklist />}
          action={
            <Button size="sm" variant="ghost" onClick={() => onChange({ terms: settings.defaultTerms })}>
              <IconRestore /> Repor padrão
            </Button>
          }
        />
        <CardBody>
          <Textarea rows={10} value={draft.terms} onChange={(e) => onChange({ terms: e.target.value })} className="font-mono text-[12.5px]" aria-label="Termos e condições" />
          <p className="mt-1.5 text-xs text-slate-500">Cada linha é apresentada como um parágrafo na proposta.</p>
        </CardBody>
      </Card>
    </div>
  );
}
