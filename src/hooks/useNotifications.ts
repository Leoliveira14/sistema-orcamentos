import { useMemo } from 'react';
import { useAppData, updateSettings, appStore } from '@/store/appStore';
import { daysUntil } from '@/lib/analytics';
import { daysBetween, todayISO } from '@/lib/utils';

export interface AppNotification {
  id: string;
  kind: 'warning' | 'success' | 'info' | 'danger';
  title: string;
  description: string;
  href: string;
  date: string;
  read: boolean;
}

/** Notificações derivadas dos dados reais (sem servidor): prazos, aprovações e rascunhos esquecidos. */
export function useNotifications() {
  const quotes = useAppData((d) => d.quotes);
  const read = useAppData((d) => d.settings.readNotifications);

  const list = useMemo(() => {
    const today = todayISO();
    const out: Omit<AppNotification, 'read'>[] = [];
    for (const q of quotes) {
      const href = `/orcamentos/${q.id}`;
      const who = q.client.company || 'cliente';
      if (q.status === 'sent' || q.status === 'viewed') {
        const d = daysUntil(q.validUntil);
        if (d >= 0 && d <= 5)
          out.push({ id: `exp-soon:${q.id}:${q.validUntil}`, kind: 'warning', title: `${q.number} expira ${d === 0 ? 'hoje' : `em ${d} dia${d === 1 ? '' : 's'}`}`, description: `Faça follow-up com ${who}.`, href, date: q.validUntil });
      }
      const last = q.history[q.history.length - 1];
      const age = last ? daysBetween(last.at.slice(0, 10), today) : 999;
      if (q.status === 'approved' && age <= 14) out.push({ id: `approved:${q.id}`, kind: 'success', title: `${q.number} aprovado`, description: `${who} aceitou a proposta.`, href, date: last.at });
      if (q.status === 'expired' && age <= 14) out.push({ id: `expired:${q.id}`, kind: 'danger', title: `${q.number} expirou`, description: `Sem resposta de ${who}. Considere duplicar e reenviar.`, href, date: last.at });
      if (q.status === 'draft' && daysBetween(q.createdAt.slice(0, 10), today) >= 7)
        out.push({ id: `draft-old:${q.id}`, kind: 'info', title: `Rascunho ${q.number} por enviar`, description: `Criado há ${daysBetween(q.createdAt.slice(0, 10), today)} dias para ${who}.`, href, date: q.createdAt });
    }
    const readSet = new Set(read);
    return out.map((n) => ({ ...n, read: readSet.has(n.id) })).sort((a, b) => Number(a.read) - Number(b.read) || b.date.localeCompare(a.date));
  }, [quotes, read]);

  const unread = list.filter((n) => !n.read).length;
  return { list, unread };
}

export function markNotificationsRead(ids: string[]) {
  const current = appStore.get().settings.readNotifications;
  const next = [...new Set([...current, ...ids])].slice(-300);
  updateSettings({ readNotifications: next });
}
