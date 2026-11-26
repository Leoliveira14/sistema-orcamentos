import { useEffect, useMemo, useState } from 'react';
import type { Market, Promotion, PromotionKind, PromotionStatus, ProductPlan } from '@/types';
import { deletePromotion, savePromotion, useAppData, type PromotionInput } from '@/store/appStore';
import { navigate } from '@/router/router';
import { confirmDialog } from '@/store/confirm';
import { toast } from '@/store/toast';
import { cn, daysBetween, formatCurrency, formatDate, formatPercent, todayISO } from '@/lib/utils';
import { blackFridayDate, cyberMondayDate, effectivePromoStatus, nextBlackFriday, promoEconomics, promotionAppliesTo } from '@/lib/economics';
import { MARKET_FLAG, MARKET_LABEL } from '@/lib/fx';
import { Badge, Card, EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox, Field, Input, NumberInput, Select, Textarea } from '@/components/ui/form';
import { Dialog } from '@/components/ui/dialog';
import { Dropdown } from '@/components/ui/dropdown';
import { FilterChip } from '@/components/ui/misc';
import { IconCalendar, IconCopy, IconFilePlus, IconMore, IconPencil, IconPlus, IconSparkles, IconTag, IconTrash, IconWarning, IconZap } from '@/components/icons';

const KIND_LABEL: Record<PromotionKind, string> = { black_friday: 'Black Friday', cyber_monday: 'Cyber Monday', launch: 'Lançamento', seasonal: 'Sazonal', other: 'Outra' };
const STATUS_META: Record<PromotionStatus, { label: string; tone: string; dot: string }> = {
  draft: { label: 'Rascunho', tone: 'bg-slate-100 text-slate-700 ring-slate-200', dot: 'bg-slate-400' },
  scheduled: { label: 'Agendada', tone: 'bg-blue-50 text-blue-700 ring-blue-200', dot: 'bg-blue-500' },
  active: { label: 'Ativa', tone: 'bg-emerald-50 text-emerald-700 ring-emerald-200', dot: 'bg-emerald-500' },
  ended: { label: 'Terminada', tone: 'bg-slate-100 text-slate-500 ring-slate-200', dot: 'bg-slate-300' },
};

function Countdown({ target }: { target: string }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const [y, m, d] = target.split('-').map(Number);
  const diff = Math.max(0, new Date(y, m - 1, d).getTime() - now);
  const parts = [
    [Math.floor(diff / 86_400_000), 'dias'],
    [Math.floor(diff / 3_600_000) % 24, 'horas'],
    [Math.floor(diff / 60_000) % 60, 'min'],
    [Math.floor(diff / 1000) % 60, 'seg'],
  ] as const;
  return (
    <div className="flex gap-2" aria-label="Contagem decrescente">
      {parts.map(([v, l]) => (
        <div key={l} className="min-w-14 rounded-xl bg-white/10 px-2.5 py-2 text-center ring-1 ring-white/15">
          <p className="text-2xl font-semibold tabular-nums">{String(v).padStart(2, '0')}</p>
          <p className="text-[10px] uppercase tracking-wide text-white/60">{l}</p>
        </div>
      ))}
    </div>
  );
}

