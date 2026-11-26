import { useEffect, type ReactNode } from 'react';
import { matchPath, useLocation } from '@/router/router';
import { useAppData, useLoadStatus } from '@/store/appStore';
import { AppLayout } from '@/components/layout/AppLayout';
import { ConfirmHost, Toaster } from '@/components/ui/feedback';
import { Card, EmptyState, Skeleton } from '@/components/ui/card';
import { Link } from '@/router/router';
import { buttonVariants } from '@/components/ui/button';
import { IconWarning } from '@/components/icons';
import Dashboard from '@/pages/Dashboard';
import Quotes from '@/pages/Quotes';
import QuoteEditor from '@/pages/QuoteEditor';
import QuoteView from '@/pages/QuoteView';
import Clients, { ClientDetail } from '@/pages/Clients';
import Catalog from '@/pages/Catalog';
import Reports from '@/pages/Reports';
import Settings from '@/pages/Settings';
import Products from '@/pages/Products';
import Promotions from '@/pages/Promotions';
import Marketing, { CampaignDetail } from '@/pages/Marketing';

const TITLES: [string, string][] = [
  ['/orcamentos/novo', 'Novo orçamento'],
  ['/orcamentos', 'Orçamentos'],
  ['/clientes', 'Clientes'],
  ['/servicos', 'Serviços da agência'],
  ['/produtos', 'Produtos e margens'],
  ['/promocoes', 'Promoções'],
  ['/marketing', 'Marketing'],
  ['/relatorios', 'Relatórios'],
  ['/configuracoes', 'Configurações'],
];

function resolve(path: string): ReactNode {
  if (path === '/') return <Dashboard />;
  if (path === '/orcamentos') return <Quotes />;
  if (path === '/orcamentos/novo') return <QuoteEditor />;
  let m = matchPath('/orcamentos/:id/editar', path);
  if (m) return <QuoteEditor id={m.id} />;
  m = matchPath('/orcamentos/:id', path);
  if (m) return <QuoteView id={m.id} />;
  if (path === '/clientes') return <Clients />;
  m = matchPath('/clientes/:id', path);
  if (m) return <ClientDetail id={m.id} />;
  if (path === '/servicos') return <Catalog />;
  if (path === '/produtos') return <Products />;
  if (path === '/promocoes') return <Promotions />;
  if (path === '/marketing') return <Marketing />;
  m = matchPath('/marketing/:id', path);
  if (m) return <CampaignDetail id={m.id} />;
  if (path === '/relatorios') return <Reports />;
  if (path === '/configuracoes') return <Settings />;
  return (
    <Card>
      <EmptyState
        title="Página não encontrada"
        description="O endereço não corresponde a nenhuma página."
        action={
          <Link to="/" className={buttonVariants()}>
            Ir para o dashboard
          </Link>
        }
      />
    </Card>
  );
}

export default function App() {
  const { path, query } = useLocation();
  const status = useLoadStatus();
  const brand = useAppData((d) => d.settings.primaryColor);
  const company = useAppData((d) => d.settings.companyName);

  useEffect(() => {
    document.documentElement.style.setProperty('--brand', /^#[0-9a-f]{3,8}$/i.test(brand) ? brand : '#4f46e5');
  }, [brand]);

  useEffect(() => {
    const t = TITLES.find(([p]) => path === p || path.startsWith(`${p}/`))?.[1] ?? 'Dashboard';
    document.title = `${t} · ${company}`;
  }, [path, company]);

  if (status.status === 'loading') {
    return (
      <div className="grid min-h-dvh place-items-center bg-canvas">
        <div className="w-72 space-y-3">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      </div>
    );
  }

  return (
    <>
      <AppLayout>
        {status.status === 'error' && (
          <div className="mb-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-[13px] text-amber-900">
            <IconWarning className="mt-0.5 size-4 shrink-0" />
            <p>
              Não foi possível ler os dados guardados ({status.error}). Foram carregados dados de demonstração. Verifique se o navegador permite armazenamento local.
            </p>
          </div>
        )}
        <div key={`${path}?${query.toString()}`} className="animate-page-in">
          {resolve(path)}
        </div>
      </AppLayout>
      <Toaster />
      <ConfirmHost />
    </>
  );
}
