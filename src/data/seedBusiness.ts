import type { Campaign, CostSettings, Market, PlanCosts, Product, ProductPlan, Promotion } from '@/types';
import { addDays, nowISO, todayISO, uid } from '@/lib/utils';
import { blackFridayDate, cyberMondayDate } from '@/lib/economics';

/**
 * Dados de negócio iniciais: AllZap (Brasil e Portugal), CRM de Recrutamento e revenda.
 * Os PREÇOS do AllZap vêm dos sites allzap.com.br e allzap.pt (novembro 2026).
 * Os CUSTOS são ESTIMATIVAS editáveis — substitua pelos valores reais em "Produtos e margens".
 */

export const EUR_TO_BRL_DEFAULT = 6.1;

export function defaultCostSettings(): CostSettings {
  return {
    eurToBrl: EUR_TO_BRL_DEFAULT,
    profitTaxPct: 0,
    updatedAt: nowISO(),
    markets: {
      PT: {
        market: 'PT',
        label: 'Portugal',
        currency: 'EUR',
        vatRate: 23,
        revenueTaxPct: 0,
        // Stripe (conta PT): cartões europeus padrão 1,5% + 0,25 €
        stripePct: 1.5,
        stripeFixed: 0.25,
        fxPct: 0,
        hourlyCost: 20,
      },
      BR: {
        market: 'BR',
        label: 'Brasil',
        currency: 'BRL',
        vatRate: 0,
        revenueTaxPct: 0,
        // Stripe (conta PT) com cartões brasileiros: internacional 3,15% + 0,25 € + 2% de conversão
        stripePct: 3.15,
        stripeFixed: Math.round(0.25 * EUR_TO_BRL_DEFAULT * 100) / 100,
        fxPct: 2,
        hourlyCost: Math.round(20 * EUR_TO_BRL_DEFAULT),
      },
    },
    fixedCosts: [
      { id: uid('fix'), name: 'Servidor VPS (Evolution API + agente IA)', amount: 25, currency: 'EUR', category: 'infra', productId: 'all', isEstimate: true },
      { id: uid('fix'), name: 'Base de dados, backups e monitorização', amount: 10, currency: 'EUR', category: 'infra', productId: 'all', isEstimate: true },
      { id: uid('fix'), name: 'Domínios, e-mail e Google Workspace', amount: 15, currency: 'EUR', category: 'software', productId: 'all', isEstimate: true },
      { id: uid('fix'), name: 'Ferramentas (design, automação, analytics)', amount: 20, currency: 'EUR', category: 'software', productId: 'all', isEstimate: true },
    ],
  };
}

const costs = (market: Market, p: Partial<PlanCosts>): PlanCosts => {
  const k = market === 'BR' ? EUR_TO_BRL_DEFAULT : 1;
  return {
    aiPer1kMessages: Math.round(1.2 * k * 100) / 100, // ~1,20 €/1.000 mensagens (LLM + áudio + imagem)
    usagePct: 60,
    infraMonthly: Math.round(2 * k * 100) / 100, // quota do servidor por instância
    supportHoursMonthly: 0.5,
    setupHours: 3,
    otherMonthly: 0,
    resaleCostMonthly: 0,
    resaleCostSetup: 0,
    ...p,
  };
};

