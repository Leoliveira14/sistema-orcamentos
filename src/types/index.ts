// ─────────────────────────────────────────────────────────────
// Modelo de domínio. Todas as entidades são serializáveis em JSON
// para poderem ser trocadas por uma API REST no futuro sem alterações.
// ─────────────────────────────────────────────────────────────

export type ID = string;
export type ISODate = string;

export type CurrencyCode = 'EUR' | 'USD' | 'GBP' | 'BRL' | 'CHF' | 'AOA' | 'CVE' | 'MZN';

/** Como o serviço é faturado. */
export type BillingType = 'one_time' | 'monthly';
/** Se o preço do catálogo pode ser alterado num orçamento. */
export type PriceMode = 'fixed' | 'custom';

export interface Category {
  id: ID;
  name: string;
  description: string;
  color: string;
  order: number;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface Service {
  id: ID;
  categoryId: ID;
  name: string;
  description: string;
  price: number;
  promoPrice: number | null;
  billing: BillingType;
  priceMode: PriceMode;
  unit: string;
  active: boolean;
  isDemo: boolean;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface Client {
  id: ID;
  company: string;
  contact: string;
  email: string;
  phone: string;
  nif: string;
  address: string;
  website: string;
  notes: string;
  createdAt: ISODate;
  updatedAt: ISODate;
}

/** Cópia dos dados do cliente no momento do orçamento (o orçamento não muda se o cliente for editado). */
export type ClientSnapshot = Pick<Client, 'company' | 'contact' | 'email' | 'phone' | 'nif' | 'address' | 'website' | 'notes'>;

export type QuoteStatus = 'draft' | 'sent' | 'viewed' | 'approved' | 'rejected' | 'expired';

/** Grupo financeiro em que a linha entra. */
export type ItemKind = 'one_time' | 'monthly' | 'additional';
export type DiscountType = 'percent' | 'fixed';

export interface QuoteItem {
  id: ID;
  serviceId: ID | null;
  categoryId: ID | null;
  name: string;
  description: string;
  unit: string;
  unitPrice: number;
  quantity: number;
  discountType: DiscountType;
  discountValue: number;
  kind: ItemKind;
  /** Preço bloqueado (serviço de preço fixo do catálogo). */
  locked: boolean;
  /** Plano de produto que originou a linha (para custos e promoções). */
  planId?: string | null;
}

export interface QuoteFee {
  id: ID;
  label: string;
  amount: number;
  kind: 'one_time' | 'monthly';
}

export type DiscountScope = 'one_time' | 'monthly' | 'all';

export interface QuoteStatusEvent {
  status: QuoteStatus;
  at: ISODate;
  note?: string;
}

export interface Quote {
  id: ID;
  number: string;
  status: QuoteStatus;
  clientId: ID | null;
  client: ClientSnapshot;
  title: string;
  items: QuoteItem[];
  fees: QuoteFee[];
  globalDiscountType: DiscountType;
  globalDiscountValue: number;
  globalDiscountScope: DiscountScope;
  vatEnabled: boolean;
  vatRate: number;
  /** Nº de meses considerados para o investimento total das mensalidades. */
  monthlyDuration: number;
  specialConditions: string;
  issueDate: ISODate;
  validUntil: ISODate;
  executionTime: string;
  paymentTerms: string;
  installments: number;
  projectDescription: string;
  benefits: string[];
  notes: string;
  terms: string;
  currency: CurrencyCode;
  market: Market;
  /** Promoção aplicada (ex.: Black Friday). */
  promotionId: ID | null;
  /** Desconto promocional (%) nas primeiras N mensalidades. */
  promoMonthlyPct: number;
  promoMonthlyMonths: number;
  /** Campanha de marketing que originou o orçamento (atribuição de ROAS). */
  campaignId: ID | null;
  history: QuoteStatusEvent[];
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface NumberingSettings {
  prefix: string;
  includeYear: boolean;
  padding: number;
  nextNumber: number;
}

export interface Settings {
  companyName: string;
  tagline: string;
  nif: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  primaryColor: string;
  accentColor: string;
  currency: CurrencyCode;
  vatRate: number;
  defaultValidityDays: number;
  defaultIntro: string;
  defaultPaymentTerms: string;
  defaultTerms: string;
  defaultExecutionTime: string;
  defaultBenefits: string[];
  numbering: NumberingSettings;
  userName: string;
  userRole: string;
  readNotifications: string[];
  /** Logótipo (data URL). Persistido em IndexedDB, não em LocalStorage. */
  logo: string | null;
}

export interface AppData {
  version: number;
  categories: Category[];
  services: Service[];
  clients: Client[];
  quotes: Quote[];
  settings: Settings;
  products: Product[];
  plans: ProductPlan[];
  costs: CostSettings;
  promotions: Promotion[];
  campaigns: Campaign[];
}

// ─────────────────────────── Produtos, custos e margens ───────────────────────────

export type Market = 'PT' | 'BR';
export type ProductType = 'saas' | 'resale' | 'service';

/** Custos de um plano, na moeda do plano. */
export interface PlanCosts {
  /** Custo de IA por 1.000 mensagens (tokens, áudio, imagem). */
  aiPer1kMessages: number;
  /** Utilização média do limite de mensagens (%). */
  usagePct: number;
  /** Servidor / instância WhatsApp por cliente, por mês. */
  infraMonthly: number;
  /** Horas de suporte e ajustes por cliente, por mês. */
  supportHoursMonthly: number;
  /** Horas de configuração inicial. */
  setupHours: number;
  /** Outros custos mensais por cliente (licenças, ferramentas). */
  otherMonthly: number;
  /** Revenda: custo de compra mensal ao fornecedor. */
  resaleCostMonthly: number;
  /** Revenda: custo de compra único ao fornecedor. */
  resaleCostSetup: number;
}

export interface Product {
  id: ID;
  name: string;
  description: string;
  type: ProductType;
  color: string;
  websites: Partial<Record<Market, string>>;
  active: boolean;
  isDemo: boolean;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface ProductPlan {
  id: ID;
  productId: ID;
  name: string;
  market: Market;
  currency: CurrencyCode;
  monthlyPrice: number;
  setupPrice: number;
  /** Os preços publicados já incluem IVA. */
  pricesIncludeTax: boolean;
  messagesLimit: number | null;
  features: string[];
  highlight: boolean;
  active: boolean;
  costs: PlanCosts;
  notes: string;
  order: number;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface MarketSettings {
  market: Market;
  label: string;
  currency: CurrencyCode;
  /** IVA cobrado ao cliente (incluído nos preços se o plano o indicar). */
  vatRate: number;
  /** Impostos sobre a faturação (% da receita líquida). */
  revenueTaxPct: number;
  /** Taxa percentual do Stripe. */
  stripePct: number;
  /** Taxa fixa do Stripe por cobrança, na moeda do mercado. */
  stripeFixed: number;
  /** Conversão de moeda cobrada pelo Stripe (%). */
  fxPct: number;
  /** Custo de uma hora da equipa, na moeda do mercado. */
  hourlyCost: number;
}

export interface FixedCost {
  id: ID;
  name: string;
  amount: number;
  currency: CurrencyCode;
  category: 'infra' | 'software' | 'equipa' | 'marketing' | 'outro';
  /** 'all' ou id do produto a que o custo pertence. */
  productId: ID | 'all';
  isEstimate: boolean;
}

export interface CostSettings {
  markets: Record<Market, MarketSettings>;
  /** 1 EUR = x BRL */
  eurToBrl: number;
  fixedCosts: FixedCost[];
  /** Imposto sobre o lucro (ex.: IRC), usado só na visão de lucro líquido. */
  profitTaxPct: number;
  updatedAt: ISODate;
}

// ─────────────────────────── Promoções ───────────────────────────

export type PromotionKind = 'black_friday' | 'cyber_monday' | 'launch' | 'seasonal' | 'other';
export type PromotionStatus = 'draft' | 'scheduled' | 'active' | 'ended';

export interface Promotion {
  id: ID;
  name: string;
  kind: PromotionKind;
  status: PromotionStatus;
  market: Market | 'ALL';
  planIds: ID[];
  startDate: ISODate;
  endDate: ISODate;
  setupDiscountPct: number;
  monthlyDiscountPct: number;
  monthlyDiscountMonths: number;
  bonus: string;
  couponCode: string;
  slots: number | null;
  headline: string;
  notes: string;
  isDemo: boolean;
  createdAt: ISODate;
  updatedAt: ISODate;
}

// ─────────────────────────── Marketing ───────────────────────────

export type CampaignChannel = 'meta_ads' | 'google_ads' | 'tiktok_ads' | 'influencer' | 'email' | 'organic' | 'event' | 'other';
export type CampaignStatus = 'planned' | 'running' | 'paused' | 'finished';

export interface CampaignPlan {
  budget: number;
  extraCosts: number;
  expectedCpl: number;
  expectedConversionPct: number;
  ticketSetup: number;
  ticketMonthly: number;
  /** Meses de mensalidade considerados na receita (LTV). */
  horizonMonths: number;
  /** Margem de contribuição esperada (%). */
  marginPct: number;
  targetRoas: number;
}

export interface CampaignActual {
  spend: number;
  extraCosts: number;
  impressions: number;
  clicks: number;
  leads: number;
  /** Vendas e receita registadas manualmente (além dos orçamentos ligados). */
  sales: number;
  revenueSetup: number;
  revenueMonthly: number;
  notes: string;
}

export interface Campaign {
  id: ID;
  name: string;
  channel: CampaignChannel;
  status: CampaignStatus;
  market: Market;
  currency: CurrencyCode;
  startDate: ISODate;
  endDate: ISODate;
  planId: ID | null;
  promotionId: ID | null;
  influencer: { name: string; handle: string; followers: number; commissionPct: number } | null;
  plan: CampaignPlan;
  actual: CampaignActual;
  /** Somar automaticamente os orçamentos aprovados ligados à campanha. */
  useLinkedQuotes: boolean;
  isDemo: boolean;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface QuoteTotals {
  oneTimeGross: number;
  oneTimeLineDiscounts: number;
  additionalNet: number;
  monthlyGross: number;
  monthlyLineDiscounts: number;
  oneTimeFees: number;
  monthlyFees: number;
  globalDiscountOneTime: number;
  globalDiscountMonthly: number;
  /** Investimento inicial (pontual + adicionais + taxas) sem IVA, já com descontos. */
  initialNet: number;
  initialVat: number;
  initialTotal: number;
  monthlyNet: number;
  monthlyVat: number;
  monthlyTotal: number;
  /** Total de descontos aplicados (linhas + global), sem IVA. */
  totalDiscounts: number;
  /** Desconto promocional por mês (c/ IVA) nas primeiras N mensalidades. */
  promoMonthlyDiscount: number;
  promoMonths: number;
  /** Poupança total da promoção nas mensalidades (c/ IVA). */
  promoSaving: number;
  /** Investimento total = inicial + mensalidade × duração − promoção (com IVA). */
  grandTotal: number;
  installmentValue: number;
}
