# Sistema de Orçamentos, Margens e Marketing — Projetideias / AllZap

Aplicação web para criar, gerir e apresentar propostas comerciais. Funciona **100% no navegador**, sem backend nem base de dados externa: os dados ficam em **LocalStorage** e o logótipo e os backups em **IndexedDB**.

## Como abrir

### Opção 1: versão pronta, sem instalar nada
Abra `app-pronta/index.html` com duplo clique (Chrome, Edge ou Firefox). É um único ficheiro com tudo incluído.
Os dados ficam guardados no navegador onde o abriu.

### Opção 2: projeto de desenvolvimento (React + Vite)
Requer Node.js 20+.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # gera a pasta dist/ pronta para alojar (Netlify, Vercel, etc.)
npm run typecheck  # verificação TypeScript
```

> Os dados estão associados ao endereço onde a app corre. Os dados do `localhost:5173` não aparecem na versão `app-pronta` (e vice-versa). Para passar dados de um lado para o outro, use **Configurações → Dados e backup → Exportar/Importar JSON**.

## Novidades v2: produtos, margens, promoções e marketing

- **Produtos e margens** (`/produtos`): AllZap Portugal (39/79/149 €/mês, IVA incluído) e Brasil (R$ 197/397/749/mês), com os preços públicos dos sites; CRM de Recrutamento (preço por definir); exemplo de revenda.
  - Custos por plano: IA por 1.000 mensagens × utilização, servidor/instância, horas de suporte e de setup, outros custos e custo do fornecedor (revenda).
  - Taxas por mercado: IVA, impostos sobre a faturação, Stripe (% + fixo + conversão de moeda) e custo da hora da equipa.
  - Câmbio EUR→BRL para consolidar Portugal e Brasil. Custos fixos mensais.
  - **Simulador de lucro**: clientes por plano → MRR, margem de contribuição, lucro mensal e ponto de equilíbrio.
- **Promoções** (`/promocoes`): contagem decrescente para a Black Friday e a Cyber Monday. Desconto no setup, desconto nas primeiras N mensalidades, bónus, cupão e vagas. Antes de publicar, mostra o lucro do 1.º ano por cliente, o impacto face ao preço normal, o mês de payback e alertas de prejuízo. Gera o texto de divulgação (PT-PT ou PT-BR) e cria orçamentos já com a promoção aplicada.
- **Marketing** (`/marketing`): campanhas de Meta, Google e TikTok Ads, influenciadores, e-mail, etc.
  - **Objetivo**: investimento, CPL, conversão, ticket, horizonte (LTV), margem → leads, vendas, receita, ROAS, ROI, CAC e vendas para pagar a campanha.
  - **Real**: investimento, leads e vendas registados + **orçamentos aprovados ligados à campanha** (somados automaticamente). Comparação objetivo vs. real.
  - Calculadora rápida com o **CAC máximo aceitável** por plano.
- **Orçamentos multi-mercado**: escolha Portugal (€ com IVA) ou Brasil (R$), adicione planos (setup + mensalidade), aplique uma promoção e indique a campanha de origem. Os KPIs do dashboard são convertidos para a moeda base.

> Os custos de IA, servidor e horas vêm como **estimativas** e estão assinalados no sistema. Substitua-os pelos valores das suas faturas em *Produtos e margens → Custos*. As taxas do Stripe usadas são as tarifas públicas para contas em Portugal (novembro 2026). Os impostos não constituem aconselhamento fiscal.

## Funcionalidades

- **Dashboard**: KPIs (criados, enviados, aprovados, pendentes, recusados, valor orçamentado e aprovado, taxa de conversão), gráficos (evolução, vendas por categoria, estados, desempenho mensal), atividade recente e propostas a acompanhar. Tudo é calculado a partir dos dados reais.
- **Criador de orçamentos em 5 passos**: cliente, serviços, configuração comercial, condições e pré-visualização. Inclui validação em cada passo, cálculos em tempo real e aviso ao sair com alterações por guardar.
  - Descontos por linha (% ou valor), desconto global (inicial, mensalidade ou ambos), IVA configurável, taxas adicionais pontuais ou mensais, prestações e duração das mensalidades.
  - Separação entre **investimento inicial**, **mensalidade**, **serviços adicionais** e **investimento total**.
- **PDF profissional**: paginação A4 que não corta blocos de texto, número de página, logótipo, cores da marca e espaço para assinatura. Também é possível **imprimir** ou usar "Guardar como PDF" no diálogo do navegador (PDF vetorial).
- **Partilha**: partilha nativa do PDF (telemóvel), e-mail com resumo, WhatsApp (wa.me) e copiar resumo.
- **Gestão de orçamentos**: pesquisa, filtros por estado e por data, ordenação por data, valor ou cliente, paginação, duplicação, edição, alteração de estado e eliminação com confirmação. Os orçamentos enviados expiram automaticamente quando a validade termina.
- **Clientes**: criar, editar, eliminar, pesquisar e filtrar. Ficha com histórico, valores orçamentados e contratados, e botão "Novo orçamento" com os dados já preenchidos.
- **Catálogo**: categorias e serviços editáveis, preço padrão e promocional, cobrança mensal ou única, preço fixo ou personalizável, ativar/desativar e duplicar. Os 56 serviços iniciais são **exemplos com preços fictícios** e estão marcados como tal.
- **Relatórios**: períodos predefinidos ou personalizados, tabela mensal, estados, categorias, melhores clientes e exportação CSV (abre no Excel).
- **Configurações**: dados da empresa, logótipo, cores, moeda (EUR por omissão), IVA, textos padrão, termos, numeração automática (`ORC-2026-0001`) e perfil.
- **Dados**: exportar e importar JSON (com validação), backups no navegador com restauro, repor os dados de demonstração e limpar tudo (com confirmação escrita).
- **Pesquisa global** (`Ctrl+K` ou `/`), atalho `N` para um novo orçamento, notificações derivadas dos dados (propostas a expirar, aprovações, rascunhos esquecidos) e toasts de sucesso e erro.
- **Responsivo**: sidebar no desktop; no mobile, barra de navegação inferior, cartões em vez de tabelas e barra de totais fixa no criador.

## Arquitetura

```
src/
  types/            Modelo de domínio (Quote, Client, Service, Category, Settings)
  lib/              calculations (motor financeiro), analytics, validation, utils, quoteFactory
  services/storage/ StorageAdapter (contrato) + LocalStorageAdapter + IndexedDB (logótipo, backups)
  store/            Estado global (useSyncExternalStore), ações, toasts, confirmações
  router/           Router por hash (funciona em alojamento estático e em file://)
  components/       ui/ (componentes ao estilo shadcn), layout/, charts/ (SVG), quote/ (documento A4)
  features/pdf/     Geração de PDF (html-to-image + pdf-lib), impressão e partilha
  pages/            Dashboard, editor (5 passos), orçamentos, clientes, catálogo, relatórios, configurações
```

### Migrar para uma API real no futuro
A interface e o store usam apenas o contrato `StorageAdapter` (`src/services/storage/StorageAdapter.ts`). Para usar um backend:

1. Crie `ApiStorageAdapter implements StorageAdapter` com `fetch()` para `load`, `save` e `clear`.
2. Troque a linha em `src/services/storage/index.ts`.

Todas as entidades usam IDs em texto e datas ISO, por isso já estão prontas para serializar em JSON.

## Limitações (sem backend)

- Os dados ficam só no navegador e dispositivo onde a app é usada. Faça exportações regulares.
- O estado **Visualizado** é marcado manualmente, porque não é possível saber se o cliente abriu a proposta sem um servidor.
- O e-mail e o WhatsApp abrem a aplicação respetiva com o resumo da proposta. O PDF tem de ser anexado manualmente (é descarregado automaticamente na opção "Partilhar PDF" quando a partilha nativa não está disponível).

## Stack

React 19, TypeScript, Vite, Tailwind CSS v4, componentes ao estilo shadcn/ui (class-variance-authority + tailwind-merge), ícones Lucide (via `react-icons/lu`), gráficos SVG próprios e PDF com `html-to-image` + `pdf-lib`.
