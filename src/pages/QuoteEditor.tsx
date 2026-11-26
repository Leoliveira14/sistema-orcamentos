import { useEffect, useMemo, useRef, useState } from 'react';
import type { ClientSnapshot, Market, QuoteStatus } from '@/types';
import { MARKET_CURRENCY } from '@/lib/fx';
import { promotionAppliesTo } from '@/lib/economics';
import { appStore, previewNextNumber, saveQuote, snapshotOf, upsertClientFromSnapshot, useAppData, type QuoteDraft } from '@/store/appStore';
import { navigate, useLocation, useNavigationBlocker } from '@/router/router';
import { toast } from '@/store/toast';
import { newQuoteDraft } from '@/lib/quoteFactory';
import { calculateTotals } from '@/lib/calculations';
import { cn, formatCurrency } from '@/lib/utils';
import { email, hasErrors, nif, phone, required, url, validate, type Errors } from '@/lib/validation';
import { STATUS_META } from '@/lib/status';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, EmptyState, PageHeader } from '@/components/ui/card';
import { Dropdown } from '@/components/ui/dropdown';
import { StatusBadge } from '@/components/ui/misc';
import { ScaledDocument } from '@/components/quote/ScaledDocument';
import { duplicateAndOpen, shareMenuItems } from '@/components/quote/QuoteActions';
import { downloadQuotePdf, printQuote } from '@/features/pdf/actions';
import { StepClient } from './editor/StepClient';
import { StepServices } from './editor/StepServices';
import { StepCommercial } from './editor/StepCommercial';
import { StepConditions, type ConditionsErrors } from './editor/StepConditions';
import {
  IconArrowLeft,
  IconArrowRight,
  IconCheck,
  IconChevronDown,
  IconCopy,
  IconEye,
  IconFileDown,
  IconPencil,
  IconPrinter,
  IconSave,
  IconSend,
  IconShare,
  IconFile,
} from '@/components/icons';

const STEPS = [
  { key: 'client', label: 'Cliente', hint: 'Dados do cliente' },
  { key: 'services', label: 'Serviços', hint: 'Seleção do catálogo' },
  { key: 'commercial', label: 'Comercial', hint: 'Preços e descontos' },
  { key: 'conditions', label: 'Condições', hint: 'Prazos e termos' },
  { key: 'preview', label: 'Pré-visualização', hint: 'Rever e finalizar' },
] as const;

const clientSchema = {
  company: [required<ClientSnapshot>('Indique o nome da empresa')],
  contact: [required<ClientSnapshot>('Indique o nome do responsável')],
  email: [required<ClientSnapshot>('Indique o e-mail'), email<ClientSnapshot>()],
  phone: [required<ClientSnapshot>('Indique o telefone'), phone<ClientSnapshot>()],
  nif: [nif<ClientSnapshot>()],
  website: [url<ClientSnapshot>()],
};

