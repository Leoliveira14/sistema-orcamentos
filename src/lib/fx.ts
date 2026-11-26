import type { CurrencyCode, Market } from '@/types';

/**
 * Conversão de moeda para consolidar valores de Portugal (EUR) e Brasil (BRL).
 * A taxa EUR→BRL é configurada em "Produtos e margens → Custos e taxas".
 * Outras moedas são tratadas 1:1 (sem taxa configurada).
 */
const state = { eurToBrl: 6.1, base: 'EUR' as CurrencyCode };

export function setFx(eurToBrl: number, base: CurrencyCode) {
  if (Number.isFinite(eurToBrl) && eurToBrl > 0) state.eurToBrl = eurToBrl;
  state.base = base;
}

export function getFx() {
  return { ...state };
}

function toEur(amount: number, from: CurrencyCode): number {
  if (from === 'BRL') return amount / state.eurToBrl;
  return amount;
}

function fromEur(amount: number, to: CurrencyCode): number {
  if (to === 'BRL') return amount * state.eurToBrl;
  return amount;
}

export function convert(amount: number, from: CurrencyCode, to: CurrencyCode = state.base): number {
  if (from === to || !amount) return amount;
  return fromEur(toEur(amount, from), to);
}

/** Converte para a moeda base das configurações (por omissão EUR). */
export function toBase(amount: number, from: CurrencyCode): number {
  return convert(amount, from, state.base);
}

export const MARKET_CURRENCY: Record<Market, CurrencyCode> = { PT: 'EUR', BR: 'BRL' };
export const MARKET_LABEL: Record<Market, string> = { PT: 'Portugal', BR: 'Brasil' };
export const MARKET_FLAG: Record<Market, string> = { PT: '🇵🇹', BR: '🇧🇷' };

export function marketOfCurrency(c: CurrencyCode): Market {
  return c === 'BRL' ? 'BR' : 'PT';
}
