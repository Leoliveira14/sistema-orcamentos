import type { ItemKind, QuoteStatus } from '@/types';

export const STATUS_META: Record<QuoteStatus, { label: string; tone: string; dot: string; description: string }> = {
  draft: { label: 'Rascunho', tone: 'bg-slate-100 text-slate-700 ring-slate-200', dot: 'bg-slate-400', description: 'Ainda em preparação' },
  sent: { label: 'Enviado', tone: 'bg-blue-50 text-blue-700 ring-blue-200', dot: 'bg-blue-500', description: 'Enviado ao cliente, a aguardar resposta' },
  viewed: { label: 'Visualizado', tone: 'bg-violet-50 text-violet-700 ring-violet-200', dot: 'bg-violet-500', description: 'O cliente confirmou que viu a proposta (marcação manual)' },
  approved: { label: 'Aprovado', tone: 'bg-emerald-50 text-emerald-700 ring-emerald-200', dot: 'bg-emerald-500', description: 'Proposta aceite pelo cliente' },
  rejected: { label: 'Recusado', tone: 'bg-rose-50 text-rose-700 ring-rose-200', dot: 'bg-rose-500', description: 'Proposta recusada' },
  expired: { label: 'Expirado', tone: 'bg-amber-50 text-amber-800 ring-amber-200', dot: 'bg-amber-500', description: 'Validade ultrapassada sem resposta' },
};

export const STATUS_ORDER: QuoteStatus[] = ['draft', 'sent', 'viewed', 'approved', 'rejected', 'expired'];

export const KIND_META: Record<ItemKind, { label: string; short: string; tone: string }> = {
  one_time: { label: 'Investimento inicial', short: 'Inicial', tone: 'bg-indigo-50 text-indigo-700 ring-indigo-200' },
  monthly: { label: 'Mensalidade', short: 'Mensal', tone: 'bg-teal-50 text-teal-700 ring-teal-200' },
  additional: { label: 'Serviço adicional', short: 'Adicional', tone: 'bg-orange-50 text-orange-700 ring-orange-200' },
};
