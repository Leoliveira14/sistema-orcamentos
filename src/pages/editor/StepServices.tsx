import { useMemo, useState } from 'react';
import type { CurrencyCode, ItemKind, Market, Promotion, QuoteItem } from '@/types';
import { useAppData } from '@/store/appStore';
import { Card, CardHeader, EmptyState, Badge } from '@/components/ui/card';
import { Field, Input, NumberInput, Select, Textarea, Segmented } from '@/components/ui/form';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { FilterChip } from '@/components/ui/misc';
import { IconLock, IconMinus, IconPackage, IconPlus, IconRepeat, IconSearch, IconSparkles, IconTrash, IconUnlock, IconCheck, IconChevronDown } from '@/components/icons';
import { cn, formatCurrency, matches } from '@/lib/utils';
import { lineNet } from '@/lib/calculations';
import { KIND_META } from '@/lib/status';
import { customItem, itemFromService, itemsFromPlan } from '@/lib/quoteFactory';
import { convert, MARKET_FLAG, MARKET_LABEL } from '@/lib/fx';
import { promotionAppliesTo } from '@/lib/economics';
import { toast } from '@/store/toast';

interface Props {
  items: QuoteItem[];
  onItems: (items: QuoteItem[]) => void;
  error?: string;
  market: Market;
  onMarket: (m: Market) => void;
  quote: { vatEnabled: boolean; vatRate: number; currency: CurrencyCode };
  promotion?: Promotion;
}

