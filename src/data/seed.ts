import type { AppData, BillingType, Category, Client, PriceMode, Quote, QuoteItem, QuoteStatus, Service, Settings } from '@/types';
import { addDays, nowISO, omit, toDateInput, uid } from '@/lib/utils';
import { createBusinessSeed, defaultCostSettings } from './seedBusiness';

export const DATA_VERSION = 2;

/** Paleta categórica (ordem fixa, validada para daltonismo) usada nas categorias e gráficos. */
export const CATEGORY_COLORS = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948'];

export const DEFAULT_TERMS = `1. A presente proposta é válida pelo período indicado e está sujeita à aceitação por escrito do cliente.
2. Os trabalhos têm início após a adjudicação e o pagamento da primeira prestação.
3. Os serviços mensais são faturados no início de cada mês e podem ser cancelados com 30 dias de antecedência.
4. Alterações ao âmbito descrito serão orçamentadas separadamente.
5. O orçamento de investimento em anúncios (Meta, Google, TikTok) não está incluído e é pago diretamente às plataformas.
6. Todos os direitos sobre os materiais finais são transferidos para o cliente após liquidação integral.`;

export const DEFAULT_SETTINGS: Settings = {
  companyName: 'Projetideias',
  tagline: 'Marketing digital, automação e IA — Portugal e Brasil',
  nif: '',
  address: 'Leiria, Portugal',
  phone: '+351 921 208 884',
  email: 'contato@allzap.pt',
  website: 'www.projetideias.com',
  primaryColor: '#4f46e5',
  accentColor: '#0f172a',
  currency: 'EUR',
  vatRate: 23,
  defaultValidityDays: 30,
  defaultIntro:
    'Agradecemos a oportunidade de apresentar esta proposta. Preparámos uma solução à medida dos objetivos da sua empresa, focada em resultados mensuráveis, automação e crescimento sustentável.',
  defaultPaymentTerms: '50% na adjudicação e 50% na entrega. Mensalidades faturadas no início de cada mês por transferência bancária.',
  defaultTerms: DEFAULT_TERMS,
  defaultExecutionTime: '30 dias úteis após adjudicação',
  defaultBenefits: ['Gestor de projeto dedicado', 'Relatórios mensais de desempenho', 'Suporte por e-mail e WhatsApp', 'Reuniões de acompanhamento'],
  numbering: { prefix: 'ORC', includeYear: true, padding: 4, nextNumber: 1 },
  userName: 'Administrador',
  userRole: 'Gestor comercial',
  readNotifications: [],
  logo: null,
};

type SeedService = [name: string, description: string, price: number, billing: BillingType, priceMode?: PriceMode, unit?: string, promo?: number];

