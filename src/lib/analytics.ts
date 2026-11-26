import type { AppData, Quote, QuoteStatus, QuoteTotals } from '@/types';
import { calculateTotals } from './calculations';
import { lastMonths, monthKey, parseDate, toDateInput } from './utils';
import { getFx, toBase } from './fx';

export interface QuoteWithTotals extends Quote {
  totals: QuoteTotals;
  /** Investimento total na moeda do orçamento. */
  value: number;
  /** Investimento total convertido para a moeda base (KPIs consolidados). */
  valueBase: number;
  /** Mensalidade convertida para a moeda base. */
  monthlyBase: number;
}

const cache = new WeakMap<Quote, QuoteWithTotals & { _fx: string }>();

export function withTotals(q: Quote): QuoteWithTotals {
  const fx = getFx();
  const key = `${fx.base}:${fx.eurToBrl}`;
  let r = cache.get(q);
  if (!r || r._fx !== key) {
    const totals = calculateTotals(q);
    r = { ...q, totals, value: totals.grandTotal, valueBase: toBase(totals.grandTotal, q.currency), monthlyBase: toBase(totals.monthlyTotal, q.currency), _fx: key };
    cache.set(q, r);
  }
  return r;
}

/** Um orçamento foi "enviado" se alguma vez saiu de rascunho. */
export function wasSent(q: Quote): boolean {
  return q.status !== 'draft' || q.history.some((h) => h.status === 'sent');
}

export function isPending(q: Quote): boolean {
  return q.status === 'sent' || q.status === 'viewed';
}

/** Data em que o orçamento foi aprovado (ou data de emissão, como recurso). */
export function approvedAt(q: Quote): string {
  const ev = [...q.history].reverse().find((h) => h.status === 'approved');
  return ev ? ev.at : q.issueDate;
}

export interface KPIs {
  total: number;
  sent: number;
  approved: number;
  pending: number;
  rejected: number;
  drafts: number;
  expired: number;
  totalValue: number;
  approvedValue: number;
  pendingValue: number;
  conversionRate: number;
  averageTicket: number;
  approvedMonthly: number;
}

export function computeKPIs(quotes: Quote[]): KPIs {
  const list = quotes.map(withTotals);
  const by = (s: QuoteStatus) => list.filter((q) => q.status === s);
  const sentList = list.filter(wasSent);
  const approved = by('approved');
  const pending = list.filter(isPending);
  const decided = sentList.length;
  const approvedValue = approved.reduce((s, q) => s + q.valueBase, 0);
  return {
    total: list.length,
    sent: sentList.length,
    approved: approved.length,
    pending: pending.length,
    rejected: by('rejected').length,
    drafts: by('draft').length,
    expired: by('expired').length,
    totalValue: list.reduce((s, q) => s + q.valueBase, 0),
    approvedValue,
    pendingValue: pending.reduce((s, q) => s + q.valueBase, 0),
    conversionRate: decided ? (approved.length / decided) * 100 : 0,
    averageTicket: approved.length ? approvedValue / approved.length : 0,
    approvedMonthly: approved.reduce((s, q) => s + q.monthlyBase, 0),
  };
}

export interface MonthPoint {
  key: string;
  created: number;
  createdValue: number;
  approved: number;
  approvedValue: number;
}

export function monthlySeries(quotes: Quote[], months = 6, ref = new Date()): MonthPoint[] {
  const keys = lastMonths(months, ref);
  const map = new Map(keys.map((k) => [k, { key: k, created: 0, createdValue: 0, approved: 0, approvedValue: 0 }]));
  for (const q of quotes.map(withTotals)) {
    const c = map.get(monthKey(q.issueDate));
    if (c) {
      c.created += 1;
      c.createdValue += q.valueBase;
    }
    if (q.status === 'approved') {
      const a = map.get(monthKey(approvedAt(q)));
      if (a) {
        a.approved += 1;
        a.approvedValue += q.valueBase;
      }
    }
  }
  return keys.map((k) => map.get(k)!);
}

export interface CategoryPoint {
  id: string;
  name: string;
  color: string;
  value: number;
  count: number;
}

/** Valor aprovado por categoria (soma das linhas líquidas; mensalidades × duração). */
export function salesByCategory(data: Pick<AppData, 'quotes' | 'categories'>, onlyApproved = true): CategoryPoint[] {
  const map = new Map<string, CategoryPoint>();
  const other: CategoryPoint = { id: 'other', name: 'Personalizados / sem categoria', color: '#8a8984', value: 0, count: 0 };
  const products: CategoryPoint = { id: 'products', name: 'Produtos (AllZap, CRM, revenda)', color: '#16a34a', value: 0, count: 0 };
  for (const c of data.categories) map.set(c.id, { id: c.id, name: c.name, color: c.color, value: 0, count: 0 });
  for (const q of data.quotes) {
    if (onlyApproved && q.status !== 'approved') continue;
    for (const it of q.items) {
      const gross = it.unitPrice * it.quantity;
      const disc = it.discountType === 'percent' ? (gross * Math.min(100, it.discountValue)) / 100 : Math.min(it.discountValue, gross);
      const net = gross - disc;
      const value = toBase(it.kind === 'monthly' ? net * Math.max(1, q.monthlyDuration) : net, q.currency);
      const target = (it.categoryId && map.get(it.categoryId)) || (it.planId ? products : other);
      target.value += value;
      target.count += 1;
    }
  }
  const out = [...map.values()].filter((c) => c.value > 0);
  if (products.value > 0) out.push(products);
  if (other.value > 0) out.push(other);
  return out.sort((a, b) => b.value - a.value);
}

export function filterByDate(quotes: Quote[], from?: string, to?: string): Quote[] {
  return quotes.filter((q) => (!from || q.issueDate >= from) && (!to || q.issueDate <= to));
}

export function daysUntil(date: string): number {
  const today = parseDate(toDateInput());
  return Math.round((parseDate(date).getTime() - today.getTime()) / 86_400_000);
}
