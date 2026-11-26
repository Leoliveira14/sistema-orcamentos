import { useEffect, useRef, useState } from 'react';
import type { Category, Settings } from '@/types';
import type { QuoteDraft } from '@/store/appStore';
import { A4_WIDTH, QuoteDocument } from './QuoteDocument';

/** Mostra o documento A4 à escala do contentor (mobile incluído), sem alterar o layout real. */
export function ScaledDocument({ quote, settings, categories }: { quote: QuoteDraft & { number?: string }; settings: Settings; categories: Category[] }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    const update = () => {
      const s = Math.min(1, o.clientWidth / A4_WIDTH);
      setScale(s);
      setHeight(i.offsetHeight * s);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(o);
    ro.observe(i);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={outer} className="w-full">
      <div className="mx-auto overflow-hidden rounded-lg bg-white shadow-[0_1px_3px_rgba(15,23,42,0.08),0_12px_40px_-12px_rgba(15,23,42,0.18)] ring-1 ring-slate-200/70" style={{ width: A4_WIDTH * scale, height: height || undefined }}>
        <div ref={inner} style={{ width: A4_WIDTH, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
          <QuoteDocument quote={quote} settings={settings} categories={categories} />
        </div>
      </div>
    </div>
  );
}
