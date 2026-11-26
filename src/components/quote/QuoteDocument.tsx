import type { ReactNode } from 'react';
import type { Category, ItemKind, QuoteItem, Settings } from '@/types';
import { calculateTotals, lineDiscount, lineGross, lineNet } from '@/lib/calculations';
import { formatCurrency, formatDate, formatNumber } from '@/lib/utils';
import type { QuoteDraft } from '@/store/appStore';

export const A4_WIDTH = 794; // px a 96 dpi
export const A4_HEIGHT = 1123;

type DocQuote = QuoteDraft & { number?: string };

interface Props {
  quote: DocQuote;
  settings: Settings;
  categories: Category[];
}

const GROUPS: { kind: ItemKind; title: string; hint: string }[] = [
  { kind: 'one_time', title: 'Investimento inicial', hint: 'Serviços de pagamento único' },
  { kind: 'additional', title: 'Serviços adicionais', hint: 'Extras de pagamento único' },
  { kind: 'monthly', title: 'Mensalidades', hint: 'Serviços recorrentes, valores por mês' },
];

/**
 * Documento da proposta comercial (A4). É o mesmo componente usado na pré-visualização,
 * na impressão e na geração de PDF — o cliente vê exatamente o que é pré-visualizado.
 * Cada bloco com `data-pdf-block` é indivisível na paginação do PDF.
 */