const CATALOG: { name: string; description: string; services: SeedService[] }[] = [
  {
    name: 'Automação e Tecnologia',
    description: 'Automação de atendimento, integrações e inteligência artificial.',
    services: [
      ['Automação de WhatsApp', 'Fluxos automáticos de mensagens, respostas rápidas e segmentação de contactos.', 650, 'one_time', 'custom', 'projeto'],
      ['Chatbots inteligentes', 'Chatbot com respostas contextuais para website e redes sociais.', 890, 'one_time', 'custom', 'projeto'],
      ['Atendimento automatizado', 'Operação e manutenção do atendimento automático com melhorias contínuas.', 190, 'monthly', 'custom', 'mês'],
      ['Integrações com WhatsApp Business', 'Ligação da API oficial do WhatsApp Business a CRM, website ou e-commerce.', 450, 'one_time', 'fixed', 'integração'],
      ['Automação de processos', 'Mapeamento e automação de tarefas repetitivas (formulários, e-mails, faturação).', 750, 'one_time', 'custom', 'projeto'],
      ['Integração com APIs', 'Integração entre sistemas via API REST/Webhooks.', 85, 'one_time', 'custom', 'hora'],
      ['Funis de vendas automatizados', 'Funil completo com captação, nutrição por e-mail/WhatsApp e conversão.', 1200, 'one_time', 'custom', 'funil'],
      ['Automações com inteligência artificial', 'Agentes de IA para qualificação de leads, atendimento e produção de conteúdo.', 1500, 'one_time', 'custom', 'projeto', 1290],
    ],
  },
  {
    name: 'CRM e Gestão Comercial',
    description: 'Implementação e otimização de CRM e processos comerciais.',
    services: [
      ['Implementação de CRM', 'Implementação de CRM com importação de contactos e estrutura inicial.', 990, 'one_time', 'custom', 'projeto'],
      ['Configuração de CRM', 'Configuração de campos, etapas, utilizadores e permissões.', 450, 'one_time', 'fixed', 'projeto'],
      ['Personalização de CRM', 'Personalizações avançadas, relatórios e dashboards à medida.', 75, 'one_time', 'custom', 'hora'],
      ['Gestão de leads', 'Qualificação, distribuição e acompanhamento de leads.', 290, 'monthly', 'custom', 'mês'],
      ['Pipeline de vendas', 'Desenho do pipeline comercial com etapas, metas e automatismos.', 380, 'one_time', 'fixed', 'projeto'],
      ['Automação comercial', 'Tarefas, follow-ups e notificações automáticas para a equipa comercial.', 520, 'one_time', 'custom', 'projeto'],
      ['Integração com ferramentas externas', 'Ligação do CRM a e-mail, calendário, formulários e faturação.', 320, 'one_time', 'custom', 'integração'],
      ['Formação e acompanhamento', 'Sessões de formação da equipa e acompanhamento da adoção.', 60, 'one_time', 'fixed', 'hora'],
    ],
  },
  {
    name: 'Desenvolvimento Web',
    description: 'Websites, landing pages, lojas online e manutenção.',
    services: [
      ['Criação de websites institucionais', 'Website responsivo até 6 páginas, SEO base e formulário de contacto.', 1490, 'one_time', 'custom', 'website'],
      ['Landing pages', 'Página de conversão otimizada para campanhas.', 590, 'one_time', 'custom', 'página', 490],
      ['Lojas online (E-commerce)', 'Loja online com catálogo, pagamentos e gestão de encomendas.', 2900, 'one_time', 'custom', 'loja'],
      ['Websites profissionais', 'Website à medida com CMS, blog e integrações.', 2400, 'one_time', 'custom', 'website'],
      ['Páginas de captura', 'Página simples de captação de leads com integração de e-mail.', 350, 'one_time', 'fixed', 'página'],
      ['Páginas de vendas', 'Página de vendas longa com copy persuasivo e checkout.', 890, 'one_time', 'custom', 'página'],
      ['Redesign de websites', 'Renovação visual e técnica de website existente.', 1200, 'one_time', 'custom', 'website'],
      ['Manutenção de websites', 'Atualizações, cópias de segurança, segurança e pequenas alterações.', 79, 'monthly', 'fixed', 'mês'],
      ['Hospedagem e suporte', 'Alojamento gerido, SSL, e-mail e suporte técnico.', 29, 'monthly', 'fixed', 'mês'],
    ],
  },
  {
    name: 'Marketing Digital e Tráfego Pago',
    description: 'Campanhas pagas e estratégias de aquisição.',
    services: [
      ['Gestão de tráfego pago', 'Gestão integrada de campanhas em várias plataformas.', 550, 'monthly', 'custom', 'mês'],
      ['Facebook Ads', 'Gestão de campanhas no Facebook.', 350, 'monthly', 'custom', 'mês'],
      ['Instagram Ads', 'Gestão de campanhas no Instagram.', 350, 'monthly', 'custom', 'mês'],
      ['Google Ads', 'Campanhas de pesquisa, display e YouTube.', 450, 'monthly', 'custom', 'mês'],
      ['TikTok Ads', 'Campanhas de aquisição no TikTok.', 400, 'monthly', 'custom', 'mês'],
      ['Criação de campanhas', 'Estruturação, públicos e configuração inicial de campanhas.', 390, 'one_time', 'custom', 'campanha'],
      ['Gestão de campanhas', 'Acompanhamento diário, ajustes e relatórios.', 300, 'monthly', 'custom', 'mês'],
      ['Otimização de anúncios', 'Auditoria e otimização de campanhas existentes.', 290, 'one_time', 'fixed', 'auditoria'],
      ['Remarketing', 'Campanhas de reimpacto para visitantes e leads.', 220, 'monthly', 'custom', 'mês'],
      ['Estratégias de aquisição de clientes', 'Plano de aquisição multicanal com metas e orçamento.', 690, 'one_time', 'custom', 'plano'],
    ],
  },
  {
    name: 'Design e Branding',
    description: 'Identidade visual, logótipos e design gráfico.',
    services: [
      ['Criação de identidade visual', 'Logótipo, paleta, tipografia e manual de normas.', 1290, 'one_time', 'custom', 'projeto'],
      ['Criação de logótipos', 'Logótipo com 3 propostas e 2 revisões.', 390, 'one_time', 'fixed', 'logótipo', 349],
      ['Design para redes sociais', 'Pack de templates editáveis para redes sociais.', 290, 'one_time', 'custom', 'pack'],
      ['Banners publicitários', 'Banners em vários formatos para web e anúncios.', 45, 'one_time', 'fixed', 'banner'],
      ['Criativos para anúncios', 'Criativos estáticos e animados para campanhas.', 60, 'one_time', 'custom', 'criativo'],
      ['Design de apresentações', 'Apresentação comercial ou institucional.', 25, 'one_time', 'custom', 'diapositivo'],
      ['Branding empresarial', 'Estratégia de marca, posicionamento e tom de voz.', 1900, 'one_time', 'custom', 'projeto'],
    ],
  },
  {
    name: 'Redes Sociais e Conteúdo',
    description: 'Gestão de redes sociais, conteúdo e vídeo.',
    services: [
      ['Gestão de redes sociais', 'Gestão de 2 redes, 12 publicações/mês e interação com a comunidade.', 450, 'monthly', 'custom', 'mês'],
      ['Planeamento de conteúdo', 'Calendário editorial mensal.', 180, 'monthly', 'fixed', 'mês'],
      ['Criação de publicações', 'Design e texto de publicações.', 25, 'one_time', 'custom', 'publicação'],
      ['Copywriting', 'Textos persuasivos para web, anúncios e e-mail.', 0.12, 'one_time', 'custom', 'palavra'],
      ['Edição de vídeos', 'Edição profissional de vídeo até 3 minutos.', 120, 'one_time', 'custom', 'vídeo'],
      ['Criação de Reels', 'Reels com guião, edição e legendas.', 70, 'one_time', 'custom', 'reel'],
      ['Estratégia de conteúdo', 'Diagnóstico, pilares de conteúdo e plano trimestral.', 590, 'one_time', 'custom', 'plano'],
    ],
  },
  {
    name: 'Consultoria e Serviços Adicionais',
    description: 'Consultoria estratégica, auditorias e formação.',
    services: [
      ['Consultoria de marketing digital', 'Sessão estratégica com plano de ação.', 90, 'one_time', 'fixed', 'hora'],
      ['Estratégia de vendas', 'Definição de oferta, funil e processo de vendas.', 790, 'one_time', 'custom', 'projeto'],
      ['Consultoria comercial', 'Apoio à equipa comercial e melhoria de conversão.', 80, 'one_time', 'custom', 'hora'],
      ['Auditoria digital', 'Análise de website, redes sociais, SEO e campanhas.', 490, 'one_time', 'fixed', 'auditoria'],
      ['Consultoria de automação', 'Identificação de oportunidades de automação.', 90, 'one_time', 'fixed', 'hora'],
      ['Formação empresarial', 'Workshop prático para equipas (até 10 pessoas).', 650, 'one_time', 'custom', 'sessão'],
      ['Acompanhamento mensal', 'Reunião mensal de estratégia e análise de resultados.', 250, 'monthly', 'fixed', 'mês'],
    ],
  },
];

