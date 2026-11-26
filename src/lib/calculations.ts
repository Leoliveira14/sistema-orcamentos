import type { DiscountType, Quote, QuoteItem, QuoteTotals } from '@/types';

/** Arredonda a cêntimos evitando erros de vírgula flutuante (ex.: 1.005 → 1.01). */
export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function safe(n: number): number {
  return Number.isFinite(n) ? n : 0;
}

/** Valor do desconto a aplicar sobre uma base. Nunca excede a base nem é negativo. */
export function discountAmount(base: number, type: DiscountType, value: number): number {
  const b = Math.max(0, safe(base));
  const v = Math.max(0, safe(value));
  if (b === 0 || v === 0) return 0;
  const raw = type === 'percent' ? (b * Math.min(v, 100)) / 100 : v;
  return round2(Math.min(raw, b));
}

export function lineGross(item: Pick<QuoteItem, 'unitPrice' | 'quantity'>): number {
  return round2(Math.max(0, safe(item.unitPrice)) * Math.max(0, safe(item.quantity)));
}

export function lineDiscount(item: QuoteItem): number {
  return discountAmount(lineGross(item), item.discountType, item.discountValue);
}

export function lineNet(item: QuoteItem): number {
  return round2(lineGross(item) - lineDiscount(item));
}

type TotalsInput = Pick<
  Quote,
  | 'items'
  | 'fees'
  | 'globalDiscountType'
  | 'globalDiscountValue'
  | 'globalDiscountScope'
  | 'vatEnabled'
  | 'vatRate'
  | 'monthlyDuration'
  | 'installments'
> &
  Partial<Pick<Quote, 'promoMonthlyPct' | 'promoMonthlyMonths'>>;

/**
 * Motor de cálculo do orçamento.
 *  - Investimento inicial = serviços pontuais + serviços adicionais + taxas pontuais − desconto global
 *  - Mensalidade           = serviços mensais + taxas mensais − desconto global
 *  - Desconto global: percentual aplica-se a cada grupo do âmbito; valor fixo com âmbito "todos"
 *    aplica-se primeiro ao investimento inicial e o restante à mensalidade.
 *  - O desconto global incide sobre os serviços (não sobre as taxas adicionais).
 *  - IVA aplica-se sobre os valores líquidos.
 */
export function calculateTotals(q: TotalsInput): QuoteTotals {
  let oneTimeGross = 0;
  let oneTimeLineDiscounts = 0;
  let additionalNet = 0;
  let monthlyGross = 0;
  let monthlyLineDiscounts = 0;
  let additionalDiscounts = 0;

  for (const item of q.items) {
    const gross = lineGross(item);
    const disc = lineDiscount(item);
    if (item.kind === 'monthly') {
      monthlyGross += gross;
      monthlyLineDiscounts += disc;
    } else if (item.kind === 'additional') {
      additionalNet += gross - disc;
      additionalDiscounts += disc;
    } else {
      oneTimeGross += gross;
      oneTimeLineDiscounts += disc;
    }
  }

  const oneTimeFees = round2(q.fees.filter((f) => f.kind === 'one_time').reduce((s, f) => s + Math.max(0, safe(f.amount)), 0));
  const monthlyFees = round2(q.fees.filter((f) => f.kind === 'monthly').reduce((s, f) => s + Math.max(0, safe(f.amount)), 0));

  const initialServices = round2(oneTimeGross - oneTimeLineDiscounts + additionalNet);
  const monthlyServices = round2(monthlyGross - monthlyLineDiscounts);

  let globalDiscountOneTime = 0;
  let globalDiscountMonthly = 0;
  const scope = q.globalDiscountScope;
  if (q.globalDiscountType === 'percent') {
    if (scope === 'one_time' || scope === 'all') globalDiscountOneTime = discountAmount(initialServices, 'percent', q.globalDiscountValue);
    if (scope === 'monthly' || scope === 'all') globalDiscountMonthly = discountAmount(monthlyServices, 'percent', q.globalDiscountValue);
  } else {
    const value = Math.max(0, safe(q.globalDiscountValue));
    if (scope === 'one_time') globalDiscountOneTime = discountAmount(initialServices, 'fixed', value);
    else if (scope === 'monthly') globalDiscountMonthly = discountAmount(monthlyServices, 'fixed', value);
    else {
      globalDiscountOneTime = discountAmount(initialServices, 'fixed', value);
      globalDiscountMonthly = discountAmount(monthlyServices, 'fixed', round2(value - globalDiscountOneTime));
    }
  }

  const vat = q.vatEnabled ? Math.max(0, safe(q.vatRate)) / 100 : 0;

  const initialNet = round2(initialServices - globalDiscountOneTime + oneTimeFees);
  const initialVat = round2(initialNet * vat);
  const initialTotal = round2(initialNet + initialVat);

  const monthlyNet = round2(monthlyServices - globalDiscountMonthly + monthlyFees);
  const monthlyVat = round2(monthlyNet * vat);
  const monthlyTotal = round2(monthlyNet + monthlyVat);

  const months = Math.max(0, Math.floor(safe(q.monthlyDuration)));
  // Promoção nas primeiras N mensalidades (ex.: Black Friday −50% durante 3 meses).
  const promoPct = Math.min(100, Math.max(0, safe(q.promoMonthlyPct ?? 0)));
  const promoMonths = promoPct > 0 ? Math.min(months, Math.max(0, Math.floor(safe(q.promoMonthlyMonths ?? 0)))) : 0;
  const promoMonthlyDiscount = promoMonths > 0 ? round2((monthlyTotal * promoPct) / 100) : 0;
  const promoSaving = round2(promoMonthlyDiscount * promoMonths);
  const grandTotal = round2(initialTotal + monthlyTotal * months - promoSaving);
  const installments = Math.max(1, Math.floor(safe(q.installments)) || 1);

  return {
    oneTimeGross: round2(oneTimeGross),
    oneTimeLineDiscounts: round2(oneTimeLineDiscounts),
    additionalNet: round2(additionalNet),
    monthlyGross: round2(monthlyGross),
    monthlyLineDiscounts: round2(monthlyLineDiscounts),
    oneTimeFees,
    monthlyFees,
    globalDiscountOneTime,
    globalDiscountMonthly,
    initialNet,
    initialVat,
    initialTotal,
    monthlyNet,
    monthlyVat,
    monthlyTotal,
    totalDiscounts: round2(oneTimeLineDiscounts + monthlyLineDiscounts + additionalDiscounts + globalDiscountOneTime + globalDiscountMonthly),
    promoMonthlyDiscount,
    promoMonths,
    promoSaving,
    grandTotal,
    installmentValue: round2(initialTotal / installments),
  };
}

/** Valor de referência usado em KPIs e listagens. */
export function quoteValue(q: TotalsInput): number {
  return calculateTotals(q).grandTotal;
}
