import type { Campaign, CostSettings, CurrencyCode, FixedCost, Promotion, ProductPlan, Quote } from '@/types';
import { round2, calculateTotals } from './calculations';
import { convert } from './fx';
import { daysBetween, parseDate, toDateInput } from './utils';

// ─────────────────────────── Economia unitária de um plano ───────────────────────────

export interface MonthlyBreakdown {
  gross: number; // preço cobrado ao cliente (c/ IVA se aplicável)
  vat: number;
  net: number; // receita líquida (sem IVA)
  stripe: number;
  revenueTax: number;
  ai: number;
  infra: number;
  support: number;
  other: number;
  resale: number;
  variableCosts: number;
  contribution: number; // margem de contribuição
  marginPct: number;
}

export interface PlanEconomics {
  currency: CurrencyCode;
  monthly: MonthlyBreakdown;
  setup: { gross: number; vat: number; net: number; stripe: number; revenueTax: number; labor: number; resale: number; costs: number; contribution: number; marginPct: number };
  /** Lucro de contribuição por cliente no 1.º ano (setup + 12 mensalidades). */
  firstYear: number;
  /** Meses de mensalidade para pagar um CAC (se a margem mensal for positiva). */
  monthsToRecover: (cac: number) => number | null;
}

export interface PromoInput {
  setupDiscountPct: number;
  monthlyDiscountPct: number;
  monthlyDiscountMonths: number;
}

function money(n: number) {
  return round2(Number.isFinite(n) ? n : 0);
}

function chargeBreakdown(gross: number, includeTax: boolean, vatRate: number, ms: CostSettings['markets'][keyof CostSettings['markets']]) {
  const g = Math.max(0, gross);
  const net = includeTax ? g / (1 + vatRate / 100) : g;
  const vat = includeTax ? g - net : 0;
  const stripe = g > 0 ? (g * (ms.stripePct + ms.fxPct)) / 100 + ms.stripeFixed : 0;
  const revenueTax = (net * ms.revenueTaxPct) / 100;
  return { gross: money(g), vat: money(vat), net: money(net), stripe: money(stripe), revenueTax: money(revenueTax) };
}

/** Calcula a margem de um plano (opcionalmente com um desconto aplicado). */
export function planEconomics(plan: ProductPlan, costs: CostSettings, discount?: { setupPct?: number; monthlyPct?: number }): PlanEconomics {
  const ms = costs.markets[plan.market];
  const c = plan.costs;
  const monthlyGross = plan.monthlyPrice * (1 - (discount?.monthlyPct ?? 0) / 100);
  const setupGross = plan.setupPrice * (1 - (discount?.setupPct ?? 0) / 100);

  const m = chargeBreakdown(monthlyGross, plan.pricesIncludeTax, ms.vatRate, ms);
  const ai = plan.messagesLimit ? (plan.messagesLimit / 1000) * (c.usagePct / 100) * c.aiPer1kMessages : 0;
  const support = c.supportHoursMonthly * ms.hourlyCost;
  const variableCosts = m.stripe + m.revenueTax + ai + c.infraMonthly + support + c.otherMonthly + c.resaleCostMonthly;
  const contribution = m.net - variableCosts;
  const monthly: MonthlyBreakdown = {
    ...m,
    ai: money(ai),
    infra: money(c.infraMonthly),
    support: money(support),
    other: money(c.otherMonthly),
    resale: money(c.resaleCostMonthly),
    variableCosts: money(variableCosts),
    contribution: money(contribution),
    marginPct: m.net > 0 ? (contribution / m.net) * 100 : 0,
  };

  const s = chargeBreakdown(setupGross, plan.pricesIncludeTax, ms.vatRate, ms);
  const labor = c.setupHours * ms.hourlyCost;
  const setupCosts = s.stripe + s.revenueTax + labor + c.resaleCostSetup;
  const setupContribution = s.net - setupCosts;
  const setup = {
    ...s,
    labor: money(labor),
    resale: money(c.resaleCostSetup),
    costs: money(setupCosts),
    contribution: money(setupContribution),
    marginPct: s.net > 0 ? (setupContribution / s.net) * 100 : 0,
  };

  return {
    currency: plan.currency,
    monthly,
    setup,
    firstYear: money(setupContribution + contribution * 12),
    monthsToRecover: (cac) => (contribution > 0 ? Math.max(0, (cac - setupContribution) / contribution) : null),
  };
}

