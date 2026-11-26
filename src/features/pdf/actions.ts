import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import type { Category, Settings } from '@/types';
import type { QuoteDraft } from '@/store/appStore';
import { QuoteDocument } from '@/components/quote/QuoteDocument';
import { calculateTotals } from '@/lib/calculations';
import { downloadBlob, formatCurrency, formatDate } from '@/lib/utils';
import { toast } from '@/store/toast';
import { generateQuotePdf, pdfFileName } from './generatePdf';

type DocQuote = QuoteDraft & { number?: string };

export async function downloadQuotePdf(quote: DocQuote, settings: Settings, categories: Category[]) {
  const blob = await toast.promise(generateQuotePdf(quote, settings, categories), {
    loading: 'A gerar PDF…',
    success: 'PDF gerado e descarregado',
    error: 'Não foi possível gerar o PDF',
  });
  downloadBlob(blob, pdfFileName(quote));
  return blob;
}

/** Imprime o documento (o diálogo do navegador permite também "Guardar como PDF" vetorial). */
export async function printQuote(quote: DocQuote, settings: Settings, categories: Category[]) {
  const host = document.createElement('div');
  host.id = 'print-root';
  document.body.appendChild(host);
  const root = createRoot(host);
  flushSync(() => root.render(createElement(QuoteDocument, { quote, settings, categories })));
  const imgs = [...host.querySelectorAll('img')];
  await Promise.all(imgs.map((i) => (i.complete ? null : i.decode().catch(() => null))));
  const cleanup = () => {
    root.unmount();
    host.remove();
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  const prevTitle = document.title;
  document.title = pdfFileName(quote).replace(/\.pdf$/, '');
  window.print();
  document.title = prevTitle;
  // Alguns navegadores não disparam afterprint de forma fiável.
  setTimeout(() => host.isConnected && cleanup(), 60_000);
}

export function quoteSummaryText(quote: DocQuote, settings: Settings): string {
  const t = calculateTotals(quote);
  const cur = quote.currency || settings.currency;
  const lines = [
    `Olá ${quote.client.contact || ''}`.trim() + ',',
    '',
    `Segue a nossa proposta ${quote.number ?? ''} — ${quote.title || 'serviços digitais'}.`,
    '',
    `• Investimento inicial: ${formatCurrency(t.initialTotal, cur)}`,
    t.monthlyTotal > 0 ? `• Mensalidade: ${formatCurrency(t.monthlyTotal, cur)}/mês` : null,
    t.promoSaving > 0 ? `• Promoção: ${formatCurrency(t.monthlyTotal - t.promoMonthlyDiscount, cur)}/mês nos ${t.promoMonths} primeiros meses` : null,
    `• Investimento total: ${formatCurrency(t.grandTotal, cur)}${t.monthlyTotal > 0 ? ` (inclui ${quote.monthlyDuration} meses)` : ''}`,
    `• Válida até ${formatDate(quote.validUntil)}`,
    '',
    'Fico ao dispor para qualquer esclarecimento.',
    '',
    settings.userName && settings.userName !== 'Administrador' ? settings.userName : settings.companyName,
    [settings.phone, settings.email].filter(Boolean).join(' · '),
  ];
  return lines.filter((l) => l !== null).join('\n');
}

export type ShareChannel = 'native' | 'email' | 'whatsapp' | 'copy';

export async function shareQuote(channel: ShareChannel, quote: DocQuote, settings: Settings, categories: Category[]): Promise<boolean> {
  const text = quoteSummaryText(quote, settings);
  const subject = `Proposta ${quote.number ?? ''} — ${settings.companyName}`;
  switch (channel) {
    case 'native': {
      const blob = await toast.promise(generateQuotePdf(quote, settings, categories), { loading: 'A preparar PDF para partilha…', success: 'PDF pronto' });
      const file = new File([blob], pdfFileName(quote), { type: 'application/pdf' });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: subject, text });
          return true;
        } catch (e) {
          if ((e as Error).name === 'AbortError') return false;
        }
      }
      downloadBlob(blob, file.name);
      toast.info('Partilha nativa indisponível neste navegador', 'O PDF foi descarregado para anexar manualmente.');
      return false;
    }
    case 'email': {
      const to = quote.client.email ?? '';
      window.location.href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text + '\n\n(Proposta em PDF em anexo)')}`;
      toast.info('A abrir o cliente de e-mail', 'Anexe o PDF descarregado antes de enviar.');
      return true;
    }
    case 'whatsapp': {
      const phone = (quote.client.phone || '').replace(/[^\d]/g, '');
      window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
      return true;
    }
    case 'copy': {
      try {
        await navigator.clipboard.writeText(text);
        toast.success('Resumo copiado para a área de transferência');
        return true;
      } catch {
        toast.error('Não foi possível copiar', 'O navegador bloqueou o acesso à área de transferência.');
        return false;
      }
    }
  }
}
