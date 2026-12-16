import { formatBRL } from '@kitchenflow/shared';

/**
 * Centavos → "R$ 1.234,56". Não usa Intl: no celular o motor JS pode ignorar o locale pt-BR
 * e mostrar "R$ 67.98".
 */
export const formatPrice = formatBRL;

/** 75 → "01:15"; 3725 → "1h02" */
export function formatTimer(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}h${String(m).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export function formatClock(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
}

/** Tempo desde `iso` até `now`: "8 min", "1h05". */
export function formatSince(iso: string, now: Date): string {
  const min = Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000));
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}`;
}

/** Texto digitado ("12,50", "12.5", "R$ 1.234,56") → centavos; null se não for um valor. */
export function parseMoney(text: string): number | null {
  let t = text.replace(/[^\d.,]/g, '');
  if (!t) return null;
  const lastSep = Math.max(t.lastIndexOf(','), t.lastIndexOf('.'));
  // Separador com 1 ou 2 dígitos depois é o decimal; os outros são de milhar.
  if (lastSep >= 0 && t.length - lastSep - 1 <= 2) {
    t = `${t.slice(0, lastSep).replace(/[.,]/g, '')}.${t.slice(lastSep + 1)}`;
  } else {
    t = t.replace(/[.,]/g, '');
  }
  const value = Number(t);
  return Number.isFinite(value) ? Math.round(value * 100) : null;
}

/** Centavos → texto para um campo de valor ("12,50"). */
export const centsToInput = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');
