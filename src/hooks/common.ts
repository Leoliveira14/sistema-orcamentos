import { useEffect, useMemo, useState } from 'react';
import { useAppData } from '@/store/appStore';
import { withTotals } from '@/lib/analytics';

export function useDebounced<T>(value: T, delay = 200): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}

export function useMediaQuery(query: string): boolean {
  const [m, setM] = useState(() => (typeof window !== 'undefined' ? window.matchMedia(query).matches : false));
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setM(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return m;
}

/** Orçamentos com totais calculados (memoizados por referência). */
export function useQuotesWithTotals() {
  const quotes = useAppData((d) => d.quotes);
  return useMemo(() => quotes.map(withTotals), [quotes]);
}

export function useCurrency() {
  return useAppData((d) => d.settings.currency);
}

/** Paginação simples em memória. */
export function usePagination<T>(items: T[], pageSize: number, resetKey: unknown) {
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [resetKey]);
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const slice = useMemo(() => items.slice((safePage - 1) * pageSize, safePage * pageSize), [items, safePage, pageSize]);
  return { page: safePage, setPage, pageCount, slice, total: items.length, pageSize };
}
