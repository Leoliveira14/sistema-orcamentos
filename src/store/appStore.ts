import type { AppData, Campaign, Category, Client, ClientSnapshot, CostSettings, FixedCost, Product, ProductPlan, Promotion, Quote, QuoteStatus, Service, Settings } from '@/types';
import { createBusinessSeed, defaultCostSettings } from '@/data/seedBusiness';
import { marketOfCurrency, setFx } from '@/lib/fx';
import { createStore } from './createStore';
import { toast } from './toast';
import { storage } from '@/services/storage';
import { createEmptyData, createSeedData, DATA_VERSION, DEFAULT_SETTINGS } from '@/data/seed';
import { addDays, daysBetween, nowISO, omit, todayISO, uid } from '@/lib/utils';

export type LoadStatus = 'loading' | 'ready' | 'error';

export const appStore = createStore<AppData>(createEmptyData());
export const statusStore = createStore<{ status: LoadStatus; error?: string; lastSaved?: string }>({ status: 'loading' });

export const useAppData = appStore.useStore;

// Mantém a taxa de câmbio global sincronizada com os dados (usada nos KPIs consolidados).
appStore.subscribe(() => {
  const d = appStore.get();
  setFx(d.costs?.eurToBrl ?? 6.1, d.settings.currency);
});
export const useLoadStatus = statusStore.useStore;

// ─────────────────────────── Persistência ───────────────────────────

let saveScheduled = false;
let saveChain: Promise<void> = Promise.resolve();

function persist() {
  if (saveScheduled) return;
  saveScheduled = true;
  queueMicrotask(() => {
    saveScheduled = false;
    const snapshot = appStore.get();
    saveChain = saveChain
      .then(() => storage.save(snapshot))
      .then(() => statusStore.set((s) => ({ ...s, lastSaved: nowISO() })))
      .catch((err) => {
        console.error('[storage] Falha ao guardar', err);
        toast.error('Não foi possível guardar os dados', err instanceof Error ? err.message : undefined);
      });
  });
}

/** Aguarda que todas as escritas pendentes terminem (útil antes de exportar/backup). */
export function flushPersistence(): Promise<void> {
  return new Promise((resolve) => queueMicrotask(() => saveChain.then(resolve, resolve)));
}

function commit(updater: (d: AppData) => AppData) {
  appStore.set(updater);
  persist();
}

/** Garante a forma correta dos dados (útil em importações e versões futuras). */
export function normalizeData(raw: unknown): AppData {
  if (!raw || typeof raw !== 'object') throw new Error('Ficheiro inválido: não contém um objeto JSON.');
  const r = raw as Partial<AppData> & { data?: AppData };
  const d = (r.data && typeof r.data === 'object' ? r.data : r) as Partial<AppData>;
  const arrays: (keyof AppData)[] = ['categories', 'services', 'clients', 'quotes'];
  for (const k of arrays) {
    if (d[k] !== undefined && !Array.isArray(d[k])) throw new Error(`Ficheiro inválido: "${k}" deve ser uma lista.`);
  }
  if (!d.settings && !d.quotes && !d.services && !d.clients) {
    throw new Error('Ficheiro inválido: não foram encontrados dados desta aplicação.');
  }
  const settings: Settings = {
    ...DEFAULT_SETTINGS,
    ...(d.settings ?? {}),
    numbering: { ...DEFAULT_SETTINGS.numbering, ...(d.settings?.numbering ?? {}) },
  };
  const quotes = (d.quotes ?? []).map((q) => {
    const qq = q as Partial<Quote>;
    return {
      fees: [],
      benefits: [],
      history: [],
      globalDiscountScope: 'one_time',
      monthlyDuration: 12,
      installments: 1,
      currency: settings.currency,
      promotionId: null,
      promoMonthlyPct: 0,
      promoMonthlyMonths: 0,
      campaignId: null,
      ...qq,
      market: qq.market ?? marketOfCurrency(qq.currency ?? settings.currency),
    };
  }) as Quote[];
  for (const q of quotes) {
    if (!q.id || !q.number || !Array.isArray(q.items) || !q.client) throw new Error('Ficheiro inválido: orçamento com estrutura incorreta.');
  }
  for (const k of ['products', 'plans', 'promotions', 'campaigns'] as const) {
    if (d[k] !== undefined && !Array.isArray(d[k])) throw new Error(`Ficheiro inválido: "${k}" deve ser uma lista.`);
  }
  const defCosts = defaultCostSettings();
  const rawCosts = (d.costs ?? {}) as Partial<CostSettings>;
  const costs: CostSettings = {
    ...defCosts,
    ...rawCosts,
    markets: {
      PT: { ...defCosts.markets.PT, ...(rawCosts.markets?.PT ?? {}) },
      BR: { ...defCosts.markets.BR, ...(rawCosts.markets?.BR ?? {}) },
    },
    fixedCosts: Array.isArray(rawCosts.fixedCosts) ? rawCosts.fixedCosts : defCosts.fixedCosts,
  };
  return {
    version: DATA_VERSION,
    categories: (d.categories ?? []) as Category[],
    services: (d.services ?? []) as Service[],
    clients: (d.clients ?? []) as Client[],
    quotes,
    settings,
    products: (d.products ?? []) as Product[],
    plans: (d.plans ?? []) as ProductPlan[],
    costs,
    promotions: (d.promotions ?? []) as Promotion[],
    campaigns: (d.campaigns ?? []) as Campaign[],
  };
}