export default function Promotions() {
  const { promotions, plans, products, costs, quotes } = useAppData();
  const [filter, setFilter] = useState<'all' | PromotionStatus>('all');
  const [dialog, setDialog] = useState<{ open: boolean; promo: Promotion | null; preset?: Partial<PromotionInput> }>({ open: false, promo: null });
  const today = todayISO();
  const bf = nextBlackFriday(today);
  const cm = cyberMondayDate(Number(bf.slice(0, 4)));
  const [y0, m0, d0] = bf.split('-').map(Number);
  const msToBf = new Date(y0, m0 - 1, d0).getTime() - Date.now();
  const daysToBf = msToBf > 0 ? Math.floor(msToBf / 86_400_000) : daysBetween(today, bf);

  const list = useMemo(() => promotions.filter((p) => filter === 'all' || effectivePromoStatus(p) === filter), [promotions, filter]);
  const soldFor = (id: string) => quotes.filter((q) => q.promotionId === id && q.status === 'approved').length;

  const remove = async (p: Promotion) => {
    if (!(await confirmDialog({ title: `Eliminar “${p.name}”?`, description: 'Os orçamentos já criados mantêm os descontos aplicados.', confirmLabel: 'Eliminar', variant: 'destructive' }))) return;
    deletePromotion(p.id);
    toast.success('Promoção eliminada');
  };

  const bfPreset: Partial<PromotionInput> = {
    name: `Black Friday ${bf.slice(0, 4)}`,
    kind: 'black_friday',
    startDate: today < bf ? today : bf,
    endDate: cm,
    headline: 'Black Friday: condições especiais por tempo limitado',
  };

  return (
    <>
      <PageHeader
        title="Promoções e lançamentos"
        description="Crie ofertas como a Black Friday e veja, antes de lançar, quanto cada desconto custa na margem."
        actions={
          <Button onClick={() => setDialog({ open: true, promo: null })}>
            <IconPlus /> Nova promoção
          </Button>
        }
      />

      <div className="mb-5 overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-brand p-5 text-white shadow-lg sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/60">Black Friday {bf.slice(0, 4)}</p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight">{msToBf > 0 ? (daysToBf >= 1 ? `Começa daqui a ${daysToBf} dia${daysToBf === 1 ? '' : 's'}` : 'Começa amanhã') : daysToBf === 0 ? 'É hoje!' : 'A decorrer até Cyber Monday'}</h2>
            <p className="mt-1 text-sm text-white/70">
              Sexta-feira, {formatDate(bf, 'long')} · Cyber Monday {formatDate(cm, 'long')}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => setDialog({ open: true, promo: null, preset: bfPreset })}>
                <IconZap /> Criar promoção Black Friday
              </Button>
              <Button variant="ghost" className="text-white hover:bg-white/10 hover:text-white" onClick={() => navigate('/marketing?nova=1')}>
                Planear campanha de tráfego
              </Button>
            </div>
          </div>
          <Countdown target={bf} />
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {(['all', 'draft', 'scheduled', 'active', 'ended'] as const).map((s) => (
          <FilterChip key={s} active={filter === s} onClick={() => setFilter(s)} count={s === 'all' ? promotions.length : promotions.filter((p) => effectivePromoStatus(p) === s).length}>
            {s === 'all' ? 'Todas' : STATUS_META[s].label}
          </FilterChip>
        ))}
      </div>

      {list.length === 0 ? (
        <Card>
          <EmptyState icon={<IconTag />} title="Sem promoções" description="Crie uma promoção para ver o impacto na margem por plano." action={<Button onClick={() => setDialog({ open: true, promo: null, preset: bfPreset })}>Criar promoção</Button>} />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {list.map((p) => {
            const st = effectivePromoStatus(p);
            const targets = plans.filter((pl) => promotionAppliesTo(p, pl) && pl.active);
            const sold = soldFor(p.id);
            return (
              <Card key={p.id} className="flex min-w-0 flex-col" data-testid="promo-card">
                <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge className={STATUS_META[st].tone} dot={STATUS_META[st].dot}>
                        {STATUS_META[st].label}
                      </Badge>
                      <Badge>{KIND_LABEL[p.kind]}</Badge>
                      <span className="text-xs text-slate-500">{p.market === 'ALL' ? 'PT + BR' : `${MARKET_FLAG[p.market]} ${MARKET_LABEL[p.market]}`}</span>
                      {p.isDemo && <Badge className="bg-amber-50 text-amber-800 ring-amber-200">Sugestão</Badge>}
                    </div>
                    <h3 className="mt-2 text-[15px] font-semibold text-slate-900">{p.name}</h3>
                    <p className="text-[13px] text-slate-500">{p.headline}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <IconCalendar className="size-3.5" /> {formatDate(p.startDate)} – {formatDate(p.endDate)}
                      </span>
                      {p.couponCode && <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">{p.couponCode}</span>}
                      {p.slots ? (
                        <span>
                          {sold}/{p.slots} vagas vendidas
                        </span>
                      ) : (
                        <span>{sold} vendas</span>
                      )}
                    </p>
                  </div>
                  <Dropdown
                    width={230}
                    items={[
                      { label: 'Editar', icon: <IconPencil />, onSelect: () => setDialog({ open: true, promo: p }) },
                      { label: 'Copiar texto de divulgação', icon: <IconCopy />, onSelect: () => copyAnnouncement(p, targets, products.map((x) => ({ id: x.id, name: x.name, websites: x.websites }))) },
                      { label: 'Criar orçamento com esta promoção', icon: <IconFilePlus />, onSelect: () => navigate(`/orcamentos/novo?promo=${p.id}`) },
                      { label: p.status === 'draft' ? 'Publicar (ativar nas datas)' : 'Voltar a rascunho', icon: <IconSparkles />, onSelect: () => {
                        savePromotion({ ...p, status: p.status === 'draft' ? 'active' : 'draft', isDemo: false });
                        toast.success(p.status === 'draft' ? 'Promoção publicada' : 'Promoção em rascunho', p.name);
                      } },
                      { separator: true, label: '' },
                      { label: 'Eliminar', icon: <IconTrash />, destructive: true, onSelect: () => remove(p) },
                    ]}
                    trigger={(t) => (
                      <Button {...t} variant="ghost" size="icon-sm" aria-label={`Ações de ${p.name}`}>
                        <IconMore />
                      </Button>
                    )}
                  />
                </div>
                <div className="flex flex-wrap gap-2 px-5 pt-4">
                  {p.setupDiscountPct > 0 && <Badge className="bg-brand/10 text-brand ring-brand/20">{p.setupDiscountPct === 100 ? 'Setup grátis' : `−${p.setupDiscountPct}% no setup`}</Badge>}
                  {p.monthlyDiscountPct > 0 && (
                    <Badge className="bg-teal-50 text-teal-700 ring-teal-200">
                      {p.monthlyDiscountPct === 100 ? `${p.monthlyDiscountMonths} mês(es) grátis` : `−${p.monthlyDiscountPct}% durante ${p.monthlyDiscountMonths} mês(es)`}
                    </Badge>
                  )}
                  {p.bonus && <Badge className="bg-orange-50 text-orange-700 ring-orange-200">{p.bonus}</Badge>}
                </div>
                <div className="flex-1 overflow-x-auto px-5 py-4">
                  {targets.length === 0 ? (
                    <p className="text-sm text-slate-500">Nenhum plano ativo abrangido.</p>
                  ) : (
                    <table className="w-full min-w-[460px] text-[12.5px]">
                      <thead>
                        <tr className="text-left text-[10.5px] font-medium uppercase tracking-wide text-slate-400">
                          <th className="pb-2">Plano</th>
                          <th className="pb-2 text-right">Preço promo</th>
                          <th className="pb-2 text-right">Lucro 1.º ano</th>
                          <th className="pb-2 text-right">Impacto</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {targets.map((pl) => {
                          const e = promoEconomics(pl, costs, p);
                          const m = (v: number) => formatCurrency(v, pl.currency);
                          const prod = products.find((x) => x.id === pl.productId);
                          return (
                            <tr key={pl.id}>
                              <td className="py-2">
                                {MARKET_FLAG[pl.market]} {prod?.name} {pl.name}
                                {e.warnings.length > 0 && (
                                  <span className="ml-1 inline-flex align-middle text-rose-600" title={e.warnings.join(' ')}>
                                    <IconWarning className="size-3.5" />
                                  </span>
                                )}
                              </td>
                              <td className="py-2 text-right tabular-nums">
                                <span className="block">
                                  setup <strong>{m(e.promoSetupPrice)}</strong>
                                  {e.promoSetupPrice !== pl.setupPrice && <span className="ml-1 text-slate-400 line-through">{m(pl.setupPrice)}</span>}
                                </span>
                                <span className="block text-slate-500">
                                  {m(e.promoMonthlyPrice)}/mês{p.monthlyDiscountPct > 0 ? ` × ${p.monthlyDiscountMonths}` : ''}
                                </span>
                              </td>
                              <td className={cn('py-2 text-right font-semibold tabular-nums', e.firstYear < 0 ? 'text-rose-700' : 'text-slate-900')}>{m(e.firstYear)}</td>
                              <td className="py-2 text-right tabular-nums">
                                <span className="block text-rose-600">{m(e.firstYearDelta)}</span>
                                <span className="block text-[11px] text-slate-400">{e.paybackMonth === 0 ? 'lucro desde o início' : e.paybackMonth ? `lucro a partir do mês ${e.paybackMonth}` : 'sem payback'}</span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <PromotionDialog open={dialog.open} promo={dialog.promo} preset={dialog.preset} onClose={() => setDialog({ open: false, promo: null })} />
    </>
  );
}

function announcementText(p: Promotion, targets: ProductPlan[], products: { id: string; name: string; websites: Partial<Record<Market, string>> }[]) {
  const market: Market = p.market === 'BR' ? 'BR' : 'PT';
  const br = market === 'BR';
  const lines: string[] = [];
  lines.push(`🔥 ${p.headline || p.name}`);
  lines.push('');
  for (const pl of targets.filter((t) => p.market === 'ALL' || t.market === market)) {
    const prod = products.find((x) => x.id === pl.productId);
    const setup = pl.setupPrice * (1 - p.setupDiscountPct / 100);
    const month = pl.monthlyPrice * (1 - p.monthlyDiscountPct / 100);
    const f = (v: number) => formatCurrency(v, pl.currency);
    let line = `✅ ${prod?.name ?? ''} ${pl.name}: `;
    line += p.setupDiscountPct === 100 ? (br ? 'implantação GRÁTIS' : 'configuração GRÁTIS') : p.setupDiscountPct > 0 ? `${br ? 'implantação' : 'configuração'} de ${f(pl.setupPrice)} por ${f(setup)}` : `${br ? 'implantação' : 'configuração'} ${f(pl.setupPrice)}`;
    if (p.monthlyDiscountPct > 0) line += ` + ${p.monthlyDiscountPct === 100 ? `${p.monthlyDiscountMonths} mês(es) grátis` : `${f(month)}/mês nos ${p.monthlyDiscountMonths} primeiros meses`} (depois ${f(pl.monthlyPrice)}/mês)`;
    else line += ` · ${f(pl.monthlyPrice)}/mês`;
    lines.push(line);
  }
  if (p.bonus) lines.push(`🎁 ${p.bonus}`);
  lines.push('');
  lines.push(`⏰ ${br ? 'Válido' : 'Válido'} até ${formatDate(p.endDate, 'long')}${p.slots ? ` · ${br ? 'apenas' : 'só'} ${p.slots} vagas` : ''}.`);
  if (p.couponCode) lines.push(`🏷️ ${br ? 'Use o cupom' : 'Usa o código'} ${p.couponCode}`);
  const site = products.find((x) => targets.some((t) => t.productId === x.id))?.websites[market];
  lines.push(br ? `👉 Fale com a gente${site ? `: ${site}` : ''}` : `👉 Fala connosco${site ? `: ${site}` : ''}`);
  return lines.join('\n');
}

async function copyAnnouncement(p: Promotion, targets: ProductPlan[], products: { id: string; name: string; websites: Partial<Record<Market, string>> }[]) {
  const text = announcementText(p, targets, products);
  try {
    await navigator.clipboard.writeText(text);
    toast.success('Texto copiado', 'Pronto para WhatsApp, Instagram ou e-mail.');
  } catch {
    toast.error('Não foi possível copiar', 'O navegador bloqueou a área de transferência.');
  }
}

function PromotionDialog({ open, onClose, promo, preset }: { open: boolean; onClose: () => void; promo: Promotion | null; preset?: Partial<PromotionInput> }) {
  const { plans, products, costs } = useAppData();
  const today = todayISO();
  const bf = blackFridayDate(Number(today.slice(0, 4)));
  const empty = (): PromotionInput => ({
    name: '',
    kind: 'other',
    status: 'draft',
    market: 'ALL',
    planIds: [],
    startDate: today,
    endDate: cyberMondayDate(Number(bf.slice(0, 4))),
    setupDiscountPct: 0,
    monthlyDiscountPct: 0,
    monthlyDiscountMonths: 0,
    bonus: '',
    couponCode: '',
    slots: null,
    headline: '',
    notes: '',
    isDemo: false,
  });
  const [form, setForm] = useState<PromotionInput & { id?: string }>(empty);
  const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!open) return;
    setErrors({});
    setForm(promo ? { ...promo } : { ...empty(), ...(preset ?? {}) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, promo]);

  const eligible = plans.filter((p) => p.active && (form.market === 'ALL' || p.market === form.market) && (p.monthlyPrice > 0 || p.setupPrice > 0));
  const selected = form.planIds.length ? eligible.filter((p) => form.planIds.includes(p.id)) : eligible;

  const submit = () => {
    const e: Record<string, string> = {};
    if (!form.name.trim()) e.name = 'Indique o nome da promoção';
    if (!form.startDate || !form.endDate) e.dates = 'Indique as datas';
    else if (form.endDate < form.startDate) e.dates = 'A data de fim deve ser posterior ao início';
    if (form.monthlyDiscountPct > 0 && form.monthlyDiscountMonths < 1) e.months = 'Indique durante quantos meses';
    if (form.setupDiscountPct === 0 && form.monthlyDiscountPct === 0 && !form.bonus.trim()) e.offer = 'Defina pelo menos um desconto ou bónus';
    setErrors(e);
    if (Object.keys(e).length) return;
    const saved = savePromotion({ ...form, name: form.name.trim(), couponCode: form.couponCode.trim().toUpperCase(), planIds: form.planIds.filter((id) => eligible.some((p) => p.id === id)), isDemo: false });
    toast.success(promo ? 'Promoção atualizada' : 'Promoção criada', saved.name);
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="xl"
      title={promo ? 'Editar promoção' : 'Nova promoção'}
      description="O impacto na margem de cada plano é calculado com os custos reais configurados."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={submit}>{promo ? 'Guardar' : 'Criar promoção'}</Button>
        </>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="grid content-start gap-4 sm:grid-cols-2">
          <Field label="Nome" required error={errors.name} className="sm:col-span-2">
            {(id) => <Input id={id} value={form.name} invalid={!!errors.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ex.: Black Friday AllZap" />}
          </Field>
          <Field label="Tipo">
            {(id) => (
              <Select id={id} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as PromotionKind })}>
                {Object.entries(KIND_LABEL).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Mercado">
            {(id) => (
              <Select id={id} value={form.market} onChange={(e) => setForm({ ...form, market: e.target.value as Promotion['market'], planIds: [] })}>
                <option value="ALL">Portugal e Brasil</option>
                <option value="PT">Portugal</option>
                <option value="BR">Brasil</option>
              </Select>
            )}
          </Field>
          <Field label="Início" error={errors.dates}>
            {(id) => <Input id={id} type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />}
          </Field>
          <Field label="Fim">{(id) => <Input id={id} type="date" value={form.endDate} min={form.startDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />}</Field>
          <Field label="Desconto no setup (%)" error={errors.offer}>
            {(id) => <NumberInput id={id} value={form.setupDiscountPct} min={0} max={100} onValueChange={(n) => setForm({ ...form, setupDiscountPct: n })} />}
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Desconto mensal (%)">{(id) => <NumberInput id={id} value={form.monthlyDiscountPct} min={0} max={100} onValueChange={(n) => setForm({ ...form, monthlyDiscountPct: n })} />}</Field>
            <Field label="Durante (meses)" error={errors.months}>
              {(id) => <NumberInput id={id} value={form.monthlyDiscountMonths} min={0} max={24} onValueChange={(n) => setForm({ ...form, monthlyDiscountMonths: Math.round(n) })} />}
            </Field>
          </div>
          <Field label="Bónus (opcional)" hint="Ex.: formação extra, 1 landing page grátis.">
            {(id) => <Input id={id} value={form.bonus} onChange={(e) => setForm({ ...form, bonus: e.target.value })} />}
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Código / cupão" hint="Crie o mesmo cupão no Stripe.">
              {(id) => <Input id={id} value={form.couponCode} onChange={(e) => setForm({ ...form, couponCode: e.target.value.toUpperCase() })} className="font-mono" />}
            </Field>
            <Field label="Vagas">{(id) => <NumberInput id={id} value={form.slots ?? 0} min={0} onValueChange={(n) => setForm({ ...form, slots: n > 0 ? Math.round(n) : null })} />}</Field>
          </div>
          <Field label="Título da oferta" className="sm:col-span-2" hint="Usado no texto de divulgação.">
            {(id) => <Input id={id} value={form.headline} onChange={(e) => setForm({ ...form, headline: e.target.value })} />}
          </Field>
          <Field label="Planos abrangidos" className="sm:col-span-2" hint="Sem nenhum selecionado = todos os planos do mercado.">
            {() => (
              <div className="grid gap-1.5 sm:grid-cols-2">
                {eligible.map((p) => (
                  <Checkbox
                    key={p.id}
                    checked={form.planIds.includes(p.id)}
                    onChange={(v) => setForm({ ...form, planIds: v ? [...form.planIds, p.id] : form.planIds.filter((x) => x !== p.id) })}
                    label={`${MARKET_FLAG[p.market]} ${products.find((x) => x.id === p.productId)?.name ?? ''} ${p.name}`}
                  />
                ))}
              </div>
            )}
          </Field>
          <Field label="Notas internas" className="sm:col-span-2">
            {(id) => <Textarea id={id} rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />}
          </Field>
        </div>

        <aside className="space-y-3 lg:sticky lg:top-0 lg:self-start" data-testid="promo-impact">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Impacto por cliente (1.º ano)</p>
          {selected.length === 0 && <p className="text-sm text-slate-500">Sem planos elegíveis.</p>}
          {selected.map((pl) => {
            const e = promoEconomics(pl, costs, form);
            const m = (v: number) => formatCurrency(v, pl.currency);
            return (
              <div key={pl.id} className="rounded-xl border border-slate-200 p-3.5 text-[12.5px]">
                <p className="font-medium text-slate-900">
                  {MARKET_FLAG[pl.market]} {products.find((x) => x.id === pl.productId)?.name} {pl.name}
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <div>
                    <p className="text-slate-400">Cliente paga (1.º ano)</p>
                    <p className="font-semibold tabular-nums">{m(e.clientPaysFirstYear)}</p>
                    <p className="text-[11px] text-emerald-700">poupa {m(e.clientSaving)}</p>
                  </div>
                  <div>
                    <p className="text-slate-400">O seu lucro (1.º ano)</p>
                    <p className={cn('font-semibold tabular-nums', e.firstYear < 0 ? 'text-rose-700' : 'text-slate-900')}>{m(e.firstYear)}</p>
                    <p className="text-[11px] text-rose-600">{m(e.firstYearDelta)} vs. preço normal</p>
                  </div>
                  <div>
                    <p className="text-slate-400">Margem do setup</p>
                    <p className={cn('tabular-nums', e.setupContribution < 0 && 'text-rose-700')}>{m(e.setupContribution)}</p>
                  </div>
                  <div>
                    <p className="text-slate-400">Margem mês promo</p>
                    <p className={cn('tabular-nums', e.promoMonthContribution < 0 && 'text-rose-700')}>
                      {m(e.promoMonthContribution)} {form.monthlyDiscountPct > 0 && <span className="text-slate-400">({formatPercent(e.promoMonthMarginPct, 0)})</span>}
                    </p>
                  </div>
                </div>
                <p className="mt-2 text-[11px] text-slate-500">{e.paybackMonth === 0 ? 'Lucrativo desde a adesão.' : e.paybackMonth ? `Recupera o custo do setup no mês ${e.paybackMonth}.` : 'Não recupera o custo em 36 meses.'}</p>
                {e.warnings.map((w) => (
                  <p key={w} className="mt-1.5 flex items-start gap-1.5 rounded-md bg-rose-50 px-2 py-1.5 text-[11px] text-rose-700">
                    <IconWarning className="mt-px size-3.5 shrink-0" /> {w}
                  </p>
                ))}
              </div>
            );
          })}
        </aside>
      </div>
    </Dialog>
  );
}
