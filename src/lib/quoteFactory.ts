import type { Client, ClientSnapshot, CostSettings, CurrencyCode, Market, ProductPlan, QuoteItem, Service, Settings } from '@/types';
import { convert, MARKET_CURRENCY } from './fx';
import type { QuoteDraft } from '@/store/appStore';
import { addDays, todayISO, uid } from './utils';

export const EMPTY_CLIENT: ClientSnapshot = { company: '', contact: '', email: '', phone: '', nif: '', address: '', website: '', notes: '' };

export function newQuoteDraft(settings: Settings, client?: Client | null, market: Market = 'PT', costs?: CostSettings): QuoteDraft {
  const today = todayISO();
  const vatRate = market === 'PT' ? (costs?.markets.PT.vatRate ?? settings.vatRate) : (costs?.markets.BR.vatRate ?? 0);
  const currency: CurrencyCode = market === 'PT' ? settings.currency : MARKET_CURRENCY.BR;
  return {
    status: 'draft',
    clientId: client?.id ?? null,
    client: client
      ? { company: client.company, contact: client.contact, email: client.email, phone: client.phone, nif: client.nif, address: client.address, website: client.website, notes: client.notes }
      : { ...EMPTY_CLIENT },
    title: '',
    items: [],
    fees: [],
    globalDiscountType: 'percent',
    globalDiscountValue: 0,
    globalDiscountScope: 'one_time',
    vatEnabled: vatRate > 0,
    vatRate,
    monthlyDuration: 12,
    specialConditions: '',
    issueDate: today,
    validUntil: addDays(today, settings.defaultValidityDays),
    executionTime: settings.defaultExecutionTime,
    paymentTerms: settings.defaultPaymentTerms,
    installments: 1,
    projectDescription: settings.defaultIntro,
    benefits: [...settings.defaultBenefits],
    notes: '',
    terms: settings.defaultTerms,
    currency,
    market,
    promotionId: null,
    promoMonthlyPct: 0,
    promoMonthlyMonths: 0,
    campaignId: null,
  };
}

/** Linha a partir de um serviço do catálogo, convertendo o preço para a moeda do orçamento. */
export function itemFromService(s: Service, from: CurrencyCode = 'EUR', to: CurrencyCode = from): QuoteItem {
  const price = convert(s.promoPrice ?? s.price, from, to);
  return {
    id: uid('itm'),
    serviceId: s.id,
    categoryId: s.categoryId,
    name: s.name,
    description: s.description,
    unit: s.unit,
    unitPrice: Math.round(price * 100) / 100,
    quantity: 1,
    discountType: 'percent',
    discountValue: 0,
    kind: s.billing === 'monthly' ? 'monthly' : 'one_time',
    locked: s.priceMode === 'fixed',
  };
}

/**
 * Linhas de um plano (configuração + mensalidade). Se o preço publicado inclui IVA e o orçamento
 * aplica IVA, o preço unitário é guardado sem IVA para o total final coincidir com o preço publicado.
 */
export function itemsFromPlan(plan: ProductPlan, productName: string, quote: { vatEnabled: boolean; vatRate: number; currency: CurrencyCode }, promo?: { setupDiscountPct: number }): QuoteItem[] {
  const div = plan.pricesIncludeTax && quote.vatEnabled && quote.vatRate > 0 ? 1 + quote.vatRate / 100 : 1;
  const price = (n: number) => Math.round((convert(n, plan.currency, quote.currency) / div) * 100) / 100;
  const lines: QuoteItem[] = [];
  if (plan.setupPrice > 0)
    lines.push({
      id: uid('itm'),
      serviceId: null,
      planId: plan.id,
      categoryId: null,
      name: `${productName} ${plan.name} — configuração`,
      description: 'Configuração inicial feita pela equipa: levantamento, carregamento da informação, testes e formação.',
      unit: 'setup',
      unitPrice: price(plan.setupPrice),
      quantity: 1,
      discountType: 'percent',
      discountValue: promo?.setupDiscountPct ?? 0,
      kind: 'one_time',
      locked: true,
    });
  lines.push({
    id: uid('itm'),
    serviceId: null,
    planId: plan.id,
    categoryId: null,
    name: `${productName} ${plan.name} — mensalidade`,
    description: plan.features.join(' · ') + (plan.messagesLimit ? ` · até ${plan.messagesLimit.toLocaleString('pt-PT')} mensagens/mês` : ''),
    unit: 'mês',
    unitPrice: price(plan.monthlyPrice),
    quantity: 1,
    discountType: 'percent',
    discountValue: 0,
    kind: 'monthly',
    locked: true,
  });
  return lines;
}

export function customItem(partial: Partial<QuoteItem> = {}): QuoteItem {
  return {
    id: uid('itm'),
    serviceId: null,
    categoryId: null,
    name: '',
    description: '',
    unit: 'un.',
    unitPrice: 0,
    quantity: 1,
    discountType: 'percent',
    discountValue: 0,
    kind: 'one_time',
    locked: false,
    ...partial,
  };
}