/** Migração v1 → v2: acrescenta produtos AllZap, custos, promoções e campanhas a dados existentes. */
function migrate(raw: Partial<AppData>, data: AppData): AppData {
  if ((raw.version ?? 1) >= 2 || raw.products) return data;
  const business = createBusinessSeed();
  const settings =
    data.settings.companyName === 'A Sua Agência Digital'
      ? { ...data.settings, companyName: DEFAULT_SETTINGS.companyName, tagline: DEFAULT_SETTINGS.tagline, address: DEFAULT_SETTINGS.address, phone: DEFAULT_SETTINGS.phone, email: DEFAULT_SETTINGS.email, website: DEFAULT_SETTINGS.website }
      : data.settings;
  return { ...data, ...business, settings };
}

/** Marca como "Expirado" os orçamentos enviados cuja validade já passou. */
function expireOverdue(data: AppData): AppData {
  const today = todayISO();
  let changed = false;
  const quotes = data.quotes.map((q) => {
    if ((q.status === 'sent' || q.status === 'viewed') && q.validUntil && q.validUntil < today) {
      changed = true;
      return { ...q, status: 'expired' as QuoteStatus, history: [...q.history, { status: 'expired' as QuoteStatus, at: nowISO(), note: 'Validade ultrapassada' }] };
    }
    return q;
  });
  return changed ? { ...data, quotes } : data;
}

export async function initStore() {
  let loaded: AppData | null = null;
  try {
    loaded = await storage.load();
    const data = loaded ? migrate(loaded, normalizeData(loaded)) : createSeedData();
    const expired = expireOverdue(data);
    appStore.set(expired);
    if (!loaded || expired !== data || (loaded.version ?? 1) < DATA_VERSION) persist();
    statusStore.set({ status: 'ready' });
  } catch (err) {
    console.error(err);
    appStore.set(createSeedData());
    statusStore.set({ status: 'error', error: err instanceof Error ? err.message : String(err) });
  }
  storage.subscribe?.(async () => {
    const l = await storage.load();
    if (l) appStore.set(migrate(l, normalizeData(l)));
  });
}

// ─────────────────────────── Configurações ───────────────────────────

export function updateSettings(patch: Partial<Settings>) {
  commit((d) => ({ ...d, settings: { ...d.settings, ...patch, numbering: { ...d.settings.numbering, ...(patch.numbering ?? {}) } } }));
}

export function formatQuoteNumber(settings: Settings, n: number, year = new Date().getFullYear()): string {
  const { prefix, includeYear, padding } = settings.numbering;
  const seq = String(n).padStart(Math.max(1, padding), '0');
  return [prefix.trim() || 'ORC', includeYear ? String(year) : null, seq].filter(Boolean).join('-');
}

/** Reserva o próximo número livre e incrementa o contador. */
function reserveQuoteNumber(d: AppData): { number: string; settings: Settings } {
  const used = new Set(d.quotes.map((q) => q.number));
  let n = Math.max(1, d.settings.numbering.nextNumber);
  let number = formatQuoteNumber(d.settings, n);
  while (used.has(number)) {
    n += 1;
    number = formatQuoteNumber(d.settings, n);
  }
  return { number, settings: { ...d.settings, numbering: { ...d.settings.numbering, nextNumber: n + 1 } } };
}

export function previewNextNumber(): string {
  const d = appStore.get();
  const used = new Set(d.quotes.map((q) => q.number));
  let n = Math.max(1, d.settings.numbering.nextNumber);
  while (used.has(formatQuoteNumber(d.settings, n))) n++;
  return formatQuoteNumber(d.settings, n);
}