const DEMO_CLIENTS: Omit<Client, 'id' | 'createdAt' | 'updatedAt'>[] = [
  { company: 'Clínica Sorriso Atlântico (exemplo)', contact: 'Marta Fonseca', email: 'marta@sorrisoatlantico.example', phone: '+351 912 345 678', nif: '', address: 'Av. da Liberdade 45, Lisboa', website: 'sorrisoatlantico.example', notes: 'Interesse em automação de marcações via WhatsApp.' },
  { company: 'Padaria Trigo Dourado (exemplo)', contact: 'Rui Teixeira', email: 'rui@trigodourado.example', phone: '+351 913 222 111', nif: '', address: 'Rua Direita 12, Leiria', website: '', notes: '' },
  { company: 'Imobiliária Horizonte (exemplo)', contact: 'Sofia Almeida', email: 'sofia@horizonte-imo.example', phone: '+351 914 555 666', nif: '', address: 'Praça da República 3, Coimbra', website: 'horizonte-imo.example', notes: 'Prefere reuniões às sextas.' },
  { company: 'Ginásio Força Total (exemplo)', contact: 'Pedro Marques', email: 'pedro@forcatotal.example', phone: '+351 915 777 888', nif: '', address: 'Rua do Comércio 88, Porto', website: 'forcatotal.example', notes: '' },
  { company: 'Atelier Linho & Cor (exemplo)', contact: 'Inês Carvalho', email: 'ines@linhoecor.example', phone: '+351 916 999 000', nif: '', address: 'Rua das Flores 7, Braga', website: 'linhoecor.example', notes: 'Loja online em fase de planeamento.' },
  { company: 'TecnoFrio Climatização (exemplo)', contact: 'Carlos Duarte', email: 'carlos@tecnofrio.example', phone: '+351 917 123 987', nif: '', address: 'Zona Industrial, Lote 14, Marinha Grande', website: 'tecnofrio.example', notes: '' },
];