export default function QuoteEditor({ id }: { id?: string }) {
  const { query } = useLocation();
  const settings = useAppData((d) => d.settings);
  const categories = useAppData((d) => d.categories);
  const existing = useAppData((d) => (id ? d.quotes.find((q) => q.id === id) : undefined));

  const initial = useMemo<QuoteDraft | null>(() => {
    if (id) return existing ? structuredClone(existing) : null;
    const d = appStore.get();
    const client = query.get('cliente') ? d.clients.find((c) => c.id === query.get('cliente')) : null;
    const promo = query.get('promo') ? d.promotions.find((p) => p.id === query.get('promo')) : undefined;
    const market: Market = (query.get('mercado') as Market) || (promo && promo.market !== 'ALL' ? promo.market : 'PT');
    const draft = newQuoteDraft(d.settings, client, market, d.costs);
    if (promo) {
      draft.promotionId = promo.id;
      draft.promoMonthlyPct = promo.monthlyDiscountPct;
      draft.promoMonthlyMonths = promo.monthlyDiscountMonths;
      draft.title = promo.name;
    }
    return draft;
  }, [id]);

  const [draft, setDraft] = useState<QuoteDraft | null>(initial);
  const [dirty, setDirty] = useState(false);
  const [step, setStep] = useState(() => {
    const s = Number(query.get('passo'));
    return Number.isFinite(s) && s >= 0 && s < STEPS.length ? s : initial?.clientId ? 1 : 0;
  });
  const [clientErrors, setClientErrors] = useState<Errors<ClientSnapshot>>({});
  const [itemsError, setItemsError] = useState<string>();
  const [condErrors, setCondErrors] = useState<ConditionsErrors>({});
  const [saveToClients, setSaveToClients] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const topRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraft(initial);
    setDirty(false);
  }, [initial]);

  useNavigationBlocker(dirty);

  if (!draft) {
    return (
      <Card>
        <EmptyState icon={<IconFile />} title="Orçamento não encontrado" description="Pode ter sido eliminado." action={<Button onClick={() => navigate('/orcamentos')}>Voltar aos orçamentos</Button>} />
      </Card>
    );
  }

  const totals = calculateTotals(draft);
  const promotion = draft.promotionId ? appStore.get().promotions.find((p) => p.id === draft.promotionId) : undefined;

  const changeMarket = (market: Market) => {
    if (market === draft.market) return;
    const ms = appStore.get().costs.markets[market];
    const currency = market === 'PT' ? appStore.get().settings.currency : MARKET_CURRENCY.BR;
    const keepPromo = promotion && (promotion.market === 'ALL' || promotion.market === market);
    patch({
      market,
      currency,
      vatEnabled: ms.vatRate > 0,
      vatRate: ms.vatRate,
      ...(keepPromo ? {} : { promotionId: null, promoMonthlyPct: 0, promoMonthlyMonths: 0 }),
      campaignId: null,
    });
    if (draft.items.length) toast.warning('Mercado alterado', 'Os preços das linhas já adicionadas não foram convertidos. Remova e adicione de novo os planos do novo mercado.');
  };

  /** Aplica (ou remove) uma promoção: desconto no setup das linhas de plano + desconto nas primeiras mensalidades. */
  const applyPromotion = (promoId: string | null) => {
    const all = appStore.get();
    const promo = promoId ? all.promotions.find((p) => p.id === promoId) : undefined;
    const items = draft.items.map((it) => {
      if (!it.planId || it.kind !== 'one_time') return it;
      const plan = all.plans.find((p) => p.id === it.planId);
      const applies = promo && plan && promotionAppliesTo(promo, plan);
      return { ...it, discountType: 'percent' as const, discountValue: applies ? promo!.setupDiscountPct : 0 };
    });
    const appliesToAny = promo && draft.items.some((it) => {
      const plan = all.plans.find((p) => p.id === it.planId);
      return plan && promotionAppliesTo(promo, plan);
    });
    patch({
      items,
      promotionId: promo?.id ?? null,
      promoMonthlyPct: promo && (appliesToAny || !draft.items.some((i) => i.planId)) ? promo.monthlyDiscountPct : 0,
      promoMonthlyMonths: promo ? promo.monthlyDiscountMonths : 0,
      specialConditions: promo
        ? [draft.specialConditions.replace(/^Promoção .*$/m, '').trim(), `Promoção ${promo.name}${promo.couponCode ? ` (código ${promo.couponCode})` : ''}: válida até ${new Date(promo.endDate + 'T12:00:00').toLocaleDateString('pt-PT')}${promo.slots ? `, limitada a ${promo.slots} vagas` : ''}.${promo.bonus ? ` Bónus: ${promo.bonus}.` : ''}`]
            .filter(Boolean)
            .join('\n')
        : draft.specialConditions.replace(/^Promoção .*$/m, '').trim(),
    });
    toast.success(promo ? 'Promoção aplicada' : 'Promoção removida', promo?.name);
  };
  const money = (v: number) => formatCurrency(v, draft.currency);
  const number = draft.number ?? previewNextNumber();

  const patch = (p: Partial<QuoteDraft>) => {
    setDraft((d) => (d ? { ...d, ...p } : d));
    setDirty(true);
  };
  const patchClient = (p: Partial<ClientSnapshot>) => {
    setDraft((d) => (d ? { ...d, client: { ...d.client, ...p } } : d));
    setDirty(true);
    if (Object.keys(clientErrors).length) setClientErrors((e) => ({ ...e, ...Object.fromEntries(Object.keys(p).map((k) => [k, undefined])) }));
  };
  const selectClient = (cid: string | null) => {
    const c = cid ? appStore.get().clients.find((x) => x.id === cid) : null;
    setDraft((d) => (d ? { ...d, clientId: c?.id ?? null, client: c ? snapshotOf(c) : d.client } : d));
    setDirty(true);
    setClientErrors({});
    if (c) toast.info('Dados do cliente preenchidos', c.company);
  };

  const validateStep = (s: number): boolean => {
    if (s === 0) {
      const e = validate(draft.client, clientSchema);
      setClientErrors(e);
      if (hasErrors(e)) {
        toast.error('Verifique os dados do cliente', 'Existem campos obrigatórios ou inválidos.');
        return false;
      }
    }
    if (s === 1) {
      if (draft.items.length === 0) {
        setItemsError('Adicione pelo menos um serviço ao orçamento.');
        toast.error('Sem serviços selecionados');
        return false;
      }
      if (draft.items.some((i) => !i.name.trim())) {
        setItemsError('Todos os serviços precisam de um nome.');
        return false;
      }
      setItemsError(undefined);
    }
    if (s === 3) {
      const e: ConditionsErrors = {};
      if (!draft.issueDate) e.issueDate = 'Indique a data de emissão';
      if (!draft.validUntil) e.validUntil = 'Indique a validade';
      else if (draft.validUntil < draft.issueDate) e.validUntil = 'A validade deve ser posterior à emissão';
      if (draft.installments < 1) e.installments = 'Mínimo 1 prestação';
      setCondErrors(e);
      if (hasErrors(e)) {
        toast.error('Verifique as condições do orçamento');
        return false;
      }
    }
    return true;
  };

  const goTo = (target: number) => {
    if (target > step) {
      for (let s = step; s < target; s++) {
        if (!validateStep(s)) {
          setStep(s);
          return;
        }
      }
    }
    setStep(target);
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  /** Valida tudo, associa/cria o cliente e guarda. Devolve o orçamento guardado. */
  const persist = (status?: QuoteStatus) => {
    for (let s = 0; s < 4; s++) {
      if (!validateStep(s)) {
        setStep(s);
        return null;
      }
    }
    let clientId = draft.clientId;
    if (clientId || saveToClients) clientId = upsertClientFromSnapshot(draft.client, clientId);
    const saved = saveQuote({ ...draft, clientId, status: status ?? draft.status });
    setDraft(structuredClone(saved));
    setDirty(false);
    if (!id || id !== saved.id) void navigate(`/orcamentos/${saved.id}/editar?passo=${step}`, { replace: true, force: true });
    return saved;
  };

  const onSave = (status?: QuoteStatus) => {
    const s = persist(status);
    if (s) toast.success(id ? 'Alterações guardadas' : 'Orçamento criado', `${s.number} · ${STATUS_META[s.status].label}`);
    return s;
  };

  const withSaved = async (label: string, fn: (q: NonNullable<ReturnType<typeof persist>>) => Promise<unknown> | unknown) => {
    const q = dirty || !draft.id ? persist() : appStore.get().quotes.find((x) => x.id === draft.id) ?? persist();
    if (!q) return;
    setBusy(label);
    try {
      await fn(q);
    } catch {
      /* toast já apresentado */
    } finally {
      setBusy(null);
    }
  };

  const isLast = step === STEPS.length - 1;
  const docQuote = { ...draft, number };

  return (
    <div ref={topRef} className="scroll-mt-24">
      <PageHeader
        eyebrow={
          <span className="inline-flex items-center gap-2">
            {id ? 'Editar orçamento' : 'Novo orçamento'} · <span className="tabular-nums">{number}</span>
            {!draft.number && <span className="normal-case tracking-normal text-slate-400">(provisório)</span>}
          </span>
        }
        title={draft.client.company || draft.title || 'Nova proposta comercial'}
        description={dirty ? 'Alterações por guardar' : draft.id ? 'Tudo guardado' : 'Preencha os passos para criar a proposta'}
        actions={
          <>
            {draft.id && <StatusBadge status={draft.status} />}
            <Button variant="secondary" onClick={() => onSave()} disabled={!dirty && !!draft.id}>
              <IconSave /> Guardar
            </Button>
          </>
        }
      />

      {/* Stepper */}
      <nav aria-label="Etapas do orçamento" className="mb-5">
        <ol className="flex gap-1 overflow-x-auto rounded-xl border border-slate-200/80 bg-white p-1.5 shadow-card">
          {STEPS.map((s, i) => {
            const done = i < step;
            const active = i === step;
            return (
              <li key={s.key} className={cn('min-w-0 flex-1', active && 'min-w-fit flex-[1.4]')}>
                <button
                  type="button"
                  onClick={() => goTo(i)}
                  aria-current={active ? 'step' : undefined}
                  className={cn('flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors', active ? 'bg-slate-900 text-white' : 'hover:bg-slate-50')}
                >
                  <span
                    className={cn(
                      'grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-semibold',
                      active ? 'bg-white text-slate-900' : done ? 'bg-brand text-white' : 'bg-slate-100 text-slate-500',
                    )}
                  >
                    {done ? <IconCheck className="size-3.5" /> : i + 1}
                  </span>
                  <span className={cn('min-w-0', active ? 'block' : 'hidden md:block')}>
                    <span className={cn('block truncate text-[13px] font-medium', active ? 'text-white' : 'text-slate-800')}>{s.label}</span>
                    <span className={cn('hidden truncate text-[11px] lg:block', active ? 'text-white/60' : 'text-slate-400')}>{s.hint}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <div className={cn('grid gap-4', step < 4 && 'xl:grid-cols-[1fr_320px]')}>
        <div className="min-w-0">
          {step === 0 && (
            <StepClient
              client={draft.client}
              clientId={draft.clientId}
              onChange={patchClient}
              onSelectClient={selectClient}
              errors={clientErrors}
              saveToClients={saveToClients}
              onSaveToClients={setSaveToClients}
            />
          )}
          {step === 1 && (
            <StepServices
              market={draft.market}
              onMarket={changeMarket}
              quote={{ vatEnabled: draft.vatEnabled, vatRate: draft.vatRate, currency: draft.currency }}
              promotion={promotion}
              items={draft.items}
              error={itemsError}
              onItems={(items) => {
                patch({ items });
                if (items.length) setItemsError(undefined);
              }}
            />
          )}
          {step === 2 &&
            (draft.items.length ? (
              <StepCommercial draft={draft} onChange={patch} />
            ) : (
              <Card>
                <EmptyState title="Sem serviços" description="Volte ao passo anterior para adicionar serviços." action={<Button onClick={() => setStep(1)}>Escolher serviços</Button>} />
              </Card>
            ))}
          {step === 3 && <StepConditions draft={draft} onChange={patch} errors={condErrors} onPromotion={applyPromotion} />}
          {step === 4 && (
            <div className="grid gap-4 xl:grid-cols-[1fr_300px]">
              <div className="min-w-0 rounded-2xl bg-slate-100/70 p-3 sm:p-6">
                <ScaledDocument quote={docQuote} settings={settings} categories={categories} />
              </div>
              <div className="space-y-4 xl:sticky xl:top-24 xl:self-start">
                <Card>
                  <CardHeader title="Finalizar" description="O documento à esquerda é exatamente o que o cliente recebe." />
                  <CardBody className="space-y-2">
                    <Button className="w-full" onClick={() => onSave('sent')}>
                      <IconSend /> Guardar e marcar como enviado
                    </Button>
                    <Button className="w-full" variant="secondary" onClick={() => onSave(draft.status === 'draft' ? 'draft' : undefined)}>
                      <IconSave /> {draft.status === 'draft' ? 'Guardar como rascunho' : 'Guardar alterações'}
                    </Button>
                    <div className="grid grid-cols-2 gap-2 pt-2">
                      <Button variant="secondary" loading={busy === 'pdf'} onClick={() => withSaved('pdf', (q) => downloadQuotePdf(q, settings, categories))}>
                        {busy !== 'pdf' && <IconFileDown />} PDF
                      </Button>
                      <Button variant="secondary" onClick={() => withSaved('print', (q) => printQuote(q, settings, categories))}>
                        <IconPrinter /> Imprimir
                      </Button>
                      <Dropdown
                        width={220}
                        items={
                          draft.id
                            ? shareMenuItems(appStore.get().quotes.find((q) => q.id === draft.id) ?? (draft as never))
                            : [{ label: 'Guarde o orçamento para partilhar', disabled: true }]
                        }
                        trigger={(p) => (
                          <Button {...p} variant="secondary">
                            <IconShare /> Partilhar
                          </Button>
                        )}
                      />
                      <Button
                        variant="secondary"
                        onClick={() =>
                          withSaved('dup', (q) => {
                            duplicateAndOpen(q.id);
                          })
                        }
                      >
                        <IconCopy /> Duplicar
                      </Button>
                    </div>
                    <Button variant="ghost" className="w-full" onClick={() => setStep(0)}>
                      <IconPencil /> Editar dados
                    </Button>
                    {draft.id && (
                      <Button variant="ghost" className="w-full" onClick={() => navigate(`/orcamentos/${draft.id}`)}>
                        <IconEye /> Abrir página do orçamento
                      </Button>
                    )}
                  </CardBody>
                </Card>
                <TotalsCard draft={draft} money={money} />
              </div>
            </div>
          )}
        </div>

        {step < 4 && (
          <aside className="hidden xl:block">
            <div className="sticky top-24 space-y-4">
              <TotalsCard draft={draft} money={money} />
            </div>
          </aside>
        )}
      </div>

      {/* Navegação entre passos */}
      <div className="sticky bottom-[calc(64px+env(safe-area-inset-bottom))] z-10 mt-5 lg:bottom-4">
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white/95 p-2.5 shadow-popover backdrop-blur">
          <Button variant="ghost" onClick={() => goTo(Math.max(0, step - 1))} disabled={step === 0}>
            <IconArrowLeft /> <span className="hidden sm:inline">Anterior</span>
          </Button>
          <div className="min-w-0 flex-1 text-center xl:hidden">
            <p className="text-[11px] text-slate-500">Investimento total</p>
            <p className="truncate text-sm font-semibold text-slate-900 tabular-nums" data-testid="mobile-total">
              {money(totals.grandTotal)}
            </p>
          </div>
          <p className="hidden flex-1 text-center text-xs text-slate-500 xl:block">
            Passo {step + 1} de {STEPS.length} · {STEPS[step].label}
          </p>
          {isLast ? (
            <Dropdown
              width={240}
              items={[
                { label: 'Guardar e marcar como enviado', icon: <IconSend />, onSelect: () => onSave('sent') },
                { label: 'Guardar como rascunho', icon: <IconSave />, onSelect: () => onSave('draft') },
              ]}
              trigger={(p) => (
                <Button {...p}>
                  <IconSave /> Guardar <IconChevronDown />
                </Button>
              )}
            />
          ) : (
            <Button onClick={() => goTo(step + 1)}>
              <span className="hidden sm:inline">Seguinte:</span> {STEPS[step + 1].label} <IconArrowRight />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function TotalsCard({ draft, money }: { draft: QuoteDraft; money: (v: number) => string }) {
  const t = calculateTotals(draft);
  const rows: [string, number, string?][] = [
    ['Serviços pontuais', t.oneTimeGross - t.oneTimeLineDiscounts],
    ['Serviços adicionais', t.additionalNet],
    ['Taxas pontuais', t.oneTimeFees],
    ['Desconto global', -t.globalDiscountOneTime, 'text-emerald-600'],
  ];
  return (
    <Card className="overflow-hidden" data-testid="totals-card">
      <CardHeader title="Resumo financeiro" description={`${draft.items.length} serviço${draft.items.length === 1 ? '' : 's'} · ${draft.vatEnabled ? `IVA ${draft.vatRate}%` : 'sem IVA'}`} />
      <CardBody className="space-y-2 text-[13px]">
        {rows
          .filter(([, v]) => v !== 0)
          .map(([l, v, cls]) => (
            <div key={l} className="flex justify-between gap-3">
              <span className="text-slate-500">{l}</span>
              <span className={cn('tabular-nums text-slate-800', cls)}>{v < 0 ? `− ${money(-v)}` : money(v)}</span>
            </div>
          ))}
        <div className="flex justify-between gap-3">
          <span className="text-slate-500">Subtotal s/ IVA</span>
          <span className="tabular-nums text-slate-800">{money(t.initialNet)}</span>
        </div>
        {draft.vatEnabled && (
          <div className="flex justify-between gap-3">
            <span className="text-slate-500">IVA ({draft.vatRate}%)</span>
            <span className="tabular-nums text-slate-800">{money(t.initialVat)}</span>
          </div>
        )}
        <div className="flex items-baseline justify-between gap-3 border-t border-slate-100 pt-2">
          <span className="font-medium text-slate-900">Investimento inicial</span>
          <span className="font-semibold tabular-nums text-slate-900" data-testid="total-initial">
            {money(t.initialTotal)}
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-medium text-slate-900">Mensalidade</span>
          <span className="font-semibold tabular-nums text-slate-900" data-testid="total-monthly">
            {money(t.monthlyTotal)}
            <span className="text-xs font-normal text-slate-500">/mês</span>
          </span>
        </div>
        {t.promoSaving > 0 && (
          <div className="flex justify-between gap-3 text-emerald-700" data-testid="promo-saving">
            <span>
              Promoção: −{draft.promoMonthlyPct}% × {t.promoMonths} {t.promoMonths === 1 ? 'mês' : 'meses'}
            </span>
            <span className="tabular-nums">− {money(t.promoSaving)}</span>
          </div>
        )}
        {t.totalDiscounts > 0 && (
          <div className="flex justify-between gap-3 text-emerald-700">
            <span>Poupança em descontos</span>
            <span className="tabular-nums">{money(t.totalDiscounts)}</span>
          </div>
        )}
      </CardBody>
      <div className="bg-slate-900 px-5 py-4 text-white">
        <p className="text-[11px] uppercase tracking-wide text-white/60">Investimento total</p>
        <p className="text-2xl font-semibold tabular-nums" data-testid="total-grand">
          {money(t.grandTotal)}
        </p>
        <p className="text-[11px] text-white/50">{t.monthlyTotal > 0 ? `Inicial + ${draft.monthlyDuration} × mensalidade` : 'Pagamento único'}</p>
        {draft.installments > 1 && (
          <p className="mt-2 text-xs text-white/70">
            {draft.installments} prestações de {money(t.installmentValue)}
          </p>
        )}
      </div>
    </Card>
  );
}