// ─────────────────────────── Categorias ───────────────────────────

export function createCategory(input: Pick<Category, 'name' | 'description' | 'color'>): Category {
  const now = nowISO();
  const cat: Category = { ...input, id: uid('cat'), order: appStore.get().categories.length, createdAt: now, updatedAt: now };
  commit((d) => ({ ...d, categories: [...d.categories, cat] }));
  return cat;
}

export function updateCategory(id: string, patch: Partial<Category>) {
  commit((d) => ({ ...d, categories: d.categories.map((c) => (c.id === id ? { ...c, ...patch, updatedAt: nowISO() } : c)) }));
}

export function deleteCategory(id: string) {
  commit((d) => ({
    ...d,
    categories: d.categories.filter((c) => c.id !== id),
    services: d.services.filter((s) => s.categoryId !== id),
  }));
}

// ─────────────────────────── Serviços ───────────────────────────

export type ServiceInput = Omit<Service, 'id' | 'createdAt' | 'updatedAt'>;

export function createService(input: ServiceInput): Service {
  const now = nowISO();
  const svc: Service = { ...input, id: uid('svc'), createdAt: now, updatedAt: now };
  commit((d) => ({ ...d, services: [...d.services, svc] }));
  return svc;
}

export function updateService(id: string, patch: Partial<Service>) {
  commit((d) => ({ ...d, services: d.services.map((s) => (s.id === id ? { ...s, ...patch, updatedAt: nowISO() } : s)) }));
}

export function deleteService(id: string) {
  commit((d) => ({ ...d, services: d.services.filter((s) => s.id !== id) }));
}

export function duplicateService(id: string): Service | null {
  const s = appStore.get().services.find((x) => x.id === id);
  if (!s) return null;
  const rest = omit(s, ['id', 'createdAt', 'updatedAt']);
  return createService({ ...rest, name: `${s.name} (cópia)`, isDemo: false });
}

// ─────────────────────────── Clientes ───────────────────────────

export type ClientInput = Omit<Client, 'id' | 'createdAt' | 'updatedAt'>;

export function createClient(input: ClientInput): Client {
  const now = nowISO();
  const client: Client = { ...input, id: uid('cli'), createdAt: now, updatedAt: now };
  commit((d) => ({ ...d, clients: [...d.clients, client] }));
  return client;
}

export function updateClient(id: string, patch: Partial<ClientInput>) {
  commit((d) => ({ ...d, clients: d.clients.map((c) => (c.id === id ? { ...c, ...patch, updatedAt: nowISO() } : c)) }));
}

/** Elimina o cliente; os orçamentos mantêm a cópia dos dados do cliente mas deixam de estar associados. */
export function deleteClient(id: string) {
  commit((d) => ({
    ...d,
    clients: d.clients.filter((c) => c.id !== id),
    quotes: d.quotes.map((q) => (q.clientId === id ? { ...q, clientId: null } : q)),
  }));
}

export function snapshotOf(c: Client): ClientSnapshot {
  return { company: c.company, contact: c.contact, email: c.email, phone: c.phone, nif: c.nif, address: c.address, website: c.website, notes: c.notes };
}

/** Procura cliente existente pelo e-mail/empresa ou cria um novo a partir do snapshot. */
export function upsertClientFromSnapshot(snap: ClientSnapshot, clientId: string | null): string {
  const d = appStore.get();
  if (clientId && d.clients.some((c) => c.id === clientId)) {
    updateClient(clientId, snap);
    return clientId;
  }
  const existing = d.clients.find(
    (c) => (snap.email && c.email.toLowerCase() === snap.email.toLowerCase()) || c.company.trim().toLowerCase() === snap.company.trim().toLowerCase(),
  );
  if (existing) {
    updateClient(existing.id, snap);
    return existing.id;
  }
  return createClient(snap).id;
}

// ─────────────────────────── Orçamentos ───────────────────────────

export type QuoteDraft = Omit<Quote, 'id' | 'number' | 'createdAt' | 'updatedAt' | 'history'> & { id?: string; number?: string; history?: Quote['history'] };