export function StepServices({ items, onItems, error, market, onMarket, quote, promotion }: Props) {
  const { services, categories, settings, products, plans } = useAppData();
  const cur = quote.currency;
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string>('products');
  const marketPlans = useMemo(
    () => plans.filter((p) => p.active && p.market === market && products.find((x) => x.id === p.productId)?.active !== false && matches(q, p.name, products.find((x) => x.id === p.productId)?.name)),
    [plans, products, market, q],
  );
  const addPlan = (planId: string) => {
    const p = plans.find((x) => x.id === planId);
    const prod = products.find((x) => x.id === p?.productId);
    if (!p || !prod) return;
    if (items.some((i) => i.planId === p.id)) {
      toast.info('Plano já adicionado', `${prod.name} ${p.name}`);
      return;
    }
    const promo = promotion && promotionAppliesTo(promotion, p) ? promotion : undefined;
    onItems([...items, ...itemsFromPlan(p, prod.name, quote, promo)]);
    toast.success('Plano adicionado', `${prod.name} ${p.name}${promo && promo.setupDiscountPct ? ` · −${promo.setupDiscountPct}% no setup (${promo.name})` : ''}`);
  };
  const [custom, setCustom] = useState(false);

  const visible = useMemo(
    () => services.filter((s) => s.active && (cat === 'all' || s.categoryId === cat) && matches(q, s.name, s.description, categories.find((c) => c.id === s.categoryId)?.name)),
    [services, categories, cat, q],
  );
  const countFor = (id: string) => items.filter((i) => i.serviceId === id).reduce((s, i) => s + i.quantity, 0);

  const add = (serviceId: string) => {
    const s = services.find((x) => x.id === serviceId);
    if (!s) return;
    const existing = items.find((i) => i.serviceId === s.id);
    if (existing) onItems(items.map((i) => (i.id === existing.id ? { ...i, quantity: i.quantity + 1 } : i)));
    else onItems([...items, itemFromService(s, settings.currency, cur)]);
  };
  const update = (id: string, patch: Partial<QuoteItem>) => onItems(items.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  const remove = (id: string) => onItems(items.filter((i) => i.id !== id));

  return (
    <div className="grid gap-4 2xl:grid-cols-[1.1fr_1fr]">
      <Card className="overflow-hidden">
        <CardHeader
          title="Catálogo"
          description={cat === 'products' ? `${marketPlans.length} planos para ${MARKET_LABEL[market]}` : `${visible.length} serviços da agência`}
          icon={<IconPackage />}
          action={
            <Button size="sm" variant="secondary" onClick={() => setCustom(true)}>
              <IconSparkles /> Personalizado
            </Button>
          }
        />
        <div className="space-y-3 border-b border-slate-100 px-5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500">Mercado:</span>
            <Segmented<Market>
              size="sm"
              value={market}
              onChange={onMarket}
              options={[
                { value: 'PT', label: `${MARKET_FLAG.PT} Portugal (€)` },
                { value: 'BR', label: `${MARKET_FLAG.BR} Brasil (R$)` },
              ]}
            />
            {promotion && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-200">Promoção: {promotion.name}</span>}
          </div>
          <Input leading={<IconSearch />} placeholder="Pesquisar planos e serviços…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Pesquisar serviços" />
          <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
            <FilterChip active={cat === 'products'} onClick={() => setCat('products')}>
              Produtos (AllZap…)
            </FilterChip>
            <FilterChip active={cat === 'all'} onClick={() => setCat('all')}>
              Serviços da agência
            </FilterChip>
            {categories.map((c) => (
              <FilterChip key={c.id} active={cat === c.id} onClick={() => setCat(c.id)}>
                <span className="size-2 rounded-full" style={{ background: c.color }} />
                {c.name}
              </FilterChip>
            ))}
          </div>
        </div>
        {cat === 'products' ? (
          <div className="grid max-h-[620px] gap-2 overflow-y-auto p-3 sm:grid-cols-2" data-testid="plan-catalog">
            {marketPlans.length === 0 && <p className="col-span-full py-10 text-center text-sm text-slate-500">Sem planos ativos para {MARKET_LABEL[market]}. Crie-os em “Produtos e margens”.</p>}
            {marketPlans.map((p) => {
              const prod = products.find((x) => x.id === p.productId)!;
              const added = items.some((i) => i.planId === p.id);
              const promo = promotion && promotionAppliesTo(promotion, p) ? promotion : undefined;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addPlan(p.id)}
                  className={cn('relative flex flex-col rounded-xl border p-3.5 text-left transition-all hover:-translate-y-px hover:shadow-md', added ? 'border-brand/40 bg-brand/[0.03] ring-1 ring-brand/20' : 'border-slate-200 bg-white hover:border-slate-300')}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="flex items-center gap-2 text-[13.5px] font-semibold text-slate-900">
                      <span className="size-2.5 rounded-full" style={{ background: prod.color }} />
                      {prod.name} {p.name}
                    </span>
                    <span className={cn('grid size-6 shrink-0 place-items-center rounded-md', added ? 'bg-brand text-white' : 'bg-slate-100 text-slate-500')}>{added ? <IconCheck className="size-3.5" /> : <IconPlus className="size-3.5" />}</span>
                  </div>
                  {p.highlight && <span className="mt-1 text-[11px] font-medium text-brand">Mais escolhido</span>}
                  <p className="mt-1 line-clamp-2 text-xs text-slate-500">{p.features.slice(0, 3).join(' · ')}</p>
                  <div className="mt-auto pt-3 text-[13px]">
                    <span className="font-semibold text-slate-900 tabular-nums">{formatCurrency(p.monthlyPrice, p.currency)}</span>
                    <span className="text-slate-500">/mês</span>
                    <span className="ml-2 text-xs text-slate-500">
                      setup {promo && promo.setupDiscountPct > 0 ? <><s>{formatCurrency(p.setupPrice, p.currency)}</s> <strong className="text-emerald-700">{formatCurrency(p.setupPrice * (1 - promo.setupDiscountPct / 100), p.currency)}</strong></> : formatCurrency(p.setupPrice, p.currency)}
                    </span>
                  </div>
                  {p.monthlyPrice <= 0 && p.setupPrice <= 0 && <span className="mt-1 text-[11px] text-amber-700">Preço por definir</span>}
                </button>
              );
            })}
          </div>
        ) : (
        <div className="grid max-h-[620px] gap-2 overflow-y-auto p-3 sm:grid-cols-2">
          {visible.length === 0 && <p className="col-span-full py-10 text-center text-sm text-slate-500">Nenhum serviço corresponde à pesquisa.</p>}
          {visible.map((s) => {
            const c = categories.find((x) => x.id === s.categoryId);
            const n = countFor(s.id);
            const price = convert(s.promoPrice ?? s.price, settings.currency, cur);
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => add(s.id)}
                className={cn(
                  'group relative flex flex-col rounded-xl border p-3.5 text-left transition-all hover:-translate-y-px hover:shadow-md',
                  n > 0 ? 'border-brand/40 bg-brand/[0.03] ring-1 ring-brand/20' : 'border-slate-200 bg-white hover:border-slate-300',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[13.5px] font-medium leading-snug text-slate-900">{s.name}</span>
                  <span className={cn('grid size-6 shrink-0 place-items-center rounded-md transition', n > 0 ? 'bg-brand text-white' : 'bg-slate-100 text-slate-500 group-hover:bg-brand group-hover:text-white')}>
                    {n > 0 ? <span className="text-[11px] font-semibold tabular-nums">{n}</span> : <IconPlus className="size-3.5" />}
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-slate-500">{s.description}</p>
                <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-3">
                  <span className="text-[13px] font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(price, cur)}
                    <span className="font-normal text-slate-500">{s.billing === 'monthly' ? '/mês' : ` / ${s.unit}`}</span>
                  </span>
                  {s.promoPrice !== null && <span className="text-[11px] text-slate-400 line-through tabular-nums">{formatCurrency(convert(s.price, settings.currency, cur), cur)}</span>}
                  {s.billing === 'monthly' && (
                    <Badge className="bg-teal-50 text-teal-700 ring-teal-200">
                      <IconRepeat className="size-3" /> Mensal
                    </Badge>
                  )}
                  {s.priceMode === 'fixed' && (
                    <Badge className="bg-slate-50 text-slate-500 ring-slate-200">
                      <IconLock className="size-3" /> Fixo
                    </Badge>
                  )}
                </div>
                {c && cat === 'all' && <span className="mt-2 text-[10.5px] uppercase tracking-wide text-slate-400">{c.name}</span>}
              </button>
            );
          })}
        </div>
        )}
      </Card>

      <Card className={cn(error && 'ring-2 ring-rose-300')}>
        <CardHeader title="Serviços selecionados" description={items.length ? `${items.length} linha${items.length === 1 ? '' : 's'} no orçamento` : 'Clique num serviço do catálogo para adicionar'} />
        {error && <p className="mx-5 mt-4 rounded-lg bg-rose-50 px-3 py-2 text-[13px] font-medium text-rose-700">{error}</p>}
        {items.length === 0 ? (
          <EmptyState
            icon={<IconPackage />}
            title="Nenhum serviço selecionado"
            description="Adicione serviços do catálogo ou crie um serviço personalizado."
            action={
              <Button variant="secondary" onClick={() => setCustom(true)}>
                <IconPlus /> Serviço personalizado
              </Button>
            }
          />
        ) : (
          <ul className="divide-y divide-slate-100">
            {items.map((it) => (
              <SelectedItem key={it.id} item={it} cur={cur} onChange={(p) => update(it.id, p)} onRemove={() => remove(it.id)} />
            ))}
          </ul>
        )}
      </Card>

      <CustomServiceDialog
        open={custom}
        onClose={() => setCustom(false)}
        cur={cur}
        onAdd={(item) => {
          onItems([...items, item]);
          toast.success('Serviço personalizado adicionado', item.name);
          setCustom(false);
        }}
      />
    </div>
  );
}