/** Economia do 1.º ano de um cliente com uma promoção aplicada. */
export function promoEconomics(plan: ProductPlan, costs: CostSettings, promo: PromoInput) {
  const regular = planEconomics(plan, costs);
  const discountedSetup = planEconomics(plan, costs, { setupPct: promo.setupDiscountPct });
  const discountedMonth = planEconomics(plan, costs, { monthlyPct: promo.monthlyDiscountPct });
  const promoMonths = Math.min(12, Math.max(0, promo.monthlyDiscountMonths));
  const firstYear = money(discountedSetup.setup.contribution + discountedMonth.monthly.contribution * promoMonths + regular.monthly.contribution * (12 - promoMonths));
  const clientPaysFirstYear = money(
    discountedSetup.setup.gross + discountedMonth.monthly.gross * promoMonths + regular.monthly.gross * (12 - promoMonths),
  );
  const regularPaysFirstYear = money(regular.setup.gross + regular.monthly.gross * 12);
  return {
    regular,
    promoSetupPrice: money(plan.setupPrice * (1 - promo.setupDiscountPct / 100)),
    promoMonthlyPrice: money(plan.monthlyPrice * (1 - promo.monthlyDiscountPct / 100)),
    setupContribution: discountedSetup.setup.contribution,
    promoMonthContribution: discountedMonth.monthly.contribution,
    promoMonthMarginPct: discountedMonth.monthly.marginPct,
    firstYear,
    firstYearDelta: money(firstYear - regular.firstYear),
    clientSaving: money(regularPaysFirstYear - clientPaysFirstYear),
    clientPaysFirstYear,
    /** Lucro negativo em algum momento: setup abaixo do custo ou mensalidade promocional com margem negativa. */
    warnings: [
      discountedSetup.setup.contribution < 0 ? 'A configuração fica abaixo do custo (horas da equipa + taxas).' : null,
      promo.monthlyDiscountPct > 0 && discountedMonth.monthly.contribution < 0 ? 'A mensalidade promocional tem margem negativa.' : null,
      firstYear < 0 ? 'O cliente dá prejuízo no 1.º ano com esta promoção.' : null,
    ].filter(Boolean) as string[],
    /** Mês em que o cliente passa a ser lucrativo (acumulado). */
    paybackMonth: (() => {
      let acc = discountedSetup.setup.contribution;
      if (acc >= 0) return 0;
      for (let mth = 1; mth <= 36; mth++) {
        acc += mth <= promoMonths ? discountedMonth.monthly.contribution : regular.monthly.contribution;
        if (acc >= 0) return mth;
      }
      return null;
    })(),
  };
}

export function promotionAppliesTo(p: Promotion, plan: ProductPlan): boolean {
  return (p.market === 'ALL' || p.market === plan.market) && (p.planIds.length === 0 || p.planIds.includes(plan.id));
}

/** Estado efetivo considerando as datas (uma promoção "agendada" passa a ativa na data de início). */
export function effectivePromoStatus(p: Promotion, today = toDateInput()): Promotion['status'] {
  if (p.status === 'draft') return 'draft';
  if (p.endDate && today > p.endDate) return 'ended';
  if (p.startDate && today < p.startDate) return 'scheduled';
  return p.status === 'ended' ? 'ended' : 'active';
}

// ─────────────────────────── Custos fixos ───────────────────────────

export function fixedCostsTotal(list: FixedCost[], currency: CurrencyCode, productId?: string): number {
  return money(list.filter((f) => !productId || f.productId === 'all' || f.productId === productId).reduce((s, f) => s + convert(f.amount, f.currency, currency), 0));
}

// ─────────────────────────── Campanhas de marketing ───────────────────────────

export interface CampaignMetrics {
  cost: number;
  leads: number;
  sales: number;
  revenue: number; // setup + mensalidade × horizonte (sem IVA)
  revenueImmediate: number; // setup + 1.ª mensalidade
  grossProfit: number; // receita × margem
  netProfit: number; // lucro bruto − custo da campanha
  roas: number;
  roi: number; // %
  cpl: number;
  cac: number;
  conversionPct: number;
  breakEvenSales: number;
}

