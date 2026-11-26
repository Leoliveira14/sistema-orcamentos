import { useState } from 'react';
import type { Quote, QuoteStatus } from '@/types';
import { appStore, deleteQuote, duplicateQuote, setQuoteStatus, useAppData } from '@/store/appStore';
import { confirmDialog } from '@/store/confirm';
import { toast } from '@/store/toast';
import { navigate } from '@/router/router';
import { downloadQuotePdf, printQuote, shareQuote } from '@/features/pdf/actions';
import { STATUS_META, STATUS_ORDER } from '@/lib/status';
import { Dropdown, type MenuItem } from '../ui/dropdown';
import { Button } from '../ui/button';
import { IconCheck, IconCopy, IconDownload, IconEye, IconFileDown, IconLink, IconMail, IconMore, IconPencil, IconPrinter, IconShare, IconTrash, IconWhatsApp } from '../icons';

export async function confirmDeleteQuote(q: Pick<Quote, 'id' | 'number' | 'client'>, after?: () => void) {
  const ok = await confirmDialog({
    title: `Eliminar ${q.number}?`,
    description: `O orçamento para ${q.client.company} será eliminado permanentemente. Esta ação não pode ser anulada.`,
    confirmLabel: 'Eliminar',
    variant: 'destructive',
  });
  if (!ok) return false;
  deleteQuote(q.id);
  toast.success('Orçamento eliminado', q.number);
  after?.();
  return true;
}

export function duplicateAndOpen(id: string) {
  const copy = duplicateQuote(id);
  if (copy) {
    toast.success('Orçamento duplicado', `Criado ${copy.number} como rascunho.`);
    void navigate(`/orcamentos/${copy.id}/editar`, { force: true });
  }
}

export function changeStatus(q: Quote, status: QuoteStatus) {
  setQuoteStatus(q.id, status);
  toast.success(`Estado alterado para “${STATUS_META[status].label}”`, q.number);
}

export function statusMenuItems(q: Quote): MenuItem[] {
  return STATUS_ORDER.map((s) => ({
    label: STATUS_META[s].label,
    icon: q.status === s ? <IconCheck /> : <span className={`ml-1 block size-2 rounded-full ${STATUS_META[s].dot}`} />,
    disabled: q.status === s,
    onSelect: () => changeStatus(q, s),
  }));
}

export function shareMenuItems(q: Quote): MenuItem[] {
  const ctx = () => [appStore.get().settings, appStore.get().categories] as const;
  return [
    { label: 'Partilhar PDF…', icon: <IconShare />, onSelect: () => shareQuote('native', q, ...ctx()) },
    { label: 'Enviar por e-mail', icon: <IconMail />, onSelect: () => shareQuote('email', q, ...ctx()) },
    { label: 'Enviar por WhatsApp', icon: <IconWhatsApp />, onSelect: () => shareQuote('whatsapp', q, ...ctx()) },
    { label: 'Copiar resumo', icon: <IconLink />, onSelect: () => shareQuote('copy', q, ...ctx()) },
  ];
}

/** Barra de ações de um orçamento guardado. */
export function QuoteActionBar({ quote, showEdit = true, compactOnMobile = true }: { quote: Quote; showEdit?: boolean; compactOnMobile?: boolean }) {
  const [busy, setBusy] = useState(false);
  const settings = useAppData((d) => d.settings);
  const categories = useAppData((d) => d.categories);

  const pdf = async () => {
    setBusy(true);
    try {
      await downloadQuotePdf(quote, settings, categories);
    } catch {
      /* toast já mostrado */
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Dropdown
        width={200}
        items={statusMenuItems(quote)}
        trigger={(p) => (
          <Button {...p} variant="secondary">
            <span className={`size-2 rounded-full ${STATUS_META[quote.status].dot}`} />
            {STATUS_META[quote.status].label}
          </Button>
        )}
      />
      {showEdit && (
        <Button variant="secondary" onClick={() => navigate(`/orcamentos/${quote.id}/editar`)}>
          <IconPencil /> <span className={compactOnMobile ? 'hidden sm:inline' : ''}>Editar</span>
        </Button>
      )}
      <Button variant="secondary" onClick={() => printQuote(quote, settings, categories)} className="hidden sm:inline-flex">
        <IconPrinter /> Imprimir
      </Button>
      <Dropdown width={220} items={shareMenuItems(quote)} trigger={(p) => (
        <Button {...p} variant="secondary">
          <IconShare /> <span className={compactOnMobile ? 'hidden sm:inline' : ''}>Partilhar</span>
        </Button>
      )} />
      <Button onClick={pdf} loading={busy}>
        {!busy && <IconFileDown />} Gerar PDF
      </Button>
      <Dropdown
        width={210}
        items={[
          { label: 'Ver documento', icon: <IconEye />, onSelect: () => navigate(`/orcamentos/${quote.id}`) },
          { label: 'Duplicar', icon: <IconCopy />, onSelect: () => duplicateAndOpen(quote.id) },
          { label: 'Imprimir', icon: <IconPrinter />, onSelect: () => printQuote(quote, settings, categories) },
          { label: 'Descarregar PDF', icon: <IconDownload />, onSelect: pdf },
          { separator: true, label: '' },
          { label: 'Eliminar', icon: <IconTrash />, destructive: true, onSelect: () => confirmDeleteQuote(quote, () => navigate('/orcamentos', { force: true })) },
        ]}
        trigger={(p) => (
          <Button {...p} variant="ghost" size="icon" aria-label="Mais ações">
            <IconMore />
          </Button>
        )}
      />
    </div>
  );
}