function SelectedItem({ item, cur, onChange, onRemove }: { item: QuoteItem; cur: CurrencyCode; onChange: (p: Partial<QuoteItem>) => void; onRemove: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="px-5 py-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Input value={item.name} onChange={(e) => onChange({ name: e.target.value })} className="h-8 max-w-full flex-1 font-medium" aria-label="Nome do serviço" />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <div className="flex items-center rounded-lg ring-1 ring-inset ring-slate-200">
              <button type="button" className="grid size-8 place-items-center text-slate-500 hover:text-slate-900 disabled:opacity-40" disabled={item.quantity <= 1} onClick={() => onChange({ quantity: Math.max(1, item.quantity - 1) })} aria-label="Diminuir quantidade">
                <IconMinus className="size-3.5" />
              </button>
              <NumberInput value={item.quantity} onValueChange={(n) => onChange({ quantity: Math.max(0, n) })} min={0} step={1} className="h-8 w-14 rounded-none text-center shadow-none ring-0 focus:ring-0" aria-label="Quantidade" />
              <button type="button" className="grid size-8 place-items-center text-slate-500 hover:text-slate-900" onClick={() => onChange({ quantity: item.quantity + 1 })} aria-label="Aumentar quantidade">
                <IconPlus className="size-3.5" />
              </button>
            </div>
            <span className="text-xs text-slate-400">×</span>
            <div className="relative w-32">
              <NumberInput value={item.unitPrice} onValueChange={(n) => onChange({ unitPrice: n })} min={0} step={0.01} disabled={item.locked} className="h-8 pr-8" aria-label="Preço unitário" />
              <button
                type="button"
                onClick={() => onChange({ locked: !item.locked })}
                title={item.locked ? 'Preço fixo do catálogo — clique para desbloquear' : 'Bloquear preço'}
                className="absolute inset-y-0 right-1.5 grid w-6 place-items-center text-slate-400 hover:text-slate-700"
                aria-label={item.locked ? 'Desbloquear preço' : 'Bloquear preço'}
              >
                {item.locked ? <IconLock className="size-3.5" /> : <IconUnlock className="size-3.5" />}
              </button>
            </div>
            <Select value={item.kind} onChange={(e) => onChange({ kind: e.target.value as ItemKind })} className="h-8 w-36 text-[13px]" aria-label="Tipo de cobrança">
              <option value="one_time">Pagamento único</option>
              <option value="monthly">Mensal (recorrente)</option>
              <option value="additional">Serviço adicional</option>
            </Select>
          </div>
          <button type="button" onClick={() => setOpen((o) => !o)} className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800">
            <IconChevronDown className={cn('size-3.5 transition-transform', open && 'rotate-180')} />
            {open ? 'Ocultar descrição' : item.description ? 'Editar descrição específica' : 'Adicionar descrição'}
          </button>
          {open && <Textarea className="mt-2" rows={3} value={item.description} onChange={(e) => onChange({ description: e.target.value })} placeholder="Descrição que aparece na proposta" />}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <span className="text-sm font-semibold text-slate-900 tabular-nums">
            {formatCurrency(lineNet(item), cur)}
            {item.kind === 'monthly' && <span className="text-xs font-normal text-slate-500">/mês</span>}
          </span>
          <Badge className={KIND_META[item.kind].tone}>{KIND_META[item.kind].short}</Badge>
          <Button variant="destructive-ghost" size="icon-sm" onClick={onRemove} aria-label={`Remover ${item.name}`}>
            <IconTrash />
          </Button>
        </div>
      </div>
    </li>
  );
}