export function saveQuote(draft: QuoteDraft): Quote {
  const now = nowISO();
  let saved!: Quote;
  commit((d) => {
    const existing = draft.id ? d.quotes.find((q) => q.id === draft.id) : undefined;
    if (existing) {
      const statusChanged = existing.status !== draft.status;
      saved = {
        ...existing,
        ...draft,
        id: existing.id,
        number: existing.number,
        history: statusChanged ? [...existing.history, { status: draft.status, at: now }] : existing.history,
        createdAt: existing.createdAt,
        updatedAt: now,
      };
      return { ...d, quotes: d.quotes.map((q) => (q.id === existing.id ? saved : q)) };
    }
    const { number, settings } = reserveQuoteNumber(d);
    saved = {
      ...draft,
      id: uid('quo'),
      number,
      history: draft.status === 'draft' ? [{ status: 'draft', at: now }] : [{ status: 'draft', at: now }, { status: draft.status, at: now }],
      createdAt: now,
      updatedAt: now,
    };
    return { ...d, settings, quotes: [saved, ...d.quotes] };
  });
  return saved;
}

export function setQuoteStatus(id: string, status: QuoteStatus, note?: string) {
  const now = nowISO();
  commit((d) => ({
    ...d,
    quotes: d.quotes.map((q) => (q.id === id && q.status !== status ? { ...q, status, updatedAt: now, history: [...q.history, { status, at: now, note }] } : q)),
  }));
}

export function deleteQuote(id: string) {
  commit((d) => ({ ...d, quotes: d.quotes.filter((q) => q.id !== id) }));
}

export function duplicateQuote(id: string): Quote | null {
  const q = appStore.get().quotes.find((x) => x.id === id);
  if (!q) return null;
  const s = appStore.get().settings;
  const today = todayISO();
  const rest = omit(q, ['id', 'number', 'history', 'createdAt', 'updatedAt']);
  const validity = Math.max(1, daysBetween(q.issueDate, q.validUntil) || s.defaultValidityDays);
  const copy: QuoteDraft = {
    ...rest,
    status: 'draft',
    title: q.title ? `${q.title} (cópia)` : 'Cópia',
    issueDate: today,
    validUntil: addDays(today, validity),
    items: q.items.map((i) => ({ ...i, id: uid('itm') })),
    fees: q.fees.map((f) => ({ ...f, id: uid('fee') })),
  };
  return saveQuote(copy);
}

// ─────────────────────────── Dados (import/export) ───────────────────────────

export function exportPayload() {
  return {
    app: 'sistema-orcamentos',
    exportedAt: nowISO(),
    data: appStore.get(),
  };
}

export function replaceAllData(raw: unknown) {
  const norm = normalizeData(raw);
  const r = raw as { data?: Partial<AppData> } & Partial<AppData>;
  const src = (r.data && typeof r.data === 'object' ? r.data : r) as Partial<AppData>;
  appStore.set(expireOverdue(migrate(src, norm)));
  persist();
}

export function resetToDemo() {
  const current = appStore.get().settings;
  const seed = createSeedData();
  // Mantém a identidade da empresa já configurada.
  seed.settings = { ...seed.settings, ...pickIdentity(current), numbering: seed.settings.numbering };
  replaceAllData(seed);
}

function pickIdentity(s: Settings): Partial<Settings> {
  const { companyName, tagline, nif, address, phone, email, website, primaryColor, accentColor, currency, logo, userName, userRole } = s;
  return { companyName, tagline, nif, address, phone, email, website, primaryColor, accentColor, currency, logo, userName, userRole };
}

export async function clearAllData() {
  await storage.clear();
  appStore.set(createEmptyData());
  persist();
}

// ─────────────────────────── Produtos e planos ───────────────────────────

export type ProductInput = Omit<Product, 'id' | 'createdAt' | 'updatedAt'>;
export type PlanInput = Omit<ProductPlan, 'id' | 'createdAt' | 'updatedAt'>;

