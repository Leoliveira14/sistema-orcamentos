// Validação de formulários sem dependências: cada regra devolve uma mensagem ou null.

export type Rule<T> = (value: unknown, all: T) => string | null;
export type Schema<T> = Partial<Record<keyof T, Rule<T>[]>>;
export type Errors<T> = Partial<Record<keyof T, string>>;

export const required =
  <T,>(msg = 'Campo obrigatório'): Rule<T> =>
  (v) =>
    v === null || v === undefined || String(v).trim() === '' ? msg : null;

export const minLength =
  <T,>(n: number, msg?: string): Rule<T> =>
  (v) =>
    String(v ?? '').trim().length > 0 && String(v ?? '').trim().length < n ? msg ?? `Mínimo de ${n} caracteres` : null;

export const maxLength =
  <T,>(n: number): Rule<T> =>
  (v) =>
    String(v ?? '').length > n ? `Máximo de ${n} caracteres` : null;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const email =
  <T,>(msg = 'E-mail inválido'): Rule<T> =>
  (v) =>
    String(v ?? '').trim() && !EMAIL_RE.test(String(v).trim()) ? msg : null;

export const phone =
  <T,>(msg = 'Telefone inválido'): Rule<T> =>
  (v) => {
    const s = String(v ?? '').trim();
    if (!s) return null;
    const digits = s.replace(/[^\d]/g, '');
    return /^[+\d\s().-]+$/.test(s) && digits.length >= 9 && digits.length <= 15 ? null : msg;
  };

/** NIF português (9 dígitos com dígito de controlo). Aceita NIF estrangeiro se começar por letras (ex.: ES, BR). */
export const nif =
  <T,>(msg = 'NIF inválido'): Rule<T> =>
  (v) => {
    const s = String(v ?? '').replace(/\s/g, '').toUpperCase();
    if (!s) return null;
    if (/^[A-Z]{2}[A-Z0-9]{4,14}$/.test(s)) return null; // VAT estrangeiro
    if (!/^\d{9}$/.test(s)) return msg;
    const digits = s.split('').map(Number);
    const sum = digits.slice(0, 8).reduce((acc, d, i) => acc + d * (9 - i), 0);
    const check = 11 - (sum % 11);
    return (check >= 10 ? 0 : check) === digits[8] ? null : msg;
  };

export const url =
  <T,>(msg = 'Endereço inválido'): Rule<T> =>
  (v) => {
    const s = String(v ?? '').trim();
    if (!s) return null;
    return /^(https?:\/\/)?([\w-]+\.)+[a-z]{2,}(\/\S*)?$/i.test(s) ? null : msg;
  };

export const min =
  <T,>(n: number, msg?: string): Rule<T> =>
  (v) =>
    v !== '' && v !== null && v !== undefined && Number(v) < n ? msg ?? `Valor mínimo: ${n}` : null;

export const max =
  <T,>(n: number, msg?: string): Rule<T> =>
  (v) =>
    v !== '' && v !== null && v !== undefined && Number(v) > n ? msg ?? `Valor máximo: ${n}` : null;

export const isNumber =
  <T,>(msg = 'Número inválido'): Rule<T> =>
  (v) =>
    v === '' || v === null || v === undefined || Number.isFinite(Number(v)) ? null : msg;

export function validate<T extends object>(values: T, schema: Schema<T>): Errors<T> {
  const errors: Errors<T> = {};
  for (const key of Object.keys(schema) as (keyof T)[]) {
    for (const rule of schema[key] ?? []) {
      const msg = rule(values[key], values);
      if (msg) {
        errors[key] = msg;
        break;
      }
    }
  }
  return errors;
}

export function hasErrors<T>(e: Errors<T>): boolean {
  return Object.values(e).some(Boolean);
}