export function createBusinessSeed() {
  const now = nowISO();
  const today = todayISO();
  const year = Number(today.slice(0, 4));

  const allzap: Product = {
    id: uid('prd'),
    name: 'AllZap',
    description: 'Agente de IA para WhatsApp: atende 24h, qualifica contactos, marca no Google Calendar e transfere para humano.',
    type: 'saas',
    color: '#16a34a',
    websites: { PT: 'https://www.allzap.pt', BR: 'https://www.allzap.com.br' },
    active: true,
    isDemo: false,
    createdAt: now,
    updatedAt: now,
  };
  const crm: Product = {
    id: uid('prd'),
    name: 'CRM de Recrutamento',
    description: 'Sistema de gestão de candidaturas e processos de recrutamento. Defina os preços e custos reais.',
    type: 'saas',
    color: '#2a78d6',
    websites: {},
    active: true,
    isDemo: true,
    createdAt: now,
    updatedAt: now,
  };
  const resale: Product = {
    id: uid('prd'),
    name: 'Serviço de revenda (exemplo)',
    description: 'Exemplo de produto de terceiros que apenas revendemos: preço de venda menos custo de compra.',
    type: 'resale',
    color: '#eb6834',
    websites: {},
    active: true,
    isDemo: true,
    createdAt: now,
    updatedAt: now,
  };

  const plan = (p: Omit<ProductPlan, 'id' | 'createdAt' | 'updatedAt' | 'active' | 'notes'> & { notes?: string }): ProductPlan => ({
    active: true,
    notes: '',
    ...p,
    id: uid('pln'),
    createdAt: now,
    updatedAt: now,
  });

  const featuresEss = ['Respostas 24h (texto, áudio e imagem)', 'Informação carregada pela equipa', 'Transferência para humano', 'Suporte por WhatsApp'];
  const featuresPro = ['Tudo do Essencial', 'Marcações no Google Calendar', 'Funil de contactos', 'Métricas de atendimento', 'Ajustes contínuos às respostas'];
  const featuresBiz = ['Tudo do Pro', 'Várias unidades ou equipas', 'Fluxos à medida', 'Integrações específicas', 'Acompanhamento prioritário'];

  const plans: ProductPlan[] = [
    // Portugal — preços com IVA incluído
    plan({ productId: allzap.id, name: 'Essencial', market: 'PT', currency: 'EUR', monthlyPrice: 39, setupPrice: 99, pricesIncludeTax: true, messagesLimit: 1000, features: featuresEss, highlight: false, order: 1, costs: costs('PT', { supportHoursMonthly: 0.5, setupHours: 3 }) }),
    plan({ productId: allzap.id, name: 'Pro', market: 'PT', currency: 'EUR', monthlyPrice: 79, setupPrice: 199, pricesIncludeTax: true, messagesLimit: 3000, features: featuresPro, highlight: true, order: 2, costs: costs('PT', { supportHoursMonthly: 1, setupHours: 6 }) }),
    plan({ productId: allzap.id, name: 'Business', market: 'PT', currency: 'EUR', monthlyPrice: 149, setupPrice: 399, pricesIncludeTax: true, messagesLimit: 10000, features: featuresBiz, highlight: false, order: 3, notes: 'Setup "a partir de" — ajustar por proposta.', costs: costs('PT', { supportHoursMonthly: 2, setupHours: 12, infraMonthly: 4 }) }),
    // Brasil — preços finais em BRL
    plan({ productId: allzap.id, name: 'Essencial', market: 'BR', currency: 'BRL', monthlyPrice: 197, setupPrice: 497, pricesIncludeTax: false, messagesLimit: 1000, features: featuresEss, highlight: false, order: 1, costs: costs('BR', { supportHoursMonthly: 0.5, setupHours: 3 }) }),
    plan({ productId: allzap.id, name: 'Pro', market: 'BR', currency: 'BRL', monthlyPrice: 397, setupPrice: 997, pricesIncludeTax: false, messagesLimit: 3000, features: featuresPro, highlight: true, order: 2, costs: costs('BR', { supportHoursMonthly: 1, setupHours: 6 }) }),
    plan({ productId: allzap.id, name: 'Business', market: 'BR', currency: 'BRL', monthlyPrice: 749, setupPrice: 1997, pricesIncludeTax: false, messagesLimit: 10000, features: featuresBiz, highlight: false, order: 3, notes: 'Setup "a partir de" — ajustar por proposta.', costs: costs('BR', { supportHoursMonthly: 2, setupHours: 12, infraMonthly: 24 }) }),
    // CRM de Recrutamento — preços por definir
    plan({
      productId: crm.id,
      name: 'Licença empresa',
      market: 'PT',
      currency: 'EUR',
      monthlyPrice: 0,
      setupPrice: 0,
      pricesIncludeTax: true,
      messagesLimit: null,
      features: ['Gestão de vagas e candidaturas', 'Pipeline de recrutamento', 'Utilizadores da empresa'],
      highlight: false,
      order: 1,
      notes: 'Preço por definir.',
      costs: costs('PT', { aiPer1kMessages: 0, usagePct: 0, infraMonthly: 5, supportHoursMonthly: 1, setupHours: 8 }),
    }),
    // Revenda — exemplo
    plan({
      productId: resale.id,
      name: 'Plano revenda',
      market: 'PT',
      currency: 'EUR',
      monthlyPrice: 49,
      setupPrice: 0,
      pricesIncludeTax: true,
      messagesLimit: null,
      features: ['Licença do fornecedor', 'Suporte de primeira linha'],
      highlight: false,
      order: 1,
      notes: 'Exemplo — substitua pelo produto e custo reais do fornecedor.',
      costs: costs('PT', { aiPer1kMessages: 0, usagePct: 0, infraMonthly: 0, supportHoursMonthly: 0.25, setupHours: 1, resaleCostMonthly: 25 }),
    }),
  ];

  const byName = (name: string, market: Market) => plans.find((p) => p.productId === allzap.id && p.name === name && p.market === market)!.id;
  const bf = blackFridayDate(year);
  const cm = cyberMondayDate(year);
  const weekStart = addDays(bf, -4);

  const promotions: Promotion[] = [
    {
      id: uid('prm'),
      name: 'Black Friday AllZap Portugal',
      kind: 'black_friday',
      status: 'draft',
      market: 'PT',
      planIds: [byName('Essencial', 'PT'), byName('Pro', 'PT')],
      startDate: weekStart,
      endDate: cm,
      setupDiscountPct: 100,
      monthlyDiscountPct: 0,
      monthlyDiscountMonths: 0,
      bonus: '',
      couponCode: 'BLACKALLZAP',
      slots: 20,
      headline: 'Configuração grátis no AllZap — só até Cyber Monday',
      notes: 'Sugestão: oferecer o setup protege a mensalidade, que é a receita recorrente.',
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: uid('prm'),
      name: 'Black Friday AllZap Brasil',
      kind: 'black_friday',
      status: 'draft',
      market: 'BR',
      planIds: [byName('Essencial', 'BR'), byName('Pro', 'BR')],
      startDate: weekStart,
      endDate: cm,
      setupDiscountPct: 50,
      monthlyDiscountPct: 30,
      monthlyDiscountMonths: 3,
      bonus: '',
      couponCode: 'BLACKZAP',
      slots: 30,
      headline: 'Black Friday AllZap: 50% na implantação + 30% nos 3 primeiros meses',
      notes: '',
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: uid('prm'),
      name: 'Cyber Monday — 1 mês grátis no Pro',
      kind: 'cyber_monday',
      status: 'draft',
      market: 'ALL',
      planIds: [byName('Pro', 'PT'), byName('Pro', 'BR')],
      startDate: cm,
      endDate: cm,
      setupDiscountPct: 0,
      monthlyDiscountPct: 100,
      monthlyDiscountMonths: 1,
      bonus: '1.º mês grátis',
      couponCode: 'CYBERPRO',
      slots: 15,
      headline: 'Cyber Monday: o primeiro mês do AllZap Pro é por nossa conta',
      notes: '',
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const blankActual = { spend: 0, extraCosts: 0, impressions: 0, clicks: 0, leads: 0, sales: 0, revenueSetup: 0, revenueMonthly: 0, notes: '' };
  const campaigns: Campaign[] = [
    {
      id: uid('cmp'),
      name: 'Black Friday — Meta Ads Portugal',
      channel: 'meta_ads',
      status: 'planned',
      market: 'PT',
      currency: 'EUR',
      startDate: weekStart,
      endDate: cm,
      planId: byName('Pro', 'PT'),
      promotionId: promotions[0].id,
      influencer: null,
      plan: { budget: 300, extraCosts: 0, expectedCpl: 6, expectedConversionPct: 8, ticketSetup: 0, ticketMonthly: 64.23, horizonMonths: 12, marginPct: 70, targetRoas: 3 },
      actual: { ...blankActual },
      useLinkedQuotes: true,
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: uid('cmp'),
      name: 'Black Friday — Meta Ads Brasil',
      channel: 'meta_ads',
      status: 'planned',
      market: 'BR',
      currency: 'BRL',
      startDate: weekStart,
      endDate: cm,
      planId: byName('Pro', 'BR'),
      promotionId: promotions[1].id,
      influencer: null,
      plan: { budget: 1500, extraCosts: 0, expectedCpl: 15, expectedConversionPct: 4, ticketSetup: 498.5, ticketMonthly: 361, horizonMonths: 12, marginPct: 75, targetRoas: 4 },
      actual: { ...blankActual },
      useLinkedQuotes: true,
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: uid('cmp'),
      name: 'Influenciador nicho beleza (exemplo)',
      channel: 'influencer',
      status: 'finished',
      market: 'BR',
      currency: 'BRL',
      startDate: addDays(today, -45),
      endDate: addDays(today, -30),
      planId: byName('Essencial', 'BR'),
      promotionId: null,
      influencer: { name: 'Influenciador (exemplo)', handle: '@exemplo', followers: 42000, commissionPct: 0 },
      plan: { budget: 1200, extraCosts: 150, expectedCpl: 15, expectedConversionPct: 7, ticketSetup: 497, ticketMonthly: 197, horizonMonths: 12, marginPct: 70, targetRoas: 3 },
      actual: { spend: 1200, extraCosts: 150, impressions: 58000, clicks: 1240, leads: 96, sales: 5, revenueSetup: 2485, revenueMonthly: 985, notes: 'Dados fictícios de exemplo.' },
      useLinkedQuotes: false,
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    },
  ];

  return { products: [allzap, crm, resale], plans, costs: defaultCostSettings(), promotions, campaigns };
}
