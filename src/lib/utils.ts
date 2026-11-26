import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { CurrencyCode } from '@/types';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function uid(prefix = ''): string {
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  return prefix ? `${prefix}_${rand}` : rand;
}

export const CURRENCIES: { code: CurrencyCode; label: string; locale: string }[] = [
  { code: 'EUR', label: 'Euro (€)', locale: 'pt-PT' },
  { code: 'USD', label: 'Dólar americano ($)', locale: 'en-US' },
  { code: 'GBP', label: 'Libra esterlina (£)', locale: 'en-GB' },
  { code: 'BRL', label: 'Real brasileiro (R$)', locale: 'pt-BR' },
  { code: 'CHF', label: 'Franco suíço (CHF)', locale: 'de-CH' },
  { code: 'AOA', label: 'Kwanza angolano (Kz)', locale: 'pt-AO' },
  { code: 'CVE', label: 'Escudo cabo-verdiano (CVE)', locale: 'pt-CV' },
  { code: 'MZN', label: 'Metical moçambicano (MT)', locale: 'pt-MZ' },
];

const formatterCache = new Map<string, Intl.NumberFormat>();

export function formatCurrency(value: number, currency: CurrencyCode = 'EUR', opts: { compact?: boolean } = {}): string {
  const key = `${currency}-${opts.compact ? 'c' : 'n'}`;
  let f = formatterCache.get(key);
  if (!f) {
    try {
      f = new Intl.NumberFormat('pt-PT', {
        style: 'currency',
        currency,
        notation: opts.compact ? 'compact' : 'standard',
        minimumFractionDigits: opts.compact ? 0 : 2,
        maximumFractionDigits: opts.compact ? 1 : 2,
      });
    } catch {
      f = new Intl.NumberFormat('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    formatterCache.set(key, f);
  }
  return f.format(Number.isFinite(value) ? value : 0);
}

export function formatNumber(value: number, digits = 0): string {
  return new Intl.NumberFormat('pt-PT', { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(value);
}

export function formatPercent(value: number, digits = 1): string {
  return `${formatNumber(value, digits)}%`;
}

/** Data local em formato AAAA-MM-DD (sem conversão para UTC). */
export function toDateInput(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function todayISO(): string {
  return toDateInput(new Date());
}

export function nowISO(): string {
  return new Date().toISOString();
}

export function parseDate(value: string): Date {
  // AAAA-MM-DD → data local; ISO completo → Date normal
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  return new Date(value);
}

export function addDays(date: string, days: number): string {
  const d = parseDate(date);
  d.setDate(d.getDate() + days);
  return toDateInput(d);
}

export function daysBetween(from: string, to: string): number {
  const a = parseDate(from.slice(0, 10));
  const b = parseDate(to.slice(0, 10));
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

export function formatDate(value: string | null | undefined, style: 'short' | 'long' = 'short'): string {
  if (!value) return '—';
  const d = parseDate(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-PT', style === 'long' ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
}

export function formatDateTime(value: string): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-PT', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(d);
}

export function relativeTime(value: string): string {
  const diff = Date.now() - new Date(value).getTime();
  const min = Math.round(diff / 60000);
  if (min < 1) return 'agora mesmo';
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  if (d < 30) return `há ${d} dia${d === 1 ? '' : 's'}`;
  return formatDate(value);
}

const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export function monthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return `${MONTHS_SHORT[m - 1]} ${String(y).slice(2)}`;
}
export function monthKey(value: string): string {
  return value.slice(0, 7);
}
/** Últimos N meses (chaves AAAA-MM), do mais antigo para o mais recente. */
export function lastMonths(n: number, ref = new Date()): string[] {
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(ref.getFullYear(), ref.getMonth() - i, 1);
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  return out;
}

/** Normaliza texto para pesquisa (minúsculas, sem acentos). */
export function normalize(text: string): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

export function matches(query: string, ...fields: (string | null | undefined)[]): boolean {
  const q = normalize(query.trim());
  if (!q) return true;
  const hay = normalize(fields.filter(Boolean).join(' '));
  return q.split(/\s+/).every((part) => hay.includes(part));
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error ?? new Error('Falha ao ler o ficheiro'));
    r.readAsText(file);
  });
}

export function readFileAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error ?? new Error('Falha ao ler o ficheiro'));
    r.readAsDataURL(file);
  });
}

/** Redimensiona uma imagem (logótipo) para no máximo `max` px no maior lado. SVG é mantido. */
export async function resizeImage(dataUrl: string, max = 480): Promise<string> {
  if (dataUrl.startsWith('data:image/svg')) return dataUrl;
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}

export function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join('') || '?'
  );
}

export function slugify(text: string): string {
  return normalize(text).replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

export function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

export function toNumber(value: string | number): number {
  if (typeof value === 'number') return value;
  const n = parseFloat(String(value).replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

/** Cópia do objeto sem as chaves indicadas. */
export function omit<T extends object, K extends keyof T>(obj: T, keys: readonly K[]): Omit<T, K> {
  const out = { ...obj };
  for (const k of keys) delete out[k];
  return out;
}
