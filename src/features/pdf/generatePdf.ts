import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { toCanvas } from 'html-to-image';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { Category, Settings } from '@/types';
import type { QuoteDraft } from '@/store/appStore';
import { A4_HEIGHT, A4_WIDTH, QuoteDocument } from '@/components/quote/QuoteDocument';
import { slugify } from '@/lib/utils';

type DocQuote = QuoteDraft & { number?: string };

const SCALE = 2; // nitidez (2× = ~192 dpi)
const TOP_MARGIN = 44; // margem superior das páginas 2+
const BOTTOM_MARGIN = 40; // espaço do rodapé com nº de página

async function waitForAssets(root: HTMLElement) {
  const imgs = [...root.querySelectorAll('img')];
  await Promise.all(imgs.map((img) => (img.complete ? Promise.resolve() : img.decode().catch(() => undefined))));
  if (document.fonts?.ready) await document.fonts.ready;
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
}

/** Monta o documento fora do ecrã, executa `fn` e desmonta. */
async function withRenderedDocument<T>(quote: DocQuote, settings: Settings, categories: Category[], fn: (el: HTMLElement) => Promise<T>): Promise<T> {
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  Object.assign(host.style, { position: 'fixed', left: '-12000px', top: '0', width: `${A4_WIDTH}px`, background: '#fff', zIndex: '-1' });
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    flushSync(() => root.render(createElement(QuoteDocument, { quote, settings, categories })));
    const el = host.firstElementChild as HTMLElement;
    await waitForAssets(el);
    return await fn(el);
  } finally {
    root.unmount();
    host.remove();
  }
}

/** Posições (px CSS) dos limites dos blocos indivisíveis, relativas ao topo do documento. */
function measureBlocks(el: HTMLElement): { top: number; bottom: number }[] {
  const top = el.getBoundingClientRect().top;
  return [...el.querySelectorAll<HTMLElement>('[data-pdf-block]')].map((b) => {
    const r = b.getBoundingClientRect();
    return { top: r.top - top, bottom: r.bottom - top };
  });
}

/**
 * Calcula as quebras de página sem cortar texto.
 * 1) candidatos = limites dos blocos indivisíveis (DOM);
 * 2) cada candidato é "encaixado" numa linha totalmente em branco da imagem renderizada,
 *    o que elimina pequenas diferenças entre o layout do DOM e o da imagem.
 */
function computeBreaks(canvas: HTMLCanvasElement, blocks: { top: number; bottom: number }[], totalHeight: number): number[] {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const W = canvas.width;
  const data = ctx.getImageData(0, 0, W, canvas.height).data;
  const blankCache = new Map<number, boolean>();
  const rowBlank = (py: number) => {
    let v = blankCache.get(py);
    if (v !== undefined) return v;
    v = true;
    const off = py * W * 4;
    for (let x = 0; x < W; x += 2) {
      const i = off + x * 4;
      if (data[i] < 246 || data[i + 1] < 246 || data[i + 2] < 246) {
        v = false;
        break;
      }
    }
    blankCache.set(py, v);
    return v;
  };
  /** Linha em branco (2 px CSS consecutivos) mais próxima de y, dentro de [y-before, y+after]. */
  const snap = (y: number, before: number, after: number): number | null => {
    for (let d = 0; d <= Math.max(before, after); d += 0.5) {
      for (const cand of [y + d, y - d]) {
        if (cand < y - before || cand > y + after) continue;
        const py = Math.round(cand * SCALE);
        if (py <= 0 || py + SCALE * 2 >= canvas.height) continue;
        let ok = true;
        for (let k = -SCALE; k <= SCALE; k++) if (!rowBlank(py + k)) ok = false;
        if (ok) return cand;
      }
    }
    return null;
  };

  const breaks: number[] = [];
  let start = 0;
  let first = true;
  while (start < totalHeight - 1) {
    const usable = (first ? A4_HEIGHT : A4_HEIGHT - TOP_MARGIN) - BOTTOM_MARGIN;
    const limit = start + usable;
    if (limit >= totalHeight) break;
    const candidates = [...new Set(blocks.flatMap((b) => [b.top, b.bottom]))].filter((y) => y > start + 120 && y <= limit).sort((a, b) => b - a);
    let cut: number | null = null;
    for (const c of candidates) {
      const s = snap(c, 4, Math.min(16, limit - c));
      if (s !== null && s <= limit) {
        cut = s;
        break;
      }
    }
    if (cut === null) {
      // sem limite de bloco utilizável: procura qualquer faixa em branco acima do limite
      for (let y = limit; y > start + 120; y -= 1) {
        if (snap(y, 0, 0) !== null) {
          cut = y;
          break;
        }
      }
    }
    cut ??= limit; // conteúdo maior que uma página → corte forçado
    breaks.push(cut);
    start = cut;
    first = false;
  }
  return breaks;
}