/** Gera o conjunto inicial de dados de demonstração (preços fictícios e editáveis). */
export function createSeedData(): AppData {
  const now = nowISO();
  const today = toDateInput();
  const year = new Date().getFullYear();

  const categories: Category[] = CATALOG.map((c, i) => ({
    id: uid('cat'),
    name: c.name,
    description: c.description,
    color: CATEGORY_COLORS[i % CATEGORY_COLORS.length],
    order: i,
    createdAt: now,
    updatedAt: now,
  }));

  const services: Service[] = CATALOG.flatMap((c, i) =>
    c.services.map(([name, description, price, billing, priceMode = 'custom', unit = 'un.', promo]) => ({
      id: uid('svc'),
      categoryId: categories[i].id,
      name,
      description,
      price,
      promoPrice: promo ?? null,
      billing,
      priceMode,
      unit,
      active: true,
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    })),
  );

  const clients: Client[] = DEMO_CLIENTS.map((c, i) => {
    const created = addDays(today, -170 + i * 22);
    return { ...c, id: uid('cli'), createdAt: `${created}T10:00:00.000Z`, updatedAt: `${created}T10:00:00.000Z` };
  });

  const byName = (name: string) => services.find((s) => s.name === name)!;
  const item = (name: string, quantity = 1, overrides: Partial<QuoteItem> = {}): QuoteItem => {
    const s = byName(name);
    return {
      id: uid('itm'),
      serviceId: s.id,
      categoryId: s.categoryId,
      name: s.name,
      description: s.description,
      unit: s.unit,
      unitPrice: s.promoPrice ?? s.price,
      quantity,
      discountType: 'percent',
      discountValue: 0,
      kind: s.billing === 'monthly' ? 'monthly' : 'one_time',
      locked: s.priceMode === 'fixed',
      ...overrides,
    };
  };

  type Plan = { client: number; daysAgo: number; status: QuoteStatus; title: string; items: QuoteItem[]; discount?: number };
  const plans: Plan[] = [
    { client: 0, daysAgo: 165, status: 'approved', title: 'Automação de marcações por WhatsApp', items: [item('Automação de WhatsApp'), item('Integrações com WhatsApp Business'), item('Atendimento automatizado')] },
    { client: 1, daysAgo: 150, status: 'rejected', title: 'Presença digital da padaria', items: [item('Criação de logótipos'), item('Gestão de redes sociais')] },
    { client: 2, daysAgo: 132, status: 'approved', title: 'Website e captação de leads imobiliários', items: [item('Websites profissionais'), item('Landing pages', 2), item('Google Ads'), item('Hospedagem e suporte')], discount: 10 },
    { client: 3, daysAgo: 118, status: 'approved', title: 'Campanhas de inscrição de sócios', items: [item('Facebook Ads'), item('Instagram Ads'), item('Criativos para anúncios', 8), item('Criação de Reels', 4, { kind: 'additional' })] },
    { client: 4, daysAgo: 101, status: 'expired', title: 'Loja online Linho & Cor', items: [item('Lojas online (E-commerce)'), item('Criação de identidade visual')] },
    { client: 5, daysAgo: 88, status: 'approved', title: 'Implementação de CRM comercial', items: [item('Implementação de CRM'), item('Pipeline de vendas'), item('Formação e acompanhamento', 6), item('Gestão de leads')] },
    { client: 0, daysAgo: 72, status: 'approved', title: 'Agente de IA para atendimento', items: [item('Automações com inteligência artificial'), item('Acompanhamento mensal')] },
    { client: 2, daysAgo: 60, status: 'rejected', title: 'Vídeos de imóveis', items: [item('Edição de vídeos', 10), item('Criação de Reels', 10)] },
    { client: 1, daysAgo: 24, status: 'sent', title: 'Site institucional e Google Ads', items: [item('Criação de websites institucionais'), item('Google Ads'), item('Manutenção de websites')], discount: 5 },
    { client: 3, daysAgo: 33, status: 'approved', title: 'Funil de vendas para planos anuais', items: [item('Funis de vendas automatizados'), item('Páginas de vendas'), item('Remarketing')] },
    { client: 4, daysAgo: 20, status: 'viewed', title: 'Loja online — proposta revista', items: [item('Lojas online (E-commerce)', 1, { discountType: 'percent', discountValue: 10 }), item('Instagram Ads'), item('Design para redes sociais')] },
    { client: 5, daysAgo: 12, status: 'sent', title: 'Automação de pedidos de assistência', items: [item('Automação de processos'), item('Chatbots inteligentes'), item('Integração com APIs', 10)] },
    { client: 2, daysAgo: 5, status: 'draft', title: 'Auditoria digital e estratégia', items: [item('Auditoria digital'), item('Estratégia de conteúdo')] },
    { client: 0, daysAgo: 2, status: 'draft', title: 'Redesign do website', items: [item('Redesign de websites'), item('Páginas de captura', 2)] },
  ];

  const settings: Settings = { ...DEFAULT_SETTINGS, numbering: { ...DEFAULT_SETTINGS.numbering } };

  const quotes: Quote[] = plans.map((p, idx) => {
    const c = clients[p.client];
    const issue = addDays(today, -p.daysAgo);
    const createdAt = `${issue}T09:30:00.000Z`;
    const history: Quote['history'] = [{ status: 'draft', at: createdAt }];
    const later = (d: number) => `${addDays(issue, d)}T15:00:00.000Z`;
    if (p.status !== 'draft') history.push({ status: 'sent', at: later(1) });
    if (['viewed', 'approved', 'rejected'].includes(p.status)) history.push({ status: 'viewed', at: later(2) });
    if (p.status === 'approved' || p.status === 'rejected') history.push({ status: p.status, at: later(6) });
    if (p.status === 'expired') history.push({ status: 'expired', at: later(31) });
    const number = `${settings.numbering.prefix}-${year}-${String(idx + 1).padStart(settings.numbering.padding, '0')}`;
    const snapshot = omit(c, ['id', 'createdAt', 'updatedAt']);
    return {
      id: uid('quo'),
      number,
      status: p.status,
      clientId: c.id,
      client: snapshot,
      title: p.title,
      items: p.items.map((i) => ({ ...i, id: uid('itm') })),
      fees: [],
      globalDiscountType: 'percent',
      globalDiscountValue: p.discount ?? 0,
      globalDiscountScope: 'one_time',
      vatEnabled: true,
      vatRate: settings.vatRate,
      monthlyDuration: 12,
      specialConditions: '',
      issueDate: issue,
      validUntil: addDays(issue, settings.defaultValidityDays),
      executionTime: settings.defaultExecutionTime,
      paymentTerms: settings.defaultPaymentTerms,
      installments: 2,
      projectDescription: settings.defaultIntro,
      benefits: [...settings.defaultBenefits],
      notes: '',
      terms: settings.defaultTerms,
      currency: settings.currency,
      market: 'PT',
      promotionId: null,
      promoMonthlyPct: 0,
      promoMonthlyMonths: 0,
      campaignId: null,
      history,
      createdAt,
      updatedAt: history[history.length - 1].at,
    };
  });
  const business = createBusinessSeed();

  // Orçamentos AllZap de demonstração (Portugal e Brasil)
  const plan = (name: string, market: 'PT' | 'BR') => business.plans.find((p) => p.name === name && p.market === market && p.productId === business.products[0].id)!;
  const planLines = (name: string, market: 'PT' | 'BR'): QuoteItem[] => {
    const p = plan(name, market);
    const vat = business.costs.markets[market].vatRate;
    const div = p.pricesIncludeTax && vat > 0 ? 1 + vat / 100 : 1;
    const r = (n: number) => Math.round((n / div) * 100) / 100;
    return [
      { id: uid('itm'), serviceId: null, planId: p.id, categoryId: null, name: `AllZap ${p.name} — configuração`, description: 'Reunião inicial, carregamento da informação, testes e formação básica.', unit: 'setup', unitPrice: r(p.setupPrice), quantity: 1, discountType: 'percent', discountValue: 0, kind: 'one_time', locked: true },
      { id: uid('itm'), serviceId: null, planId: p.id, categoryId: null, name: `AllZap ${p.name} — mensalidade`, description: p.features.join(' · '), unit: 'mês', unitPrice: r(p.monthlyPrice), quantity: 1, discountType: 'percent', discountValue: 0, kind: 'monthly', locked: true },
    ];
  };
  const extra: { client: number; daysAgo: number; status: QuoteStatus; plan: [string, 'PT' | 'BR']; title: string }[] = [
    { client: 3, daysAgo: 40, status: 'approved', plan: ['Pro', 'PT'], title: 'AllZap Pro — atendimento e marcações' },
    { client: 1, daysAgo: 26, status: 'approved', plan: ['Essencial', 'BR'], title: 'AllZap Essencial — Brasil' },
    { client: 2, daysAgo: 8, status: 'sent', plan: ['Pro', 'BR'], title: 'AllZap Pro — Brasil' },
  ];
  extra.forEach((e, i) => {
    const c = clients[e.client];
    const issue = addDays(today, -e.daysAgo);
    const market = e.plan[1];
    const ms = business.costs.markets[market];
    const createdAt = `${issue}T10:00:00.000Z`;
    const history: Quote['history'] = [{ status: 'draft', at: createdAt }, { status: 'sent', at: `${addDays(issue, 1)}T11:00:00.000Z` }];
    if (e.status === 'approved') history.push({ status: 'approved', at: `${addDays(issue, 4)}T15:00:00.000Z` });
    quotes.unshift({
      id: uid('quo'),
      number: `${settings.numbering.prefix}-${year}-${String(plans.length + i + 1).padStart(settings.numbering.padding, '0')}`,
      status: e.status,
      clientId: c.id,
      client: omit(c, ['id', 'createdAt', 'updatedAt']),
      title: e.title,
      items: planLines(e.plan[0], market),
      fees: [],
      globalDiscountType: 'percent',
      globalDiscountValue: 0,
      globalDiscountScope: 'one_time',
      vatEnabled: ms.vatRate > 0,
      vatRate: ms.vatRate,
      monthlyDuration: 12,
      specialConditions: '',
      issueDate: issue,
      validUntil: addDays(issue, 15),
      executionTime: 'Prazo combinado na reunião inicial',
      paymentTerms: 'Configuração e 1.ª mensalidade no checkout (Stripe). Mensalidade fixa, sem fidelização.',
      installments: 1,
      projectDescription: 'Agente de IA para WhatsApp que atende 24h, responde às perguntas repetidas, qualifica contactos e marca horários na agenda.',
      benefits: ['Configuração feita pela nossa equipa', 'Preço fixo, sem custos por atendente', market === 'PT' ? 'Garantia de 14 dias' : 'Garantia de 7 dias'],
      notes: '',
      terms: settings.defaultTerms,
      currency: ms.currency,
      market,
      promotionId: null,
      promoMonthlyPct: 0,
      promoMonthlyMonths: 0,
      campaignId: null,
      history,
      createdAt,
      updatedAt: history[history.length - 1].at,
    });
  });
  settings.numbering.nextNumber = quotes.length + 1;

  return { version: DATA_VERSION, categories, services, clients, quotes, settings, ...business };
}

/** Dados vazios (após "limpar tudo"), mantendo as configurações por omissão. */
export function createEmptyData(): AppData {
  return {
    version: DATA_VERSION,
    categories: [],
    services: [],
    clients: [],
    quotes: [],
    settings: { ...DEFAULT_SETTINGS, numbering: { ...DEFAULT_SETTINGS.numbering } },
    products: [],
    plans: [],
    costs: defaultCostSettings(),
    promotions: [],
    campaigns: [],
  };
}