function metrics(cost: number, leads: number, sales: number, setup: number, monthly: number, horizon: number, marginPct: number, commissionPct = 0): CampaignMetrics {
  const revenue = setup + monthly * horizon;
  const commission = (revenue * commissionPct) / 100;
  const totalCost = cost + commission;
  const grossProfit = (revenue * marginPct) / 100;
  const ticketProfit = sales > 0 ? grossProfit / sales : 0;
  return {
    cost: money(totalCost),
    leads,
    sales,
    revenue: money(revenue),
    revenueImmediate: money(setup + monthly),
    grossProfit: money(grossProfit),
    netProfit: money(grossProfit - totalCost),
    roas: totalCost > 0 ? revenue / totalCost : 0,
    roi: totalCost > 0 ? ((grossProfit - totalCost) / totalCost) * 100 : 0,
    cpl: leads > 0 ? totalCost / leads : 0,
    cac: sales > 0 ? totalCost / sales : 0,
    conversionPct: leads > 0 ? (sales / leads) * 100 : 0,
    breakEvenSales: ticketProfit > 0 ? totalCost / ticketProfit : 0,
  };
}

/** Projeção (objetivo) da campanha. */
export function campaignPlanMetrics(c: Campaign): CampaignMetrics {
  const p = c.plan;
  const cost = p.budget + p.extraCosts;
  const leads = p.expectedCpl > 0 ? p.budget / p.expectedCpl : 0;
  const sales = (leads * p.expectedConversionPct) / 100;
  const m = metrics(cost, leads, sales, sales * p.ticketSetup, sales * p.ticketMonthly, p.horizonMonths, p.marginPct, c.influencer?.commissionPct ?? 0);
  const ticketProfit = ((p.ticketSetup + p.ticketMonthly * p.horizonMonths) * p.marginPct) / 100;
  return { ...m, breakEvenSales: ticketProfit > 0 ? cost / ticketProfit : 0 };
}

/** Resultado real: valores registados + orçamentos aprovados ligados à campanha (sem IVA, na moeda da campanha). */
export function campaignActualMetrics(c: Campaign, quotes: Quote[]): CampaignMetrics & { linkedApproved: number; linkedTotal: number } {
  const linked = quotes.filter((q) => q.campaignId === c.id);
  const approved = c.useLinkedQuotes ? linked.filter((q) => q.status === 'approved') : [];
  let setup = c.actual.revenueSetup;
  let monthly = c.actual.revenueMonthly;
  for (const q of approved) {
    const t = calculateTotals(q);
    setup += convert(t.initialNet, q.currency, c.currency);
    // poupança promocional distribuída pelo horizonte
    const promoNet = t.promoSaving / (1 + (q.vatEnabled ? q.vatRate : 0) / 100);
    monthly += convert(t.monthlyNet - (c.plan.horizonMonths > 0 ? promoNet / c.plan.horizonMonths : 0), q.currency, c.currency);
  }
  const sales = c.actual.sales + approved.length;
  const leads = Math.max(c.actual.leads, c.useLinkedQuotes ? linked.length : 0);
  const m = metrics(c.actual.spend + c.actual.extraCosts, leads, sales, setup, monthly, c.plan.horizonMonths, c.plan.marginPct, c.influencer?.commissionPct ?? 0);
  return { ...m, linkedApproved: approved.length, linkedTotal: linked.length };
}

export function campaignProgress(c: Campaign, today = toDateInput()): number {
  if (!c.startDate || !c.endDate) return 0;
  const total = daysBetween(c.startDate, c.endDate) + 1;
  const done = daysBetween(c.startDate, today) + 1;
  return Math.max(0, Math.min(1, done / Math.max(1, total)));
}

// ─────────────────────────── Datas comerciais ───────────────────────────

/** Black Friday = sexta-feira a seguir ao 4.º quinta-feira de novembro. */
export function blackFridayDate(year: number): string {
  const nov1 = new Date(year, 10, 1);
  const firstThu = 1 + ((4 - nov1.getDay() + 7) % 7);
  return toDateInput(new Date(year, 10, firstThu + 21 + 1));
}

export function cyberMondayDate(year: number): string {
  const bf = parseDate(blackFridayDate(year));
  bf.setDate(bf.getDate() + 3);
  return toDateInput(bf);
}

/** Próxima Black Friday (a deste ano, se ainda não passou). */
export function nextBlackFriday(today = toDateInput()): string {
  const y = Number(today.slice(0, 4));
  const bf = blackFridayDate(y);
  return today <= cyberMondayDate(y) ? bf : blackFridayDate(y + 1);
}