export function QuoteDocument({ quote, settings, categories }: Props) {
  const t = calculateTotals(quote);
  const cur = quote.currency || settings.currency;
  const money = (v: number) => formatCurrency(v, cur);
  const brand = settings.primaryColor || '#4f46e5';
  const dark = settings.accentColor || '#0f172a';
  const catName = (id: string | null) => categories.find((c) => c.id === id)?.name;
  const hasDiscount = quote.items.some((i) => lineDiscount(i) > 0);
  const vatLabel = quote.vatEnabled ? `IVA (${formatNumber(quote.vatRate, quote.vatRate % 1 ? 1 : 0)}%)` : null;
  const terms = (quote.terms || '').split(/\n+/).map((s) => s.trim()).filter(Boolean);
  const benefits = (quote.benefits || []).filter((b) => b.trim());
  const contactLine = [settings.phone, settings.email, settings.website].filter(Boolean);

  return (
    <div className="quote-doc relative bg-white text-[12.5px] leading-[1.55] text-slate-700" style={{ width: A4_WIDTH, fontFamily: 'Inter, ui-sans-serif, system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif' }}>
      <div style={{ height: 6, background: `linear-gradient(90deg, ${brand}, ${dark})` }} />

      {/* Cabeçalho */}
      <header data-pdf-block className="flex items-start justify-between gap-8 px-14 pt-10 pb-8">
        <div className="min-w-0">
          {settings.logo ? (
            <img src={settings.logo} alt={settings.companyName} className="mb-3 max-h-14 max-w-[220px] object-contain" />
          ) : (
            <div className="mb-3 flex items-center gap-2.5">
              <div className="grid size-10 place-items-center rounded-xl text-base font-bold text-white" style={{ background: brand }}>
                {settings.companyName.slice(0, 1).toUpperCase()}
              </div>
              <span className="text-lg font-semibold tracking-tight" style={{ color: dark }}>
                {settings.companyName}
              </span>
            </div>
          )}
          {settings.logo && <p className="text-[13px] font-semibold" style={{ color: dark }}>{settings.companyName}</p>}
          {settings.tagline && <p className="text-[11.5px] text-slate-500">{settings.tagline}</p>}
          <div className="mt-2 space-y-0.5 text-[11px] text-slate-500">
            {settings.address && <p>{settings.address}</p>}
            {contactLine.length > 0 && <p>{contactLine.join('  ·  ')}</p>}
            {settings.nif && <p>NIF {settings.nif}</p>}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.18em]" style={{ color: brand }}>
            Proposta comercial
          </p>
          <p className="mt-1 text-[22px] font-semibold tracking-tight" style={{ color: dark }}>
            {quote.number || 'Rascunho'}
          </p>
          <dl className="mt-3 grid grid-cols-[auto_auto] gap-x-4 gap-y-0.5 text-[11.5px]">
            <dt className="text-slate-500">Emissão</dt>
            <dd className="font-medium text-slate-800">{formatDate(quote.issueDate)}</dd>
            <dt className="text-slate-500">Válida até</dt>
            <dd className="font-medium text-slate-800">{formatDate(quote.validUntil)}</dd>
          </dl>
        </div>
      </header>

      {/* Cliente e projeto */}
      <section data-pdf-block className="mx-14 grid grid-cols-2 gap-6 rounded-2xl border border-slate-200 p-6">
        <div>
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Preparado para</p>
          <p className="text-[15px] font-semibold" style={{ color: dark }}>
            {quote.client.company || '—'}
          </p>
          <div className="mt-1 space-y-0.5 text-[11.5px] text-slate-600">
            {quote.client.contact && <p>{quote.client.contact}</p>}
            {quote.client.email && <p>{quote.client.email}</p>}
            {quote.client.phone && <p>{quote.client.phone}</p>}
            {quote.client.address && <p>{quote.client.address}</p>}
            {quote.client.nif && <p>NIF {quote.client.nif}</p>}
            {quote.client.website && <p>{quote.client.website}</p>}
          </div>
        </div>
        <div className="border-l border-slate-100 pl-6">
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Projeto</p>
          <p className="text-[15px] font-semibold" style={{ color: dark }}>
            {quote.title || 'Proposta de serviços digitais'}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div className="rounded-xl p-3" style={{ background: `${brand}0f` }}>
              <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">Investimento inicial</p>
              <p className="mt-0.5 text-[15px] font-semibold tabular-nums" style={{ color: dark }}>
                {money(t.initialTotal)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">Mensalidade</p>
              <p className="mt-0.5 text-[15px] font-semibold tabular-nums" style={{ color: dark }}>
                {money(t.monthlyTotal)}
                <span className="text-[11px] font-normal text-slate-500">/mês</span>
              </p>
            </div>
          </div>
        </div>
      </section>

      {quote.projectDescription?.trim() && (
        <section data-pdf-block className="px-14 pt-8">
          <SectionTitle brand={brand}>Descrição do projeto</SectionTitle>
          <p className="whitespace-pre-line text-slate-600">{quote.projectDescription}</p>
        </section>
      )}

      {/* Serviços por grupo */}
      {GROUPS.map((g) => {
        const items = quote.items.filter((i) => i.kind === g.kind);
        if (!items.length) return null;
        const sum = items.reduce((s, i) => s + lineNet(i), 0);
        return (
          <section key={g.kind} className="px-14 pt-8">
            <div data-pdf-block>
              <SectionTitle brand={brand} aside={g.hint}>
                {g.title}
              </SectionTitle>
              <div className="grid grid-cols-[1fr_60px_96px_84px_100px] gap-3 rounded-t-lg bg-slate-50 px-4 py-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                <span>Serviço</span>
                <span className="text-right">Qtd.</span>
                <span className="text-right">Preço unit.</span>
                <span className="text-right">{hasDiscount ? 'Desconto' : ''}</span>
                <span className="text-right">Total</span>
              </div>
            </div>
            {items.map((it) => (
              <ItemRow key={it.id} item={it} money={money} category={catName(it.categoryId)} monthly={g.kind === 'monthly'} />
            ))}
            <div data-pdf-block className="flex justify-end border-t border-slate-200 px-4 py-2.5 text-[12px]">
              <span className="text-slate-500">Subtotal {g.title.toLowerCase()}</span>
              <span className="w-[130px] text-right font-semibold text-slate-900 tabular-nums">
                {money(sum)}
                {g.kind === 'monthly' ? '/mês' : ''}
              </span>
            </div>
          </section>
        );
      })}

      {quote.fees.length > 0 && (
        <section className="px-14 pt-6">
          <div data-pdf-block>
            <SectionTitle brand={brand}>Taxas adicionais</SectionTitle>
          </div>
          {quote.fees.map((f) => (
            <div key={f.id} data-pdf-block className="flex justify-between border-b border-slate-100 px-4 py-2">
              <span>
                {f.label || 'Taxa'} <span className="text-[11px] text-slate-400">· {f.kind === 'monthly' ? 'mensal' : 'pagamento único'}</span>
              </span>
              <span className="font-medium tabular-nums text-slate-900">
                {money(f.amount)}
                {f.kind === 'monthly' ? '/mês' : ''}
              </span>
            </div>
          ))}
        </section>
      )}

      {/* Resumo financeiro */}
      <section data-pdf-block className="px-14 pt-8">
        <div className="grid grid-cols-[1fr_300px] gap-8">
          <div className="text-[11.5px] text-slate-500">
            {quote.specialConditions?.trim() && (
              <div className="rounded-xl border border-dashed p-4" style={{ borderColor: `${brand}66` }}>
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: brand }}>
                  Condições especiais
                </p>
                <p className="whitespace-pre-line text-slate-600">{quote.specialConditions}</p>
              </div>
            )}
          </div>
          <div className="overflow-hidden rounded-2xl border border-slate-200">
            <div className="space-y-1.5 p-5 text-[12px]">
              <Row label="Serviços de pagamento único" value={money(t.oneTimeGross - t.oneTimeLineDiscounts + t.additionalNet)} />
              {t.oneTimeFees > 0 && <Row label="Taxas pontuais" value={money(t.oneTimeFees)} />}
              {t.globalDiscountOneTime > 0 && <Row label="Desconto comercial" value={`− ${money(t.globalDiscountOneTime)}`} accent="#059669" />}
              <Row label="Subtotal inicial (s/ IVA)" value={money(t.initialNet)} strong />
              {vatLabel && <Row label={vatLabel} value={money(t.initialVat)} />}
              <div className="my-2 h-px bg-slate-100" />
              <Row label="Investimento inicial" value={money(t.initialTotal)} strong />
              {(t.monthlyNet > 0 || t.monthlyFees > 0) && (
                <>
                  {t.globalDiscountMonthly > 0 && <Row label="Desconto na mensalidade" value={`− ${money(t.globalDiscountMonthly)}`} accent="#059669" />}
                  <Row label={`Mensalidade${vatLabel ? ' (c/ IVA)' : ''}`} value={`${money(t.monthlyTotal)}/mês`} strong />
                  {t.promoSaving > 0 && (
                    <>
                      <Row label={`Mensalidade promocional (${t.promoMonths} ${t.promoMonths === 1 ? 'mês' : 'meses'})`} value={`${money(t.monthlyTotal - t.promoMonthlyDiscount)}/mês`} accent="#059669" />
                      <Row label="Desconto promocional nas mensalidades" value={`− ${money(t.promoSaving)}`} accent="#059669" />
                    </>
                  )}
                </>
              )}
              {t.totalDiscounts > 0 && <Row label="Poupança total em descontos" value={money(t.totalDiscounts)} accent="#059669" />}
            </div>
            <div className="px-5 py-4 text-white" style={{ background: dark }}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[11px] font-medium uppercase tracking-wide text-white/70">Investimento total</span>
                <span className="text-[20px] font-semibold tabular-nums">{money(t.grandTotal)}</span>
              </div>
              <p className="mt-1 text-[10.5px] text-white/60">
                {t.monthlyTotal > 0 ? `Inicial + ${quote.monthlyDuration} meses de mensalidade` : 'Pagamento único'}
                {vatLabel ? ' · IVA incluído' : ' · Valores sem IVA'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {benefits.length > 0 && (
        <section data-pdf-block className="px-14 pt-8">
          <SectionTitle brand={brand}>Benefícios incluídos</SectionTitle>
          <ul className="grid grid-cols-2 gap-x-6 gap-y-2">
            {benefits.map((b, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="mt-[3px] grid size-4 shrink-0 place-items-center rounded-full text-[9px] font-bold text-white" style={{ background: brand }}>
                  ✓
                </span>
                <span>{b}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section data-pdf-block className="px-14 pt-8">
        <SectionTitle brand={brand}>Condições comerciais</SectionTitle>
        <div className="grid grid-cols-2 gap-3">
          <InfoCell label="Validade da proposta" value={`Até ${formatDate(quote.validUntil, 'long')}`} />
          <InfoCell label="Prazo de execução" value={quote.executionTime || '—'} />
          <InfoCell label="Condições de pagamento" value={quote.paymentTerms || '—'} wide />
          <InfoCell
            label="Prestações"
            value={quote.installments > 1 ? `${quote.installments} prestações de ${money(t.installmentValue)} (investimento inicial)` : 'Pagamento numa única prestação'}
          />
          <InfoCell label="Moeda" value={`${cur}${quote.vatEnabled ? ` · IVA ${formatNumber(quote.vatRate, 0)}% incluído nos totais` : ' · valores sem IVA'}`} />
        </div>
      </section>

      {quote.notes?.trim() && (
        <section data-pdf-block className="px-14 pt-8">
          <SectionTitle brand={brand}>Observações</SectionTitle>
          <p className="whitespace-pre-line text-slate-600">{quote.notes}</p>
        </section>
      )}

      {terms.length > 0 && (
        <section className="px-14 pt-8">
          <div data-pdf-block>
            <SectionTitle brand={brand}>Termos e condições</SectionTitle>
          </div>
          <div className="space-y-1.5 text-[11px] text-slate-500">
            {terms.map((p, i) => (
              <p key={i} data-pdf-block>
                {p}
              </p>
            ))}
          </div>
        </section>
      )}

      {/* Assinaturas */}
      <section data-pdf-block className="px-14 pt-10 pb-10">
        <SectionTitle brand={brand}>Aceitação da proposta</SectionTitle>
        <p className="mb-8 text-[11.5px] text-slate-500">Ao assinar, o cliente declara aceitar os serviços, valores e condições descritos nesta proposta.</p>
        <div className="grid grid-cols-2 gap-12">
          {[
            { who: settings.companyName, role: 'Pela agência' },
            { who: quote.client.company || 'Cliente', role: 'Pelo cliente' },
          ].map((s) => (
            <div key={s.role}>
              <div className="h-14 border-b border-slate-300" />
              <p className="mt-2 text-[11.5px] font-medium text-slate-800">{s.who}</p>
              <p className="text-[10.5px] text-slate-500">{s.role} · Data: ____ / ____ / ________</p>
            </div>
          ))}
        </div>
      </section>

      <footer data-pdf-block className="flex items-center justify-between border-t border-slate-100 px-14 py-4 text-[10px] text-slate-400">
        <span>
          {settings.companyName}
          {settings.website ? ` · ${settings.website}` : ''}
        </span>
        <span>
          {quote.number || 'Rascunho'} · Emitido em {formatDate(quote.issueDate)}
        </span>
      </footer>
    </div>
  );
}

function SectionTitle({ children, brand, aside }: { children: ReactNode; brand: string; aside?: string }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-4">
      <h3 className="flex items-center gap-2 text-[13px] font-semibold text-slate-900">
        <span className="inline-block h-3.5 w-1 rounded-full" style={{ background: brand }} />
        {children}
      </h3>
      {aside && <span className="text-[10.5px] text-slate-400">{aside}</span>}
    </div>
  );
}

function ItemRow({ item, money, category, monthly }: { item: QuoteItem; money: (v: number) => string; category?: string; monthly: boolean }) {
  const disc = lineDiscount(item);
  return (
    <div data-pdf-block className="grid grid-cols-[1fr_60px_96px_84px_100px] gap-3 border-b border-slate-100 px-4 py-3">
      <div className="min-w-0">
        <p className="font-medium text-slate-900">{item.name}</p>
        {item.description && <p className="mt-0.5 text-[11px] leading-snug text-slate-500">{item.description}</p>}
        {category && <p className="mt-1 text-[10px] uppercase tracking-wide text-slate-400">{category}</p>}
      </div>
      <span className="text-right tabular-nums">
        {formatNumber(item.quantity, item.quantity % 1 ? 2 : 0)}
        {item.unit && <span className="block text-[10px] text-slate-400">{item.unit}</span>}
      </span>
      <span className="text-right tabular-nums">{money(item.unitPrice)}</span>
      <span className="text-right tabular-nums text-emerald-700">
        {disc > 0 ? (item.discountType === 'percent' ? `−${formatNumber(item.discountValue, item.discountValue % 1 ? 1 : 0)}%` : `−${money(disc)}`) : ''}
      </span>
      <span className="text-right font-medium tabular-nums text-slate-900">
        {disc > 0 && <span className="block text-[10px] font-normal text-slate-400 line-through">{money(lineGross(item))}</span>}
        {money(lineNet(item))}
        {monthly && <span className="block text-[10px] font-normal text-slate-400">por mês</span>}
      </span>
    </div>
  );
}

function Row({ label, value, strong, accent }: { label: string; value: string; strong?: boolean; accent?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className={strong ? 'font-medium text-slate-800' : 'text-slate-500'}>{label}</span>
      <span className={`tabular-nums ${strong ? 'font-semibold text-slate-900' : 'text-slate-700'}`} style={accent ? { color: accent } : undefined}>
        {value}
      </span>
    </div>
  );
}

function InfoCell({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={`rounded-xl bg-slate-50 px-4 py-3 ${wide ? 'col-span-2' : ''}`}>
      <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-0.5 whitespace-pre-line text-slate-800">{value}</p>
    </div>
  );
}