export function createProduct(input: ProductInput): Product {
  const now = nowISO();
  const p: Product = { ...input, id: uid('prd'), createdAt: now, updatedAt: now };
  commit((d) => ({ ...d, products: [...d.products, p] }));
  return p;
}
export function updateProduct(id: string, patch: Partial<Product>) {
  commit((d) => ({ ...d, products: d.products.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: nowISO() } : p)) }));
}
export function deleteProduct(id: string) {
  commit((d) => {
    const planIds = new Set(d.plans.filter((p) => p.productId === id).map((p) => p.id));
    return {
      ...d,
      products: d.products.filter((p) => p.id !== id),
      plans: d.plans.filter((p) => p.productId !== id),
      promotions: d.promotions.map((pr) => ({ ...pr, planIds: pr.planIds.filter((x) => !planIds.has(x)) })),
      costs: { ...d.costs, fixedCosts: d.costs.fixedCosts.map((f) => (f.productId === id ? { ...f, productId: 'all' as const } : f)) },
    };
  });
}
export function createPlan(input: PlanInput): ProductPlan {
  const now = nowISO();
  const p: ProductPlan = { ...input, id: uid('pln'), createdAt: now, updatedAt: now };
  commit((d) => ({ ...d, plans: [...d.plans, p] }));
  return p;
}
export function updatePlan(id: string, patch: Partial<ProductPlan>) {
  commit((d) => ({ ...d, plans: d.plans.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: nowISO() } : p)) }));
}
export function deletePlan(id: string) {
  commit((d) => ({
    ...d,
    plans: d.plans.filter((p) => p.id !== id),
    promotions: d.promotions.map((pr) => ({ ...pr, planIds: pr.planIds.filter((x) => x !== id) })),
    campaigns: d.campaigns.map((c) => (c.planId === id ? { ...c, planId: null } : c)),
  }));
}
export function duplicatePlan(id: string): ProductPlan | null {
  const p = appStore.get().plans.find((x) => x.id === id);
  if (!p) return null;
  return createPlan({ ...omit(p, ['id', 'createdAt', 'updatedAt']), name: `${p.name} (cópia)`, highlight: false });
}

// ─────────────────────────── Custos ───────────────────────────

export function updateCosts(patch: Partial<CostSettings>) {
  commit((d) => ({ ...d, costs: { ...d.costs, ...patch, markets: { ...d.costs.markets, ...(patch.markets ?? {}) }, updatedAt: nowISO() } }));
}
export function upsertFixedCost(fc: FixedCost) {
  commit((d) => {
    const exists = d.costs.fixedCosts.some((f) => f.id === fc.id);
    const fixedCosts = exists ? d.costs.fixedCosts.map((f) => (f.id === fc.id ? fc : f)) : [...d.costs.fixedCosts, fc];
    return { ...d, costs: { ...d.costs, fixedCosts, updatedAt: nowISO() } };
  });
}
export function deleteFixedCost(id: string) {
  commit((d) => ({ ...d, costs: { ...d.costs, fixedCosts: d.costs.fixedCosts.filter((f) => f.id !== id), updatedAt: nowISO() } }));
}

// ─────────────────────────── Promoções ───────────────────────────

export type PromotionInput = Omit<Promotion, 'id' | 'createdAt' | 'updatedAt'>;

export function savePromotion(input: PromotionInput & { id?: string }): Promotion {
  const now = nowISO();
  let saved!: Promotion;
  commit((d) => {
    const ex = input.id ? d.promotions.find((p) => p.id === input.id) : undefined;
    if (ex) {
      saved = { ...ex, ...input, id: ex.id, updatedAt: now };
      return { ...d, promotions: d.promotions.map((p) => (p.id === ex.id ? saved : p)) };
    }
    saved = { ...input, id: uid('prm'), createdAt: now, updatedAt: now };
    return { ...d, promotions: [saved, ...d.promotions] };
  });
  return saved;
}
export function deletePromotion(id: string) {
  commit((d) => ({
    ...d,
    promotions: d.promotions.filter((p) => p.id !== id),
    campaigns: d.campaigns.map((c) => (c.promotionId === id ? { ...c, promotionId: null } : c)),
  }));
}

// ─────────────────────────── Campanhas ───────────────────────────

export type CampaignInput = Omit<Campaign, 'id' | 'createdAt' | 'updatedAt'>;

export function saveCampaign(input: CampaignInput & { id?: string }): Campaign {
  const now = nowISO();
  let saved!: Campaign;
  commit((d) => {
    const ex = input.id ? d.campaigns.find((c) => c.id === input.id) : undefined;
    if (ex) {
      saved = { ...ex, ...input, id: ex.id, updatedAt: now };
      return { ...d, campaigns: d.campaigns.map((c) => (c.id === ex.id ? saved : c)) };
    }
    saved = { ...input, id: uid('cmp'), createdAt: now, updatedAt: now };
    return { ...d, campaigns: [saved, ...d.campaigns] };
  });
  return saved;
}
export function deleteCampaign(id: string) {
  commit((d) => ({
    ...d,
    campaigns: d.campaigns.filter((c) => c.id !== id),
    quotes: d.quotes.map((q) => (q.campaignId === id ? { ...q, campaignId: null } : q)),
  }));
}