export async function generateQuotePdf(quote: DocQuote, settings: Settings, categories: Category[]): Promise<Blob> {
  return withRenderedDocument(quote, settings, categories, async (el) => {
    const blocks = measureBlocks(el);
    const totalHeight = el.scrollHeight;
    const canvas = await toCanvas(el, { pixelRatio: SCALE, backgroundColor: '#ffffff', width: A4_WIDTH, height: totalHeight, cacheBust: true });
    const breaks = computeBreaks(canvas, blocks, totalHeight);

    const pdf = await PDFDocument.create();
    pdf.setTitle(`Proposta ${quote.number ?? ''} — ${quote.client.company}`.trim());
    pdf.setAuthor(settings.companyName);
    pdf.setSubject(quote.title || 'Proposta comercial');
    pdf.setCreator('Sistema de Orçamentos');
    pdf.setCreationDate(new Date());
    const font = await pdf.embedFont(StandardFonts.Helvetica);

    const pageW = 595.28;
    const pageH = 841.89;
    const ptPerPx = pageW / A4_WIDTH;
    const ranges: [number, number][] = [];
    let s = 0;
    for (const b of breaks) {
      ranges.push([s, b]);
      s = b;
    }
    ranges.push([s, totalHeight]);

    for (let i = 0; i < ranges.length; i++) {
      const [from, to] = ranges[i];
      const h = Math.max(1, to - from);
      const slice = document.createElement('canvas');
      slice.width = A4_WIDTH * SCALE;
      slice.height = Math.ceil(h * SCALE);
      const ctx = slice.getContext('2d')!;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, slice.width, slice.height);
      ctx.drawImage(canvas, 0, Math.floor(from * SCALE), slice.width, slice.height, 0, 0, slice.width, slice.height);
      const jpg = await pdf.embedJpg(slice.toDataURL('image/jpeg', 0.93));
      const page = pdf.addPage([pageW, pageH]);
      const offsetTop = i === 0 ? 0 : TOP_MARGIN;
      const drawH = h * ptPerPx;
      page.drawImage(jpg, { x: 0, y: pageH - offsetTop * ptPerPx - drawH, width: pageW, height: drawH });
      if (ranges.length > 1) {
        const label = `Página ${i + 1} de ${ranges.length}`;
        const size = 7.5;
        page.drawText(label, { x: pageW - 42 - font.widthOfTextAtSize(label, size), y: 18, size, font, color: rgb(0.6, 0.62, 0.66) });
        if (i > 0) {
          const head = `${settings.companyName} · ${quote.number ?? 'Rascunho'}`;
          page.drawText(head, { x: 42, y: pageH - 24, size, font, color: rgb(0.6, 0.62, 0.66) });
        }
      }
    }
    const bytes = await pdf.save();
    return new Blob([bytes as BlobPart], { type: 'application/pdf' });
  });
}

export function pdfFileName(quote: DocQuote): string {
  const client = slugify(quote.client.company || 'cliente').slice(0, 40);
  return `Proposta-${quote.number ?? 'rascunho'}-${client}.pdf`;
}