function CustomServiceDialog({ open, onClose, onAdd, cur }: { open: boolean; onClose: () => void; onAdd: (i: QuoteItem) => void; cur: CurrencyCode }) {
  const [form, setForm] = useState(() => customItem());
  const [err, setErr] = useState<string | null>(null);
  const reset = () => {
    setForm(customItem());
    setErr(null);
  };
  const submit = () => {
    if (!form.name.trim()) return setErr('Indique o nome do serviço.');
    if (form.unitPrice < 0) return setErr('O preço não pode ser negativo.');
    if (form.quantity <= 0) return setErr('A quantidade deve ser superior a zero.');
    onAdd({ ...form, name: form.name.trim() });
    reset();
  };
  return (
    <Dialog
      open={open}
      onClose={() => {
        reset();
        onClose();
      }}
      title="Serviço personalizado"
      description="Adicione um serviço que não existe no catálogo (apenas neste orçamento)."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={submit}>
            <IconCheck /> Adicionar
          </Button>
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
        <Field label="Nome" required className="sm:col-span-2" error={err ?? undefined}>
          {(id) => <Input id={id} value={form.name} invalid={!!err && !form.name.trim()} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ex.: Sessão fotográfica de produto" />}
        </Field>
        <Field label="Descrição" className="sm:col-span-2">
          {(id) => <Textarea id={id} rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />}
        </Field>
        <Field label={`Preço unitário (${cur})`} required>
          {(id) => <NumberInput id={id} value={form.unitPrice} min={0} step={0.01} onValueChange={(n) => setForm({ ...form, unitPrice: n })} />}
        </Field>
        <Field label="Quantidade" required>
          {(id) => <NumberInput id={id} value={form.quantity} min={0} step={1} onValueChange={(n) => setForm({ ...form, quantity: n })} />}
        </Field>
        <Field label="Unidade">{(id) => <Input id={id} value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} placeholder="un., hora, mês…" />}</Field>
        <Field label="Tipo de cobrança">
          {() => (
            <Segmented
              size="sm"
              className="w-full"
              value={form.kind}
              onChange={(k) => setForm({ ...form, kind: k })}
              options={[
                { value: 'one_time', label: 'Único' },
                { value: 'monthly', label: 'Mensal' },
                { value: 'additional', label: 'Adicional' },
              ]}
            />
          )}
        </Field>
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
